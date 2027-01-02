// L'API. Chaque route vérifie le rôle, puis la règle métier, dans une transaction quand elle écrit.
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import Fastify, { type FastifyRequest } from 'fastify';
import { creerExiger } from './acces.ts';
import { affecterAutomatiquement } from './affectation.ts';
import { tracer } from './audit.ts';
import { transaction, type Client } from './base.ts';
import type { Membre } from './comptes.ts';
import { creerEnvoyeur, type Envoyeur } from './courriel.ts';
import { creerLimiteur, LIMITES, type Action, type Surcharges } from './limites.ts';
import { avecId, corps, Refus, texte, UUID, type Outils, type Services } from './outils.ts';
import { routesCampagnes } from './routes/campagnes.ts';
import { routesComptes } from './routes/comptes.ts';
import { routesDonnees } from './routes/donnees.ts';
import { routesEquipe } from './routes/equipe.ts';
import { routesRecours } from './routes/recours.ts';
import { routesRevue } from './routes/revue.ts';
import { routesVoix } from './routes/voix.ts';
import { actualiserSommes, creerSomme } from './sommes.ts';
import * as M from '../../interface/js/domaine.js';

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
  + "media-src 'self' blob:; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

type Fichier = { contenu: Buffer; type: string; etag: string; cache: string };

/** Seuls ces fichiers sont servis : ni les tests, ni le reste du dépôt. */
async function chargerInterface() {
  const racine = new URL('../../interface/', import.meta.url);
  const noms = [
    'index.html', 'style.css',
    ...(await readdir(new URL('js/', racine))).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...(await readdir(new URL('police/', racine))).filter((f) => f.endsWith('.woff2') || f === 'OFL.txt').map((f) => `police/${f}`),
  ];
  const fichiers = new Map<string, Fichier>();
  for (const nom of noms) {
    const contenu = await readFile(new URL(nom, racine));
    const type = nom.endsWith('.html') ? 'text/html' : nom.endsWith('.css') ? 'text/css'
      : nom.endsWith('.woff2') ? 'font/woff2' : nom.endsWith('.txt') ? 'text/plain' : 'text/javascript';
    const police = nom.startsWith('police/');
    fichiers.set(nom === 'index.html' ? '/' : `/${nom}`, {
      contenu, type: type.startsWith('text/') ? `${type}; charset=utf-8` : type,
      etag: `"${createHash('sha256').update(contenu).digest('hex').slice(0, 20)}"`,
      cache: police ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
  }
  return fichiers;
}

export async function creerApi({ config, base, comptes, voix, copies, controles, courriel }: Services & { courriel?: Envoyeur | null }, options: { journal?: boolean; limite?: number; limites?: Surcharges } = {}) {
  const envoyeur = courriel === undefined ? creerEnvoyeur(config.smtp) : courriel;
  const app = Fastify({
    logger: options.journal ? { redact: ['req.headers.cookie', 'req.headers.authorization'] } : false,
    trustProxy: (_adresse, saut) => saut < config.relais, // l'adresse du visiteur vient du relais HTTPS placé devant
    bodyLimit: 300_000,
    disableRequestLogging: true,
  });
  // Les tests qui passent `limite` relèvent toutes les limites ; `limites` affine ensuite par action.
  const surcharges: Surcharges = {};
  if (options.limite !== undefined) {
    for (const action of Object.keys(LIMITES) as Action[]) {
      surcharges[action] = { compte: options.limite, global: Math.max(LIMITES[action].global, options.limite * 10) };
    }
  }
  for (const [action, valeurs] of Object.entries(options.limites ?? {})) {
    surcharges[action as Action] = { ...surcharges[action as Action], ...valeurs };
  }
  const limiteur = creerLimiteur(surcharges);
  const verifierLimite = (action: Action, req: FastifyRequest, membre?: Membre) => {
    const refus = limiteur.verifier(action, membre ? membre.id : req.ip);
    if (refus) throw new Refus(429, refus.message, refus.attenteSecondes);
  };

  app.addHook('onRequest', async (req) => {
    // Une page d'un autre site ne peut pas agir avec la session de la personne.
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== config.urlPublique) throw new Refus(403, 'Origine de la demande refusée.');
  });
  app.addHook('onSend', async (_req, rep) => {
    rep.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer').header('Content-Security-Policy', CSP)
      .header('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()')
      .header('X-Frame-Options', 'DENY').header('Cross-Origin-Resource-Policy', 'same-origin');
    if (config.urlPublique.startsWith('https://')) rep.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (!rep.hasHeader('Cache-Control')) rep.header('Cache-Control', 'no-store');
  });
  app.setErrorHandler((e: any, req, rep) => {
    if (e instanceof Refus) {
      if (e.delai) rep.header('Retry-After', String(e.delai));
      return rep.code(e.code).send({ message: e.message });
    }
    if (e instanceof M.ErreurMetier) return rep.code(400).send({ message: e.message });
    if (e.validation) return rep.code(400).send({ message: 'Des informations manquent ou sont invalides.' });
    if (e.statusCode === 413) return rep.code(413).send({ message: 'Le fichier est trop lourd.' });
    if (e.statusCode === 429) return rep.code(429).send({ message: 'Trop d\'essais. Attendez quelques minutes.' });
    if (e.statusCode >= 400 && e.statusCode < 500) return rep.code(e.statusCode).send({ message: 'Demande refusée.' });
    req.log.error(e);
    return rep.code(500).send({ message: 'Le serveur a rencontré un problème. Réessayez.' });
  });
  app.setNotFoundHandler((_req, rep) => rep.code(404).send({ message: 'Introuvable.' }));

  const exiger = creerExiger({ base, comptes, verifierLimite });

  /** Donne un reviewer aux voix en attente. Un échec ne fait jamais échouer l'action : l'entretien régulier le rattrape. */
  async function affecterNouvelles(espaceId: string) {
    if (!config.affectationAuto) return;
    try { await affecterAutomatiquement(base, espaceId); }
    catch (e: any) { app.log.error(`Affectation automatique reportée : ${e?.message ?? e}`); }
  }
  /** Écrit dans une transaction, puis signale aux pages ouvertes que les données ont changé. */
  async function ecrire<T>(action: (c: Client) => Promise<T>): Promise<T> {
    try {
      const resultat = await transaction(base, action);
      await base.query("select nextval('revision')");
      return resultat;
    } catch (e: any) {
      if (e.code === '23505') {
        if (e.constraint === 'elements_un_par_phrase') throw new Refus(409, 'Cette phrase a déjà un enregistrement en cours.');
        if (e.constraint === 'lots_paiement_items_un_actif') throw new Refus(409, 'Cette somme due est déjà engagée dans un lot actif.');
        if (['reglements_un_item', 'reglements_une_somme'].includes(e.constraint)) throw new Refus(409, 'Cette somme due est déjà réglée.');
        if (['tentatives_paiement_numero', 'tentatives_paiement_cle_idempotence_key', 'rapprochements_paiement_tentative_id_key'].includes(e.constraint)) throw new Refus(409, 'Cette tentative existe déjà. Rechargez la page.');
      }
      if (e.code === '23514') throw new Refus(400, 'Une valeur est hors des limites autorisées.');
      throw e;
    }
  }
  const outils: Outils = { config, base, comptes, voix, copies, controles, envoyeur, verifierLimite, exiger, ecrire, affecterNouvelles };

  // ---------- Interface et santé ----------
  for (const [url, f] of await chargerInterface()) {
    app.get(url, async (req, rep) => {
      rep.header('Cache-Control', f.cache).header('ETag', f.etag); // la page et les scripts suivent les mises à jour ; la police reste en cache long
      if (req.headers['if-none-match'] === f.etag) return rep.code(304).send();
      return rep.type(f.type).send(f.contenu);
    });
  }
  app.get('/api/sante', async () => { await base.query('select 1'); return { etat: 'ok' }; });

  // ---------- Comptes ----------

  routesComptes(app, outils);

  routesEquipe(app, outils);

  routesDonnees(app, outils);

  routesCampagnes(app, outils);

  routesRevue(app, outils);

  routesVoix(app, outils);

  routesRecours(app, outils);

  // ---------- Sommes dues, lots et règlements (#35) ----------
  /** Verrouille un élément de lot et sa somme due ; renvoie aussi le lot. */
  async function verrouillerItemLot(c: Client, lotId: string, itemId: string, espaceId: string) {
    // Toujours verrouiller le lot avant l'élément et la somme due : évite les interblocages.
    const { rows: [lot] } = await c.query(`select id, statut, moyen, espace_id from lots_paiement
      where id = $1 and espace_id = $2 for update`, [lotId, espaceId]);
    if (!lot) throw new Refus(404, 'Cet élément de lot n\'existe pas.');
    const { rows: [item] } = await c.query(`select i.id, i.lot_id, i.somme_due_id, i.beneficiaire_id, i.montant, i.devise, i.frais,
        i.statut, i.actif, s.statut as somme_statut
      from lots_paiement_items i join sommes_dues s on s.id = i.somme_due_id
      where i.id = $1 and i.lot_id = $2
      for update of i, s`, [itemId, lotId]);
    if (!item) throw new Refus(404, 'Cet élément de lot n\'existe pas.');
    return { ...item, lot_statut: lot.statut, moyen: lot.moyen, espace_id: lot.espace_id };
  }
  /** « reussi » ou « inconnu » quand de l'argent est parti ou l'est peut-être ; sinon null. */
  async function paiementEngage(c: Client, itemId: string): Promise<'reussi' | 'inconnu' | null> {
    const { rows: [t] } = await c.query(`select resultat from resultats_tentatives
      where item_id = $1 and resultat <> 'echoue' order by numero desc limit 1`, [itemId]);
    return t?.resultat ?? null;
  }
  const PAIEMENT_INCONNU = 'Un paiement au résultat inconnu doit d\'abord être rapproché.';
  const PAIEMENT_A_REGLER = 'Une tentative a déjà réussi. Notez son règlement.';
  async function refuserPaiementEngage(c: Client, itemId: string) {
    const engage = await paiementEngage(c, itemId);
    if (engage) throw new Refus(409, engage === 'inconnu' ? PAIEMENT_INCONNU : PAIEMENT_A_REGLER);
  }

  app.post<{ Body: { moyen: string; devise: string; sommes?: string[]; reference?: string } }>('/api/lots', {
    schema: {
      body: corps({
        moyen: texte(60), devise: texte(20), reference: texte(120),
        sommes: { type: 'array', items: UUID, minItems: 1, maxItems: 500 },
      }, ['moyen', 'devise']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    const moyen = req.body.moyen.trim();
    const devise = req.body.devise.trim();
    const reference = req.body.reference?.trim() || null;
    const ids = req.body.sommes ? [...new Set(req.body.sommes)] : null;
    const resultat = await ecrire(async (c) => {
      const sommes = ids
        ? (await c.query(`select s.id, s.montant, s.devise, s.beneficiaire_id, s.statut
            from sommes_dues s join elements e on e.id = s.element_id join campagnes ca on ca.id = e.campagne_id
            where s.id = any($1::uuid[]) and ca.espace_id = $2 order by s.id for update of s`, [ids, moi.espaceId])).rows
        : (await c.query(`select s.id, s.montant, s.devise, s.beneficiaire_id, s.statut
            from sommes_dues s join elements e on e.id = s.element_id join campagnes ca on ca.id = e.campagne_id
            where ca.espace_id = $1 and s.devise = $2 and s.statut = 'du'
            order by s.cree_le, s.id for update of s`, [moi.espaceId, devise])).rows;
      if (ids && sommes.length !== ids.length) throw new Refus(404, 'Une somme due n\'existe pas dans cet espace.');
      if (!ids && !sommes.length) throw new Refus(409, 'Aucune somme due à regrouper pour cette devise.');
      if (sommes.some((s: any) => s.statut === 'suspendu')) throw new Refus(409, 'Cette somme due est suspendue par un recours.');
      try { M.verifierLot({ moyen, devise, sommes }); }
      catch (e: any) { throw new Refus(409, e.message); }
      const lotId = randomUUID();
      await c.query(`insert into lots_paiement (id, espace_id, moyen, devise, reference_externe, cree_par)
        values ($1, $2, $3, $4, $5, $6)`, [lotId, moi.espaceId, moyen, devise, reference, moi.id]);
      for (const s of sommes) {
        await c.query(`insert into lots_paiement_items (lot_id, somme_due_id, beneficiaire_id, montant, devise)
          values ($1, $2, $3, $4, $5)`, [lotId, s.id, s.beneficiaire_id, s.montant, s.devise]);
      }
      await actualiserSommes(c, { sommes: sommes.map((s: any) => s.id) }, { motif: 'Ajout à un lot', acteurId: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'lot.cree', ressource: `lot:${lotId}`,
        details: { moyen, devise, elements: sommes.length } });
      return { id: lotId, elements: sommes.length };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string } }>('/api/lots/:id/clos', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    return ecrire(async (c) => {
      const { rows: [lot] } = await c.query(`select id, moyen, devise, statut from lots_paiement
        where id = $1 and espace_id = $2 for update`, [req.params.id, moi.espaceId]);
      if (!lot) throw new Refus(404, 'Ce lot n\'existe pas.');
      if (lot.statut !== 'ouvert') throw new Refus(409, 'Ce lot est déjà clôturé.');
      const items = (await c.query(`select i.id, i.statut, s.id as somme_id, s.statut as somme_statut
        from lots_paiement_items i join sommes_dues s on s.id = i.somme_due_id
        where i.lot_id = $1 order by i.id for update of i, s`, [lot.id])).rows;
      for (const item of items) if (item.statut === 'en_attente') await refuserPaiementEngage(c, item.id);
      await c.query(`update lots_paiement_items set actif = false,
        statut = case when statut = 'en_attente' then 'echoue' else statut end where lot_id = $1`, [lot.id]);
      await actualiserSommes(c, { sommes: items.map((i: any) => i.somme_id) }, { motif: 'Lot clôturé', acteurId: moi.id });
      const regles = items.filter((i: any) => i.statut === 'regle').length;
      const annules = items.filter((i: any) => i.statut === 'annule').length;
      const echoues = items.length - regles - annules;
      const statut = regles === items.length ? 'termine' : regles > 0 ? 'partiellement_termine'
        : annules === items.length ? 'annule' : 'echoue';
      await c.query('update lots_paiement set statut = $2, clos_le = now() where id = $1', [lot.id, statut]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'lot.clos', ressource: `lot:${lot.id}`,
        details: { moyen: lot.moyen, devise: lot.devise, statut, regles, echoues } });
      return { statut };
    });
  });

  app.post<{ Params: { id: string } }>('/api/lots/:id/annuler', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    return ecrire(async (c) => {
      const { rows: [lot] } = await c.query(`select id, moyen, devise, statut from lots_paiement
        where id = $1 and espace_id = $2 for update`, [req.params.id, moi.espaceId]);
      if (!lot) throw new Refus(404, 'Ce lot n\'existe pas.');
      if (lot.statut !== 'ouvert') throw new Refus(409, 'Ce lot est déjà clôturé.');
      const items = (await c.query(`select i.id, i.statut, s.id as somme_id from lots_paiement_items i
        join sommes_dues s on s.id = i.somme_due_id where i.lot_id = $1 for update of i, s`, [lot.id])).rows;
      if (items.some((i: any) => i.statut === 'regle')) throw new Refus(409, 'Un lot avec un règlement ne peut pas être annulé.');
      for (const item of items) await refuserPaiementEngage(c, item.id);
      await c.query("update lots_paiement_items set statut = 'annule', actif = false where lot_id = $1", [lot.id]);
      await actualiserSommes(c, { sommes: items.map((i: any) => i.somme_id) }, { motif: 'Lot annulé', acteurId: moi.id });
      await c.query("update lots_paiement set statut = 'annule', clos_le = now() where id = $1", [lot.id]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'lot.annule', ressource: `lot:${lot.id}`,
        details: { moyen: lot.moyen, devise: lot.devise, statut: 'annule' } });
      return { statut: 'annule' };
    });
  });

  app.post<{ Params: { id: string; itemId: string } }>('/api/lots/:id/items/:itemId/annuler', {
    schema: { params: { type: 'object', required: ['id', 'itemId'], properties: { id: UUID, itemId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    return ecrire(async (c) => {
      const item = await verrouillerItemLot(c, req.params.id, req.params.itemId, moi.espaceId);
      if (item.lot_statut !== 'ouvert') throw new Refus(409, 'Ce lot est clôturé.');
      if (item.statut === 'regle') throw new Refus(409, 'Un élément réglé ne peut plus être annulé.');
      if (item.statut !== 'en_attente') throw new Refus(409, 'Cet élément de lot n\'est plus en attente.');
      await refuserPaiementEngage(c, item.id);
      await c.query("update lots_paiement_items set statut = 'annule', actif = false where id = $1", [item.id]);
      await actualiserSommes(c, { sommes: [item.somme_due_id] }, { motif: 'Élément de lot annulé', acteurId: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'lot.item_annule', ressource: `lot:${item.lot_id}`,
        details: { montant: item.montant, devise: item.devise } });
      return { ok: true };
    });
  });

  app.post<{ Params: { id: string; itemId: string }; Body: { resultat: string; reference?: string; preuve: string; motif?: string } }>('/api/lots/:id/items/:itemId/tentatives', {
    schema: {
      params: { type: 'object', required: ['id', 'itemId'], properties: { id: UUID, itemId: UUID } },
      body: corps({
        resultat: { type: 'string', enum: M.STATUTS_TENTATIVE }, preuve: texte(500), motif: texte(500), reference: texte(120),
      }, ['resultat', 'preuve']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    const resultat = await ecrire(async (c) => {
      const item = await verrouillerItemLot(c, req.params.id, req.params.itemId, moi.espaceId);
      if (item.lot_statut !== 'ouvert') throw new Refus(409, 'Ce lot est clôturé.');
      if (item.somme_statut === 'suspendu') throw new Refus(409, 'Cette somme due est suspendue par un recours.');
      if (item.somme_statut === 'annule') throw new Refus(409, 'Cette somme due a été annulée.');
      if (item.statut === 'regle') throw new Refus(409, 'Cet élément est déjà réglé.');
      if (item.statut !== 'en_attente') throw new Refus(409, 'Cet élément de lot n\'est plus en attente.');
      await refuserPaiementEngage(c, item.id);
      const { rows: [{ numero }] } = await c.query(`select coalesce(max(numero), 0) + 1 as numero
        from tentatives_paiement where item_id = $1`, [item.id]);
      const id = randomUUID();
      const cle = `${item.id}:${numero}`;
      await c.query(`insert into tentatives_paiement (id, item_id, numero, cle_idempotence, resultat, montant, devise,
          beneficiaire_id, reference_externe, preuve, motif, cree_par)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, item.id, numero, cle, req.body.resultat, item.montant, item.devise, item.beneficiaire_id,
        req.body.reference?.trim() || null, req.body.preuve.trim(), req.body.motif?.trim() || null, moi.id]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'tentative.enregistree', ressource: `lot:${item.lot_id}`,
        details: { montant: item.montant, devise: item.devise, resultat: req.body.resultat } });
      return { id, numero, cleIdempotence: cle };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string; itemId: string }; Body: { resultat: string; reference?: string; preuve: string } }>('/api/lots/:id/items/:itemId/rapprochements', {
    schema: {
      params: { type: 'object', required: ['id', 'itemId'], properties: { id: UUID, itemId: UUID } },
      body: corps({ resultat: { type: 'string', enum: ['reussi', 'echoue'] }, preuve: texte(500), reference: texte(120) }, ['resultat', 'preuve']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    const resultat = await ecrire(async (c) => {
      const item = await verrouillerItemLot(c, req.params.id, req.params.itemId, moi.espaceId);
      const { rows: [inconnue] } = await c.query(`select t.id from tentatives_paiement t
        where t.item_id = $1 and t.resultat = 'inconnu'
          and not exists (select 1 from rapprochements_paiement r where r.tentative_id = t.id)`, [item.id]);
      if (!inconnue) throw new Refus(409, 'Aucune tentative au résultat inconnu à rapprocher.');
      const id = randomUUID();
      await c.query(`insert into rapprochements_paiement (id, tentative_id, resultat, reference_externe, preuve, cree_par)
        values ($1, $2, $3, $4, $5, $6)`,
      [id, inconnue.id, req.body.resultat, req.body.reference?.trim() || null, req.body.preuve.trim(), moi.id]);
      await actualiserSommes(c, { sommes: [item.somme_due_id] }, { motif: 'Paiement rapproché', acteurId: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'rapprochement.enregistre', ressource: `lot:${item.lot_id}`,
        details: { resultat: req.body.resultat } });
      return { id };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string; itemId: string }; Body: { montant?: number; frais?: number; reference: string; preuve: string } }>('/api/lots/:id/items/:itemId/reglements', {
    schema: {
      params: { type: 'object', required: ['id', 'itemId'], properties: { id: UUID, itemId: UUID } },
      body: corps({
        montant: { type: 'integer', minimum: 0, maximum: 1_000_000_000 },
        frais: { type: 'integer', minimum: 0, maximum: 1_000_000_000 },
        reference: texte(120), preuve: texte(500),
      }, ['reference', 'preuve']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    const resultat = await ecrire(async (c) => {
      const item = await verrouillerItemLot(c, req.params.id, req.params.itemId, moi.espaceId);
      if (item.lot_statut !== 'ouvert') throw new Refus(409, 'Ce lot est clôturé.');
      if (item.somme_statut === 'suspendu') throw new Refus(409, 'Cette somme due est suspendue par un recours.');
      if (item.somme_statut === 'annule') throw new Refus(409, 'Cette somme due a été annulée.');
      if (item.statut === 'regle' || item.somme_statut === 'regle') throw new Refus(409, 'Cette somme due est déjà réglée.');
      if (item.statut !== 'en_attente') throw new Refus(409, 'Cet élément de lot n\'est plus en attente.');
      const engage = await paiementEngage(c, item.id);
      if (engage === 'inconnu') throw new Refus(409, PAIEMENT_INCONNU);
      if (!engage) throw new Refus(409, 'Aucune tentative réussie ne permet de noter ce règlement.');
      const montant = req.body.montant ?? item.montant;
      if (montant !== item.montant) throw new Refus(400, 'Le paiement partiel n\'est pas pris en charge : réglez la somme due en une fois.');
      const frais = req.body.frais ?? 0;
      const id = randomUUID();
      await c.query(`insert into reglements (id, item_id, somme_due_id, beneficiaire_id, montant_regle, frais, devise,
          reference_externe, preuve, cree_par)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, item.id, item.somme_due_id, item.beneficiaire_id, montant, frais, item.devise,
        req.body.reference.trim(), req.body.preuve.trim(), moi.id]);
      await c.query("update lots_paiement_items set statut = 'regle' where id = $1", [item.id]);
      await actualiserSommes(c, { sommes: [item.somme_due_id] }, { motif: 'Règlement noté', acteurId: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'reglement.enregistre', ressource: `lot:${item.lot_id}`,
        details: { montant, devise: item.devise, moyen: item.moyen } });
      return { id };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string }; Body: { montant: number; motif: string; preuve: string } }>('/api/reglements/:id/corrections', {
    schema: {
      params: avecId,
      body: corps({
        montant: { type: 'integer', minimum: 1, maximum: 1_000_000_000 }, motif: texte(500), preuve: texte(500),
      }),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'paiement');
    const resultat = await ecrire(async (c) => {
      const { rows: [r] } = await c.query(`select r.id, r.montant_regle, r.devise, r.somme_due_id, s.element_id
        from reglements r join sommes_dues s on s.id = r.somme_due_id
          join lots_paiement_items i on i.id = r.item_id join lots_paiement l on l.id = i.lot_id
        where r.id = $1 and l.espace_id = $2 for update of r`, [req.params.id, moi.espaceId]);
      if (!r) throw new Refus(404, 'Ce règlement n\'existe pas.');
      const { rows: [{ deja }] } = await c.query('select coalesce(sum(montant), 0)::int as deja from corrections_reglement where reglement_id = $1', [r.id]);
      if (deja + req.body.montant > r.montant_regle) throw new Refus(400, 'La correction dépasse le montant réglé.');
      const id = randomUUID();
      await c.query(`insert into corrections_reglement (id, reglement_id, montant, devise, motif, preuve, cree_par)
        values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, r.id, req.body.montant, r.devise, req.body.motif.trim(), req.body.preuve.trim(), moi.id]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'reglement.corrige', ressource: `reglement:${r.id}`,
        details: { montant: req.body.montant, devise: r.devise } });
      // L'argent entièrement revenu se paie de nouveau par le circuit normal, si la voix est toujours acceptée.
      if (deja + req.body.montant === r.montant_regle) {
        const cause = { motif: 'Règlement entièrement corrigé', acteurId: moi.id };
        await actualiserSommes(c, { sommes: [r.somme_due_id] }, cause);
        await creerSomme(c, r.element_id, cause);
      }
      return { id };
    });
    return rep.code(201).send(resultat);
  });

  return app;
}
