// L'API. Chaque route vérifie le rôle, puis la règle métier, dans une transaction quand elle écrit.
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { affecterAutomatiquement, libererAffectations } from './affectation.ts';
import { tracer } from './audit.ts';
import { transaction, type Base, type Client } from './base.ts';
import { changerMotDePasse, creerInvitation, MOT_DE_PASSE_MIN, trouverMembre, type Comptes, type Membre, type Role } from './comptes.ts';
import type { Config } from './config.ts';
import type { Controles } from './controles.ts';
import { creerEnvoyeur, type Envoyeur } from './courriel.ts';
import { effacerVoixRetirees, type Copies } from './copies.ts';
import { appliquerResultat } from './decisions.ts';
import { creerLimiteur, LIMITES, type Action, type Surcharges } from './limites.ts';
import { fermerRecours, MOTIF_RETRAIT } from './recours.ts';
import { actualiserSommes, creerSomme } from './sommes.ts';
import { formatAudio, type StockageVoix } from './voix.ts';
import * as M from '../../interface/js/domaine.js';

export type Outils = { config: Config; base: Base; comptes: Comptes; voix: StockageVoix; copies: Copies | null; controles?: Controles | null; courriel?: Envoyeur | null };
export const TAILLE_MAX = 2_000_000;

class Refus extends Error {
  code: number;
  delai: number | undefined;
  constructor(code: number, message: string, delai?: number) { super(message); this.code = code; this.delai = delai; }
}
const MOTIF_DEPART = 'Compte retiré de l\'équipe';
const EQUIPE: Role[] = ['reviewer', 'responsable'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID = { type: 'string', format: 'uuid' } as const;
const avecId = { type: 'object', required: ['id'], properties: { id: UUID } } as const;
const avecElementRevision = { type: 'object', required: ['id', 'revisionId'], properties: { id: UUID, revisionId: UUID } } as const;
const audioQuery = {
  type: 'object', required: ['dureeMs', 'cretes'],
  properties: {
    dureeMs: { type: 'integer', minimum: M.DUREE_MIN_MS, maximum: M.DUREE_MAX_MS + 1000 },
    cretes: { type: 'string', pattern: '^([01](\\.[0-9]{1,2})?(,[01](\\.[0-9]{1,2})?){0,39})?$' },
  },
} as const;
const corps = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({ type: 'object', additionalProperties: false, required, properties });
const texte = (maxLength: number, minLength = 1) => ({ type: 'string', minLength, maxLength });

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

export async function creerApi({ config, base, comptes, voix, copies, controles, courriel }: Outils, options: { journal?: boolean; limite?: number; limites?: Surcharges } = {}) {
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

  const entetes = (req: FastifyRequest) => {
    const h = new Headers();
    if (req.headers.cookie) h.set('cookie', req.headers.cookie);
    if (req.headers['user-agent']) h.set('user-agent', req.headers['user-agent']);
    return h;
  };
  const poserCookies = (rep: FastifyReply, h: Headers) => { for (const c of h.getSetCookie()) rep.header('set-cookie', c); };
  async function exiger(req: FastifyRequest, roles: Role | Role[] | undefined, action: Action): Promise<Membre> {
    const session = await comptes.api.getSession({ headers: entetes(req), query: { disableRefresh: true } });
    if (!session) throw new Refus(401, 'Connectez-vous pour continuer.');
    // L'espace actif se choisit par l'en-tête X-Espace (ou ?espace=) ; sinon le premier espace rejoint.
    const brut: unknown = req.headers['x-espace'] ?? (req.query as { espace?: unknown } | undefined)?.espace;
    const demande = Array.isArray(brut) ? brut[0] : brut;
    if (demande !== undefined && demande !== '' && (typeof demande !== 'string' || !UUID_RE.test(demande))) {
      throw new Refus(400, 'Cet espace est invalide.');
    }
    const espaceId = typeof demande === 'string' && demande ? demande : null;
    const membre = await trouverMembre(base, session.user.id, espaceId);
    if (!membre) {
      if (espaceId) throw new Refus(403, 'Cet espace ne vous appartient pas.');
      throw new Refus(401, 'Connectez-vous pour continuer.');
    }
    const permises = roles === undefined ? null : Array.isArray(roles) ? roles : [roles];
    if (permises && !permises.includes(membre.role)) throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    verifierLimite(action, req, membre);
    return membre;
  }
  /** Un gestionnaire de campagne est mandaté explicitement, pour une durée éventuellement limitée. */
  async function estGestionnaireCampagne(c: Base | Client, campagneId: string, membreId: string, espaceId: string) {
    const { rowCount } = await c.query(`select 1 from gestionnaires_campagne g join campagnes c on c.id = g.campagne_id
      where g.campagne_id = $1 and g.membre_id = $2 and c.espace_id = $3
        and g.revoque_le is null and (g.expire_le is null or g.expire_le > now()) limit 1`, [campagneId, membreId, espaceId]);
    return Boolean(rowCount);
  }
  /** Le rôle de responsable de l'espace, ou un mandat actif, autorise la gestion d'une campagne. */
  async function autoriserGestionCampagne(c: Base | Client, moi: Membre, campagneId: string) {
    if (moi.role !== 'responsable' && !await estGestionnaireCampagne(c, campagneId, moi.id, moi.espaceId)) {
      throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    }
    const { rows: [camp] } = await c.query('select id, espace_id, cree_par, titre, etat, initiateur_type from campagnes where id = $1 and espace_id = $2', [campagneId, moi.espaceId]);
    if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
    return camp;
  }
  /** Un commanditaire lié à un compte n'obtient aucun droit de revue ni d'accès aux résultats. */
  async function estCommanditaireMembre(c: Base | Client, campagneId: string, membreId: string) {
    const { rowCount } = await c.query(`select 1 from campagne_commanditaires cc join commanditaires co on co.id = cc.commanditaire_id
      where cc.campagne_id = $1 and co.membre_id = $2 limit 1`, [campagneId, membreId]);
    return Boolean(rowCount);
  }
  /** Autorisation explicite, non révoquée et non expirée, vérifiée à chaque demande. */
  async function accesAccorde(c: Base | Client, campagneId: string, moi: Membre, permission: string) {
    const { rowCount } = await c.query(`select 1 from autorisations_acces a
      where a.campagne_id = $1 and a.revoque_le is null and a.expire_le > now() and $3 = any(a.permissions)
        and ((a.beneficiaire_type = 'membre' and a.beneficiaire_membre_id = $2)
          or (a.beneficiaire_type = 'espace' and exists (
            select 1 from appartenances ap where ap.membre_id = $2 and ap.espace_id = a.beneficiaire_espace_id)))
      limit 1`, [campagneId, moi.id, permission]);
    return Boolean(rowCount);
  }
  type Initiateur = { type: 'plateforme' | 'membre' | 'espace'; membreId: string | null; espaceId: string | null };
  async function verifierInitiateur(c: Base | Client, moi: Membre, type?: string, id?: string): Promise<Initiateur> {
    const genre = type ?? 'plateforme';
    if (!['plateforme', 'membre', 'espace'].includes(genre)) throw new Refus(400, 'Cet initiateur est invalide.');
    if (genre === 'plateforme') {
      if (id) throw new Refus(400, 'Un initiateur plateforme ne désigne ni membre ni espace.');
      return { type: 'plateforme', membreId: null, espaceId: null };
    }
    if (!id) throw new Refus(400, 'Indiquez qui est à l\'origine de la campagne.');
    if (genre === 'membre') {
      const { rowCount } = await c.query(`select 1 from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null`, [id, moi.espaceId]);
      if (!rowCount) throw new Refus(400, 'Cet initiateur n\'est pas membre de cet espace.');
      return { type: 'membre', membreId: id, espaceId: null };
    }
    if (!UUID_RE.test(id)) throw new Refus(400, 'Cet espace initiateur est invalide.');
    const { rowCount } = await c.query('select 1 from espaces where id = $1', [id]);
    if (!rowCount) throw new Refus(400, 'Cet espace initiateur n\'existe pas.');
    return { type: 'espace', membreId: null, espaceId: id };
  }
  /** L'espace responsable de la campagne, ou une autorisation explicite, ouvre les résultats. */
  async function autoriserResultats(c: Base | Client, moi: Membre, campagneId: string, permission: string) {
    const { rows: [camp] } = await c.query('select id, espace_id, titre, etat, cree_par from campagnes where id = $1', [campagneId]);
    if (!camp) {
      if (moi.role !== 'responsable') throw new Refus(403, 'Votre rôle ne permet pas cette action.');
      throw new Refus(404, 'Cette campagne n\'existe pas.');
    }
    const parEspace = camp.espace_id === moi.espaceId && moi.role === 'responsable';
    if (parEspace || await accesAccorde(c, campagneId, moi, permission)) return camp;
    if (moi.role === 'responsable') throw new Refus(404, 'Cette campagne n\'existe pas.');
    throw new Refus(403, 'Votre rôle ne permet pas cette action.');
  }
  async function verifierEspaceDisque() {
    if (config.espaceDisqueMinOctets <= 0) return;
    if (await voix.espaceLibre() < config.espaceDisqueMinOctets) {
      throw new Refus(507, 'Le serveur n\'a plus assez d\'espace pour recevoir de nouvelles voix. Votre enregistrement reste gardé sur ce téléphone : réessayez plus tard ou prévenez le responsable.');
    }
  }
  /** Met le contrôle du son en file sans jamais bloquer ni faire échouer l'envoi. */
  async function planifierControle(revisionId: string, acteurId: string) {
    try { await controles?.planifier(revisionId, acteurId); }
    catch (e: any) { app.log.error(`Contrôle du son non mis en file : ${e?.message ?? e}`); }
  }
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
  app.get('/api/reglages', async () => ({ inscriptionOuverte: config.inscriptionOuverte, contact: config.contact, envoiCourriel: Boolean(envoyeur) }));
  // Un même compte peut appartenir à plusieurs espaces, avec un rôle différent dans chacun.
  app.post<{ Body: { nom: string } }>('/api/espaces', {
    schema: { body: corps({ nom: texte(80) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'equipe');
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez le nom de l\'espace.');
    const id = await ecrire(async (c) => {
      const { rows: [{ id }] } = await c.query('insert into espaces (nom) values ($1) returning id', [nom]);
      await c.query("insert into appartenances (membre_id, espace_id, role) values ($1, $2, 'responsable')", [moi.id, id]);
      await tracer(c, { espaceId: id, acteurId: moi.id, action: 'espace.cree', ressource: `espace:${id}`, details: { nom } });
      return id;
    });
    return rep.code(201).send({ id, nom });
  });
  app.get('/api/moi', async (req) => {
    const { id, nom, role, espaceId, espaces } = await exiger(req, undefined, 'lecture');
    const { rows: [{ email, emailVerified }] } = await base.query('select email, "emailVerified" from auth_user where id = $1', [id]);
    return { id, nom, role, espaceId, espaces, courriel: email, courrielVerifie: emailVerified };
  });
  app.patch<{ Body: { nom: string; courriel: string; motDePasse?: string } }>('/api/moi', {
    schema: { body: corps({ nom: texte(40), courriel: texte(200), motDePasse: texte(128, 0) }, ['nom', 'courriel']) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'compte');
    const nom = req.body.nom.trim();
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!nom) throw new Refus(400, 'Écrivez un nom ou un pseudonyme.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    const { rows: [compte] } = await base.query(`select u.email, a.password from auth_user u join auth_account a on a."userId" = u.id and a."providerId" = 'credential' where u.id = $1`, [moi.id]);
    if (courriel !== compte.email) { // l'adresse sert à se connecter : une session volée ne suffit pas pour la changer
      const { password } = await comptes.$context;
      if (!req.body.motDePasse || !await password.verify({ hash: compte.password, password: req.body.motDePasse })) {
        throw new Refus(400, 'Écrivez votre mot de passe actuel pour changer d\'adresse e-mail.');
      }
    }
    const courrielChange = courriel !== compte.email;
    try {
      await ecrire(async (c) => {
        await c.query(`update auth_user set name = $2, email = $3,
            "emailVerified" = case when $3 = email then "emailVerified" else $4 end, "updatedAt" = now() where id = $1`,
        [moi.id, nom, courriel, !envoyeur]);
        await c.query('update membres set nom = $2 where id = $1', [moi.id, nom]);
        await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'compte.modifie', ressource: `membre:${moi.id}`,
          details: { courrielModifie: courrielChange } });
      });
    } catch (e: any) {
      if (e.code === '23505') throw new Refus(400, 'Cette adresse e-mail a déjà un compte.');
      throw e;
    }
    // Avec SMTP, la nouvelle adresse doit être vérifiée : un lien y est envoyé.
    if (courrielChange && envoyeur) {
      try { await comptes.api.sendVerificationEmail({ body: { email: courriel }, headers: entetes(req) }); }
      catch (e: any) {
        req.log.error(e);
        await base.query('update auth_user set "emailVerified" = true where id = $1 and email = $2', [moi.id, courriel]).catch(() => {});
      }
    }
    return { ok: true };
  });
  app.post<{ Body: { actuel: string; nouveau: string } }>('/api/moi/mot-de-passe', {
    schema: { body: corps({ actuel: texte(128), nouveau: texte(128) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'compte');
    const { actuel, nouveau } = req.body;
    if (nouveau.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    try {
      const { headers } = await comptes.api.changePassword({
        body: { currentPassword: actuel, newPassword: nouveau, revokeOtherSessions: true }, headers: entetes(req), returnHeaders: true,
      });
      await ecrire((c) => tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'compte.mot_de_passe', ressource: `membre:${moi.id}` }));
      poserCookies(rep, headers);
      return { ok: true };
    } catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Le mot de passe actuel est incorrect.');
      throw e;
    }
  });
  app.post<{ Body: { courriel: string; motDePasse: string } }>('/api/session', {
    schema: { body: corps({ courriel: texte(200), motDePasse: texte(128) }) },
  }, async (req, rep) => {
    verifierLimite('session', req);
    const { courriel, motDePasse } = req.body;
    try {
      const { headers, response } = await comptes.api.signInEmail({
        body: { email: courriel.trim().toLowerCase(), password: motDePasse }, headers: entetes(req), returnHeaders: true,
      });
      if (!await trouverMembre(base, response.user.id)) {
        await comptes.api.signOut({ headers, returnHeaders: true }).catch(() => {}); // ne pas laisser une session de compte désactivé
        throw new Refus(403, 'Ce compte n\'est plus actif.');
      }
      poserCookies(rep, headers);
      return { ok: true };
    } catch (e: any) {
      if (e?.body?.code === 'EMAIL_NOT_VERIFIED') throw new Refus(403, 'Vérifiez votre adresse e-mail avant de vous connecter. Un lien vous a été envoyé.');
      if (e?.name === 'APIError' || e?.statusCode === 401) throw new Refus(401, 'L\'adresse ou le mot de passe ne correspond pas. Vérifiez-les, puis réessayez.');
      throw e;
    }
  });
  app.delete('/api/session', async (req, rep) => {
    verifierLimite('session', req);
    const { headers } = await comptes.api.signOut({ headers: entetes(req), returnHeaders: true });
    poserCookies(rep, headers);
    return { ok: true };
  });

  // ---------- Identité : vérification du courriel et nouveau mot de passe (#25) ----------
  const REPONSE_OUVERTE = 'Si cette adresse correspond à un compte, un lien pour choisir un nouveau mot de passe vient d\'être envoyé. Il est valable 30 minutes.';
  const LIEN_INVALIDE = 'Ce lien n\'est plus valable ou a déjà servi. Demandez un nouveau lien.';
  // La réponse est toujours la même, que l'adresse ait un compte ou non.
  app.post<{ Body: { courriel: string } }>('/api/mot-de-passe/oublie', {
    schema: { body: corps({ courriel: texte(200) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    if (envoyeur) {
      try { await comptes.api.requestPasswordReset({ body: { email: courriel } }); }
      catch (e: any) { req.log.error(e); } // une panne d'envoi ne révèle pas si l'adresse a un compte
    }
    return { ok: true, message: REPONSE_OUVERTE };
  });
  app.post<{ Body: { jeton: string; motDePasse: string } }>('/api/mot-de-passe/nouveau', {
    schema: { body: corps({ jeton: texte(500), motDePasse: texte(128) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const { jeton, motDePasse } = req.body;
    if (motDePasse.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    if (!envoyeur) throw new Refus(400, LIEN_INVALIDE);
    const { rows: [jetonConnu] } = await base.query(
      'select value as "userId" from auth_verification where identifier = $1 and "expiresAt" > now()', [`reset-password:${jeton}`]);
    try {
      // Better Auth consomme le jeton (usage unique) et ferme les autres sessions.
      await comptes.api.resetPassword({ body: { token: jeton, newPassword: motDePasse } });
    } catch (e: any) {
      if (e?.name === 'APIError' || e?.statusCode === 400) throw new Refus(400, LIEN_INVALIDE);
      throw e;
    }
    if (jetonConnu) {
      try {
        const { rows: [m] } = await base.query(`select a.espace_id as "espaceId" from appartenances a
          join membres m on m.id = a.membre_id where m.id = $1 and m.desactive_le is null order by a.espace_id limit 1`, [jetonConnu.userId]);
        if (m) await ecrire((c) => tracer(c, { espaceId: m.espaceId, acteurId: jetonConnu.userId, action: 'compte.mot_de_passe_retrouve', ressource: `membre:${jetonConnu.userId}` }));
      } catch (e: any) { req.log.error(e); }
    }
    return { ok: true };
  });
  app.post<{ Body: { jeton: string } }>('/api/verifier-courriel', {
    schema: { body: corps({ jeton: texte(2000) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    if (!envoyeur) throw new Refus(400, LIEN_INVALIDE);
    try { await comptes.api.verifyEmail({ query: { token: req.body.jeton } }); }
    catch (e: any) {
      if (e?.name === 'APIError' || e?.statusCode === 400 || e?.statusCode === 401) throw new Refus(400, LIEN_INVALIDE);
      throw e;
    }
    return { ok: true };
  });
  // Renvoyer un lien de vérification à une adresse, sans dire si elle a un compte.
  const REPONSE_VERIFICATION = 'Si cette adresse correspond à un compte non vérifié, un nouveau lien de vérification vient d\'être envoyé.';
  app.post<{ Body: { courriel: string } }>('/api/renvoyer-verification', {
    schema: { body: corps({ courriel: texte(200) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    if (envoyeur) {
      try { await comptes.api.sendVerificationEmail({ body: { email: courriel } }); }
      catch (e: any) { req.log.error(e); }
    }
    return { ok: true, message: REPONSE_VERIFICATION };
  });
  // Renvoyer le lien de vérification à son propre compte.
  app.post('/api/moi/verifier-courriel', async (req) => {
    const moi = await exiger(req, undefined, 'identite');
    if (!envoyeur) throw new Refus(400, 'L\'envoi de courriel n\'est pas réglé.');
    const { rows: [compte] } = await base.query('select email, "emailVerified" from auth_user where id = $1', [moi.id]);
    if (!compte) throw new Refus(404, 'Ce compte n\'existe pas.');
    if (compte.emailVerified) throw new Refus(400, 'Cette adresse e-mail est déjà vérifiée.');
    try { await comptes.api.sendVerificationEmail({ body: { email: compte.email }, headers: entetes(req) }); }
    catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Le lien n\'a pas pu être envoyé. Réessayez.');
      throw e;
    }
    return { ok: true };
  });

  // ---------- Avis des testeurs (#17) ----------
  // Le rôle et l'espace viennent de l'appartenance vérifiée, jamais du navigateur.
  // Le navigateur est celui que l'appareil envoie déjà dans l'en-tête ; rien n'est capturé d'autre.
  app.post<{ Body: { texte: string; page: string } }>('/api/avis', {
    schema: { body: corps({ texte: texte(M.AVIS_TEXTE_MAX, 0), page: texte(120, 0) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'avis');
    const { texte: texteAvis, page } = M.verifierAvis({ texte: req.body.texte, page: req.body.page });
    const navigateur = (req.headers['user-agent'] || '').trim().slice(0, 300) || 'Inconnu';
    const id = await ecrire(async (c) => {
      const { rows: [{ id }] } = await c.query(`insert into avis (espace_id, auteur_id, auteur_role, texte, page, navigateur)
        values ($1, $2, $3, $4, $5, $6) returning id`, [moi.espaceId, moi.id, moi.role, texteAvis, page, navigateur]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'avis.envoye', ressource: `avis:${id}`,
        details: { page, role: moi.role } }); // le texte de l'avis n'est jamais recopié dans la trace
      return id;
    });
    return rep.code(201).send({ id });
  });
  // Seul le responsable de l'espace lit les avis (dans /api/donnees) et peut les marquer traités.
  app.post<{ Params: { id: string } }>('/api/avis/:id/traite', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'responsable', 'avis');
    await ecrire(async (c) => {
      const { rows: [a] } = await c.query('select id, traite_le from avis where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!a) throw new Refus(404, 'Cet avis n\'existe pas.');
      if (a.traite_le) return; // déjà traité : rien ne change
      await c.query('update avis set traite_le = now(), traite_par = $2 where id = $1', [a.id, moi.id]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'avis.traite', ressource: `avis:${a.id}` });
    });
    return { ok: true };
  });

  const invitationValable = 'code = $1 and expire_le > now() and utilisees < places';
  const PERIMEE = 'Cette invitation n\'est plus valable. Demandez un nouveau lien.';
  app.post<{ Body: { code: string } }>('/api/invitation', { schema: { body: corps({ code: texte(64) }) } }, async (req) => {
    verifierLimite('invitation', req);
    const { rows } = await base.query(`select role, (select nom from membres where id = cree_par) as de from invitations where ${invitationValable}`, [req.body.code]);
    if (!rows[0]) throw new Refus(404, PERIMEE);
    return rows[0];
  });
  app.post<{ Body: { code?: string; nom: string; courriel: string; motDePasse: string } }>('/api/inscription', {
    schema: { body: corps({ code: texte(64), nom: texte(40), courriel: texte(200), motDePasse: texte(128) }, ['nom', 'courriel', 'motDePasse']) },
  }, async (req, rep) => {
    verifierLimite('inscription', req);
    const { code, motDePasse } = req.body;
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez un nom ou un pseudonyme.');
    if (motDePasse.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    if (!code && !config.inscriptionOuverte) throw new Refus(403, 'Il faut une invitation pour créer un compte.');
    if (code && !(await base.query(`select 1 from invitations where ${invitationValable}`, [code])).rowCount) throw new Refus(404, PERIMEE);
    let compte;
    try {
      compte = await comptes.api.signUpEmail({
        body: { email: req.body.courriel.trim().toLowerCase(), password: motDePasse, name: nom }, headers: entetes(req), returnHeaders: true,
      });
    } catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Cette adresse e-mail n\'est pas valide ou a déjà un compte.');
      throw e;
    }
    const id = compte.response.user.id;
    if (!(await base.query('select 1 from auth_user where id = $1', [id])).rowCount) {
      // Avec vérification obligatoire, Better Auth répond la même chose pour une adresse déjà prise.
      throw new Refus(400, 'Cette adresse e-mail n\'est pas valide ou a déjà un compte.');
    }
    let espaceDuReviewer: string | null = null;
    try {
      espaceDuReviewer = await ecrire(async (c) => {
        // Sans invitation, on ne peut devenir que contributeur.
        const { rows } = code ? await c.query(`update invitations set utilisees = utilisees + 1 where ${invitationValable} returning role, espace_id`, [code])
          : await c.query("select 'contributeur' as role, id as espace_id from espaces order by cree_le limit 1");
        if (!rows[0]) throw new Refus(404, PERIMEE); // la dernière place vient d'être prise
        // Sans SMTP, l'adresse est utilisée comme avant ; avec SMTP, elle reste à vérifier.
        if (!envoyeur) await c.query('update auth_user set "emailVerified" = true where id = $1', [id]);
        await c.query('insert into membres (id, nom) values ($1, $2)', [id, nom]);
        await c.query('insert into appartenances (membre_id, espace_id, role) values ($1, $2, $3)', [id, rows[0].espace_id, rows[0].role]);
        await tracer(c, { espaceId: rows[0].espace_id, acteurId: id, action: 'compte.inscription', ressource: `membre:${id}`,
          details: { role: rows[0].role, parInvitation: Boolean(code) } });
        if (code) await tracer(c, { espaceId: rows[0].espace_id, acteurId: id, action: 'invitation.utilisee', ressource: 'invitation', details: { role: rows[0].role } });
        return rows[0].role === 'reviewer' ? rows[0].espace_id : null;
      });
    } catch (e) {
      await base.query('delete from auth_user where id = $1', [id]);
      throw e;
    }
    if (espaceDuReviewer) await affecterNouvelles(espaceDuReviewer);
    if (envoyeur) return rep.code(201).send({ ok: true, verificationRequise: true });
    poserCookies(rep, compte.headers);
    return rep.code(201).send({ ok: true });
  });

  app.post<{ Body: { role: Role; places: number; courriel?: string } }>('/api/invitations', {
    schema: { body: corps({ role: { enum: ['responsable', 'reviewer', 'contributeur'] }, places: { type: 'integer', minimum: 1, maximum: 500 }, courriel: texte(200) }, ['role', 'places']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'invitation');
    const { role, places } = req.body;
    if (role !== 'contributeur' && places !== 1) throw new Refus(400, 'Une invitation de responsable ou de reviewer ne sert qu\'une fois.');
    const courriel = req.body.courriel?.trim().toLowerCase() || null;
    if (courriel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    const code = await ecrire(async (c) => {
      const code = await creerInvitation(c, { espaceId: moi.espaceId, role, places, auteur: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'invitation.creee', ressource: 'invitation',
        details: { role, places, ...(courriel && { parCourriel: true }) } });
      return code; // le code n'est jamais écrit dans la trace
    });
    // Le lien reste renvoyé au responsable pour le copier, même quand un e-mail part.
    let envoye = false;
    if (courriel && envoyeur) {
      const lien = `${config.urlPublique}/#invitation=${encodeURIComponent(code)}`;
      const roleNom = role === 'responsable' ? 'responsable' : role === 'reviewer' ? 'reviewer' : 'contributeur';
      try {
        await envoyeur.envoyer({ a: courriel, sujet: 'ORQELYA — Invitation', texte: `Bonjour,

${moi.nom} vous invite sur ORQELYA comme ${roleNom}. Ouvrez ce lien dans les 14 jours :
${lien}

Vous pouvez aussi demander ce lien à ${moi.nom}.` });
        envoye = true;
      } catch (e: any) { req.log.error(e); }
    }
    return rep.code(201).send({ code, envoye });
  });
  app.delete<{ Params: { code: string } }>('/api/invitations/:code', async (req) => {
    const moi = await exiger(req, 'responsable', 'invitation');
    await ecrire(async (c) => {
      const { rows: [inv] } = await c.query('update invitations set expire_le = now() where code = $1 and espace_id = $2 returning role',
        [req.params.code, moi.espaceId]);
      if (inv) await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'invitation.annulee', ressource: 'invitation', details: { role: inv.role } });
    });
    return { ok: true };
  });
  // Ajouter un compte existant à l'espace actif, avec le rôle choisi. Un même compte garde ses
  // autres espaces et leurs rôles.
  app.post<{ Body: { membreId: string; role: Role } }>('/api/membres', {
    schema: { body: corps({ membreId: texte(100), role: { enum: ['responsable', 'reviewer', 'contributeur'] } }) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.body.membreId === moi.id) throw new Refus(400, 'Vous appartenez déjà à cet espace.');
    const id = await ecrire(async (c) => {
      const { rows: [m] } = await c.query('select id, nom from membres where id = $1 and desactive_le is null', [req.body.membreId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      const { rowCount } = await c.query('select 1 from appartenances where membre_id = $1 and espace_id = $2', [m.id, moi.espaceId]);
      if (rowCount) throw new Refus(409, 'Ce compte appartient déjà à cet espace.');
      await c.query('insert into appartenances (membre_id, espace_id, role) values ($1, $2, $3)', [m.id, moi.espaceId, req.body.role]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.ajoute', ressource: `membre:${m.id}`,
        details: { nom: m.nom, role: req.body.role } });
      return m.id;
    });
    if (req.body.role === 'reviewer') await affecterNouvelles(moi.espaceId);
    return rep.code(201).send({ ok: true, id });
  });
  app.delete<{ Params: { id: string } }>('/api/membres/:id', async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.params.id === moi.id) throw new Refus(400, 'Vous ne pouvez pas désactiver votre propre compte.');
    await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      await c.query('delete from appartenances where membre_id = $1 and espace_id = $2', [req.params.id, moi.espaceId]);
      // Ses voix encore à écouter se libèrent pour un autre reviewer ; ses recours en cours redeviennent à affecter.
      const { rows: ouvertes } = await c.query(`select a.id from affectations_reviewers a join campagnes ca on ca.id = a.campagne_id
        where a.reviewer_id = $1 and ca.espace_id = $2 and a.etat in ('assigned', 'in_progress') order by a.id for update of a`,
      [req.params.id, moi.espaceId]);
      if (ouvertes.length) await libererAffectations(c, { ids: ouvertes.map((a) => a.id) }, { motif: MOTIF_DEPART, acteurId: moi.id });
      const { rowCount: autres } = await c.query('select 1 from appartenances where membre_id = $1 limit 1', [req.params.id]);
      // Un compte qui n'appartient plus à aucun espace est désactivé ; ses autres espaces restent intacts.
      if (!autres) {
        await c.query('update membres set desactive_le = now() where id = $1', [req.params.id]);
        await c.query('delete from auth_session where "userId" = $1', [req.params.id]);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.desactive', ressource: `membre:${req.params.id}`,
        details: { nom: m.nom, role: m.role } });
    });
    await affecterNouvelles(moi.espaceId);
    return { ok: true };
  });

  // Changer le rôle d'un membre est une action sensible : elle est réservée au responsable et tracée.
  app.patch<{ Params: { id: string }; Body: { role: Role } }>('/api/membres/:id/role', {
    schema: { body: corps({ role: { enum: ['responsable', 'reviewer', 'contributeur'] } }) },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.params.id === moi.id) throw new Refus(400, 'Vous ne pouvez pas changer votre propre rôle.');
    await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.id, m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m, a`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      if (m.role === req.body.role) return;
      if (m.role === 'reviewer') {
        // Seules les voix encore réellement à écouter bloquent : une voix retirée, expirée ou illisible est déjà libérée.
        const { rowCount } = await c.query(`select 1 from affectations_reviewers a
          join campagnes c on c.id = a.campagne_id join revisions r on r.id = a.revision_id join elements e on e.id = r.element_id
          where a.reviewer_id = $1 and c.espace_id = $2 and a.etat in ('assigned', 'in_progress')
            and r.est_courante and e.retire_le is null and r.fichier_efface_le is null
            and (a.tour = 'appel' or r.statut = 'envoye')
            and (a.tour <> 'appel' or exists (select 1 from recours rc
              where rc.affectation_id = a.id and rc.statut in ('soumis', 'en_examen'))) limit 1`, [m.id, moi.espaceId]);
        if (rowCount) throw new Refus(409, 'Ce reviewer a des voix en attente. Il doit d\'abord les terminer ou se récuser.');
      }
      await c.query('update appartenances set role = $3 where membre_id = $1 and espace_id = $2', [m.id, moi.espaceId, req.body.role]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.role_modifie', ressource: `membre:${m.id}`,
        details: { nom: m.nom, de: m.role, vers: req.body.role } });
    });
    if (req.body.role === 'reviewer') await affecterNouvelles(moi.espaceId);
    return { ok: true };
  });

  // Sans envoi de courriel, un responsable donne lui-même un nouveau mot de passe. Il n'est affiché qu'une fois.
  app.post<{ Params: { id: string } }>('/api/membres/:id/mot-de-passe', async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    const motDePasse = await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.id, m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      if (m.role === 'responsable') throw new Refus(403, 'Le mot de passe d\'un responsable ne se change pas ici.');
      const motDePasse = await changerMotDePasse(c, comptes, m.id);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.mot_de_passe_reinitialise', ressource: `membre:${m.id}`,
        details: { nom: m.nom, role: m.role } });
      return motDePasse; // jamais écrit dans la trace
    });
    return { motDePasse };
  });

  // ---------- Lecture ----------
  app.get<{ Querystring: { depuis?: string } }>('/api/donnees', async (req, rep) => {
    const moi = await exiger(req, undefined, 'lecture');
    const revision = `${moi.espaceId}-${moi.role}-${(await base.query('select last_value from revision')).rows[0].last_value}`;
    if (req.query.depuis === revision) return rep.code(204).send();
    const chef = moi.role === 'responsable';
    const reviewer = moi.role === 'reviewer';
    const [campagnes, etatsCampagnes, accords, elements, contributions, revisions, versions, membres, invitations, affectations, etatsAffectations, audit,
      gestionnairesCampagne, commanditairesCampagne, autorisationsAcces, controlesAudio,
      sommesDues, reglements, lotsPaiement, lotsPaiementItems, tentativesPaiement, rapprochementsPaiement, correctionsReglement,
      decisionsRevue, recours, avis] = await Promise.all([
      // Un brouillon ou une campagne seulement configurée reste invisible aux autres rôles.
      // Le contenu affiché est celui de la version des règles applicable maintenant.
      // Un reviewer ne voit que les campagnes où il a une affectation active.
      base.query(`select c.id, coalesce(v.titre, c.titre) as titre, coalesce(v.description, c.description) as description,
          coalesce(v.langue, c.langue) as langue, coalesce(v.prix, c.prix) as prix, coalesce(v.devise, c.devise) as devise,
          coalesce(v.textes_relus, c.textes_relus) as "textesRelus", coalesce(v.taches, c.taches) as taches,
          coalesce(v.accord_texte, c.accord_texte) as "accordTexte", c.etat, c.cree_par as "creePar", c.cree_le as "creeLe",
          c.initiateur_type as "initiateurType", c.initiateur_membre_id as "initiateurMembreId", c.initiateur_espace_id as "initiateurEspaceId",
          v.id as "versionId", v.numero as "versionNumero",
          coalesce(v.reviewers_requis, 1) as "reviewersRequis", coalesce(v.delai_recours_jours, 14) as "delaiRecoursJours"
        from campagnes c
        left join lateral (
          select cv.* from campagne_versions cv
          where cv.campagne_id = c.id and cv.statut in ('approved', 'active') and cv.date_effet <= now()
          order by cv.date_effet desc, cv.numero desc limit 1
        ) v on true
        where c.espace_id = $1 and ($2 or c.etat not in ('draft', 'configured'))
          and (not $4 or exists (
            select 1 from affectations_reviewers a join revisions r on r.id = a.revision_id join elements e on e.id = r.element_id
            where a.campagne_id = c.id and a.reviewer_id = $3 and a.etat <> 'recused'))
        order by c.cree_le`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select e.campagne_id as "campagneId", e.etat, e.precedent, e.le, e.auteur_id as "auteurId", m.nom as "auteurNom"
        from campagne_etats e join campagnes c on c.id = e.campagne_id left join membres m on m.id = e.auteur_id
        where c.espace_id = $1 and ($2 or c.etat not in ('draft', 'configured'))
          and (not $4 or exists (
            select 1 from affectations_reviewers a join revisions r on r.id = a.revision_id join elements el on el.id = r.element_id
            where a.campagne_id = c.id and a.reviewer_id = $3 and a.etat <> 'recused'))
        order by e.id`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select a.id, a.campagne_id as "campagneId", a.contributeur_id as "contributeurId", m.nom as "contributeurNom", a.version, a.texte,
          a.version_id as "versionId", a.donne_le as "donneLe", a.retire_le as "retireLe"
        from accords a join membres m on m.id = a.contributeur_id join campagnes c on c.id = a.campagne_id
        where c.espace_id = $1 and ($2 or a.contributeur_id = $3) order by a.donne_le`, [moi.espaceId, chef, moi.id]),
      // Le reviewer juge une voix, pas une personne : il ne reçoit ni le nom ni l'identité complète.
      // Il ne reçoit aussi que les révisions qui lui sont affectées.
      base.query(`select e.id, e.contribution_id as "contributionId", e.revision_courante_id as "revisionId", r.numero as "revisionNumero",
          (select count(*)::int from revisions rr where rr.element_id = e.id) as "nombreRevisions",
          e.version_id as "versionId", ev.numero as "versionNumero",
          e.campagne_id as "campagneId", e.tache_id as "tacheId", e.type, e.contributeur_id as "contributeurId",
          case when $4 then 'Contributeur ' || left(md5(e.contributeur_id), 4) else m.nom end as "contributeurNom",
          e.accord_id as "accordId", e.prix, e.devise, r.statut, r.motif, 'microphone' as source, r.mime, r.duree_ms as "dureeMs",
          r.octets, r.sha256, r.cretes, r.soumise_le as "creeLe", e.retire_le as "retireLe", r.fichier_efface_le as "effaceLe",
          af.id as "affectationId", af.etat as "affectationEtat", af.tour as "affectationTour",
          exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen')) as suspendu,
          (r.statut = 'envoye' and (
            select count(distinct d.resultat) from decisions d
            where d.revision_id = r.id and d.tour in ('initial', 'second_reviewer') and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective'
          ) > 1) as "tieBreakerRequis",
          case when r.statut = 'envoye' then null else json_build_object('resultat', r.statut, 'motif', coalesce(r.motif, ''), 'le', r.decide_le,
            'revisionId', r.id,
            'decisionId', (select d.id from decisions d where d.revision_id = r.id and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective' order by d.id desc limit 1),
            'tour', (select d.tour from decisions d where d.revision_id = r.id and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective' order by d.id desc limit 1),
            'parMoi', exists (select 1 from decisions d where d.revision_id = r.id and d.auteur_id = $3 and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective')) end as decision
        from elements e join revisions r on r.id = e.revision_courante_id join membres m on m.id = e.contributeur_id
          join campagnes c on c.id = e.campagne_id left join campagne_versions ev on ev.id = e.version_id
          left join lateral (
            select a.id, a.etat, a.tour from affectations_reviewers a
            where a.revision_id = r.id and a.reviewer_id = $3 and a.etat <> 'recused'
            order by a.affectee_le desc, a.id desc limit 1
          ) af on true
        where c.espace_id = $1
          and ($2 or ($4 and af.id is not null) or (not $4 and e.contributeur_id = $3))
        order by r.soumise_le`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select co.id, co.campagne_id as "campagneId", co.tache_id as "tacheId", co.contributeur_id as "contributeurId",
          co.accord_id as "accordId", co.version_id as "versionId", cv.numero as "versionNumero", co.soumise_le as "soumiseLe"
        from contributions co join campagnes c on c.id = co.campagne_id left join campagne_versions cv on cv.id = co.version_id
        where c.espace_id = $1
          and ($2 or ($4 and exists (
            select 1 from elements e join affectations_reviewers a on a.revision_id = e.revision_courante_id
            where e.contribution_id = co.id and a.reviewer_id = $3 and a.etat <> 'recused'))
            or (not $4 and co.contributeur_id = $3))
        order by co.soumise_le`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select r.id, r.element_id as "elementId", r.numero, r.est_courante as "estCourante", r.statut, r.motif,
          r.motif_changement as "motifChangement", r.sha256, r.duree_ms as "dureeMs", r.octets, r.mime,
          r.version_id as "versionId", rv.numero as "versionNumero",
          r.soumise_le as "soumiseLe", r.decide_le as "decideLe", r.fichier_efface_le as "effaceLe"
        from revisions r join elements e on e.id = r.element_id join campagnes c on c.id = e.campagne_id
          left join campagne_versions rv on rv.id = r.version_id
          left join lateral (
            select a.id from affectations_reviewers a
            where a.revision_id = e.revision_courante_id and a.reviewer_id = $3 and a.etat <> 'recused' limit 1
          ) af on true
        where c.espace_id = $1
          and ($2 or ($4 and r.id = e.revision_courante_id and af.id is not null) or (not $4 and e.contributeur_id = $3))
        order by r.element_id, r.numero`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select v.id, v.campagne_id as "campagneId", v.numero, v.titre, v.description, v.langue, v.prix, v.devise,
          v.textes_relus as "textesRelus", v.taches, v.accord_texte as "accordTexte",
          v.reviewers_requis as "reviewersRequis", v.delai_recours_jours as "delaiRecoursJours",
          v.auteur_id as "auteurId", m.nom as "auteurNom", v.motif, v.date_effet as "dateEffet", v.statut,
          v.approuve_par as "approuvePar", ma.nom as "approuveParNom", v.approuve_le as "approuveLe", v.cree_le as "creeLe"
        from campagne_versions v join campagnes c on c.id = v.campagne_id
          join membres m on m.id = v.auteur_id left join membres ma on ma.id = v.approuve_par
        where c.espace_id = $1 and ($2 or c.etat not in ('draft', 'configured'))
          and (not $4 or exists (
            select 1 from affectations_reviewers a join revisions r on r.id = a.revision_id join elements e on e.id = r.element_id
            where a.campagne_id = c.id and a.reviewer_id = $3 and a.etat <> 'recused'))
        order by v.campagne_id, v.numero`, [moi.espaceId, chef, moi.id, reviewer]),
      chef ? base.query(`select m.id, m.nom, a.role, u.email as courriel from membres m join appartenances a on a.membre_id = m.id join auth_user u on u.id = m.id
        where a.espace_id = $1 and m.desactive_le is null order by m.cree_le`, [moi.espaceId]) : null,
      chef ? base.query(`select code, role, places, utilisees, expire_le as "expireLe" from invitations
        where espace_id = $1 and expire_le > now() and utilisees < places order by cree_le desc`, [moi.espaceId]) : null,
      chef || reviewer ? base.query(`select a.id, a.campagne_id as "campagneId", a.revision_id as "revisionId", a.reviewer_id as "reviewerId",
          m.nom as "reviewerNom", a.etat, a.tour, a.version_id as "versionId", a.affectee_par as "affecteePar", ap.nom as "affecteeParNom", a.affectee_le as "affecteeLe",
          a.mise_a_jour_le as "miseAJourLe", a.motif_recusation as "motifRecusation", a.recusee_le as "recuseeLe", a.terminee_le as "termineeLe",
          e.id as "elementId", e.tache_id as "tacheId", r.numero as "revisionNumero"
        from affectations_reviewers a join campagnes c on c.id = a.campagne_id join revisions r on r.id = a.revision_id
          join elements e on e.id = r.element_id join membres m on m.id = a.reviewer_id left join membres ap on ap.id = a.affectee_par
        where c.espace_id = $1 and ($2 or a.reviewer_id = $3)
        order by a.affectee_le, a.id`, [moi.espaceId, chef, moi.id]) : null,
      chef || reviewer ? base.query(`select h.id, h.affectation_id as "affectationId", h.precedent, h.etat, h.motif,
          h.auteur_id as "auteurId", am.nom as "auteurNom", h.le
        from affectations_reviewers_etats h join affectations_reviewers a on a.id = h.affectation_id join campagnes c on c.id = a.campagne_id
          left join membres am on am.id = h.auteur_id
        where c.espace_id = $1 and ($2 or a.reviewer_id = $3)
        order by h.id`, [moi.espaceId, chef, moi.id]) : null,
      chef ? base.query(`select a.id, a.acteur_id as "acteurId", m.nom as "acteurNom", a.action, a.ressource, a.resultat, a.details, a.le
        from audit a left join membres m on m.id = a.acteur_id
        where a.espace_id = $1 order by a.id desc limit 200`, [moi.espaceId]) : null,
      base.query(`select g.id, g.campagne_id as "campagneId", g.membre_id as "membreId", m.nom as "membreNom",
          g.perimetre, g.mandat_par as "mandatPar", mp.nom as "mandatParNom", g.mandat_le as "mandatLe",
          g.expire_le as "expireLe", g.revoque_le as "revoqueLe", g.revoque_par as "revoquePar"
        from gestionnaires_campagne g join campagnes c on c.id = g.campagne_id
          join membres m on m.id = g.membre_id left join membres mp on mp.id = g.mandat_par
        where c.espace_id = $1 and ($2 or g.membre_id = $3)
        order by g.mandat_le, g.id`, [moi.espaceId, chef, moi.id]),
      chef ? base.query(`select cc.id, cc.campagne_id as "campagneId", cc.commanditaire_id as "commanditaireId",
          co.type, co.nom, co.contact_ref as "contactRef", co.membre_id as "membreId", co.espace_id as "espaceId",
          cc.role, cc.montant_engage as "montantEngage", cc.devise, cc.conditions_ref as "conditionsRef",
          cc.ajoute_par as "ajoutePar", cc.ajoute_le as "ajouteLe"
        from campagne_commanditaires cc join campagnes c on c.id = cc.campagne_id
          join commanditaires co on co.id = cc.commanditaire_id
        where c.espace_id = $1 order by cc.ajoute_le, cc.id`, [moi.espaceId]) : null,
      chef ? base.query(`select a.id, a.campagne_id as "campagneId", a.beneficiaire_type as "beneficiaireType",
          a.beneficiaire_membre_id as "beneficiaireMembreId", a.beneficiaire_espace_id as "beneficiaireEspaceId",
          a.permissions, a.perimetre, a.accorde_par as "accordePar", a.accorde_le as "accordeLe",
          a.expire_le as "expireLe", a.revoque_le as "revoqueLe", a.revoque_par as "revoquePar", a.motif
        from autorisations_acces a join campagnes c on c.id = a.campagne_id
        where c.espace_id = $1 order by a.accorde_le, a.id`, [moi.espaceId]) : null,
      // Les contrôles du son suivent les mêmes règles de visibilité que les révisions.
      base.query(`select c.id, c.revision_id as "revisionId", c.version_controles as "versionControles", c.statut,
          c.duree_ms as "dureeMs", c.silence_ms as "silenceMs", c.silence_max_ms as "silenceMaxMs",
          c.volume_db::float8 as "volumeDb", c.crete_db::float8 as "creteDb", c.sature,
          c.alertes, c.motif, c.demandee_par as "demandeePar", c.mesure_le as "mesureLe"
        from controles_audio c join revisions r on r.id = c.revision_id join elements e on e.id = r.element_id
          join campagnes ca on ca.id = e.campagne_id
        where ca.espace_id = $1
          and ($2 or ($4 and r.id = e.revision_courante_id and exists (
            select 1 from affectations_reviewers a where a.revision_id = e.revision_courante_id and a.reviewer_id = $3 and a.etat <> 'recused'))
            or (not $4 and e.contributeur_id = $3))
        order by c.mesure_le desc, c.id desc`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select s.id, s.element_id as "elementId", s.revision_id as "revisionId", s.beneficiaire_id as "beneficiaireId",
          m.nom as "beneficiaireNom", s.montant, s.devise, s.version_id as "versionId", v.numero as "versionNumero",
          s.statut, s.cree_le as "creeLe", e.campagne_id as "campagneId", e.tache_id as "tacheId"
        from sommes_dues s join elements e on e.id = s.element_id join campagnes c on c.id = e.campagne_id
          join membres m on m.id = s.beneficiaire_id left join campagne_versions v on v.id = s.version_id
        where c.espace_id = $1 and ($2 or (not $4 and s.beneficiaire_id = $3))
        order by s.cree_le desc, s.id`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select r.id, r.item_id as "itemId", r.somme_due_id as "sommeDueId", r.beneficiaire_id as "beneficiaireId",
          m.nom as "beneficiaireNom", r.montant_regle as "montantRegle", r.frais, r.devise,
          r.reference_externe as "referenceExterne", r.preuve, r.confirme_le as "confirmeLe", r.cree_par as "creePar",
          coalesce((select sum(cr.montant)::int from corrections_reglement cr where cr.reglement_id = r.id), 0) as "corrige"
        from reglements r join lots_paiement_items i on i.id = r.item_id join lots_paiement l on l.id = i.lot_id
          join membres m on m.id = r.beneficiaire_id
        where l.espace_id = $1 and ($2 or (not $4 and r.beneficiaire_id = $3))
        order by r.confirme_le desc, r.id`, [moi.espaceId, chef, moi.id, reviewer]),
      chef ? base.query(`select l.id, l.moyen, l.devise, l.statut, l.reference_externe as "referenceExterne",
          l.cree_par as "creePar", m.nom as "creeParNom", l.cree_le as "creeLe", l.clos_le as "closLe"
        from lots_paiement l left join membres m on m.id = l.cree_par
        where l.espace_id = $1 order by l.cree_le desc, l.id`, [moi.espaceId]) : null,
      chef ? base.query(`select i.id, i.lot_id as "lotId", i.somme_due_id as "sommeDueId", i.beneficiaire_id as "beneficiaireId",
          m.nom as "beneficiaireNom", i.montant, i.devise, i.frais, i.statut, i.actif, i.cree_le as "creeLe",
          s.element_id as "elementId", s.revision_id as "revisionId", e.campagne_id as "campagneId", e.tache_id as "tacheId"
        from lots_paiement_items i join lots_paiement l on l.id = i.lot_id
          join sommes_dues s on s.id = i.somme_due_id join elements e on e.id = s.element_id
          join membres m on m.id = i.beneficiaire_id
        where l.espace_id = $1 order by i.cree_le, i.id`, [moi.espaceId]) : null,
      chef ? base.query(`select t.id, t.item_id as "itemId", t.numero, t.cle_idempotence as "cleIdempotence", t.resultat,
          t.montant, t.devise, t.beneficiaire_id as "beneficiaireId", t.reference_externe as "referenceExterne",
          t.preuve, t.motif, t.cree_par as "creePar", t.cree_le as "creeLe"
        from tentatives_paiement t join lots_paiement_items i on i.id = t.item_id join lots_paiement l on l.id = i.lot_id
        where l.espace_id = $1 order by t.item_id, t.numero`, [moi.espaceId]) : null,
      chef ? base.query(`select r.id, r.tentative_id as "tentativeId", r.resultat, r.reference_externe as "referenceExterne",
          r.preuve, r.cree_par as "creePar", r.cree_le as "creeLe"
        from rapprochements_paiement r join tentatives_paiement t on t.id = r.tentative_id
          join lots_paiement_items i on i.id = t.item_id join lots_paiement l on l.id = i.lot_id
        where l.espace_id = $1 order by r.cree_le, r.id`, [moi.espaceId]) : null,
      chef ? base.query(`select c.id, c.reglement_id as "reglementId", c.montant, c.devise, c.motif, c.preuve,
          c.cree_par as "creePar", c.cree_le as "creeLe"
        from corrections_reglement c join reglements r on r.id = c.reglement_id
          join lots_paiement_items i on i.id = r.item_id join lots_paiement l on l.id = i.lot_id
        where l.espace_id = $1 order by c.cree_le, c.id`, [moi.espaceId]) : null,
      // Un reviewer ne voit les décisions des autres qu'une fois la révision tranchée,
      // ou lorsqu'il examine lui-même le recours (la décision initiale reste alors lisible).
      base.query(`select d.id, d.element_id as "elementId", d.revision_id as "revisionId", d.auteur_id as "auteurId",
          m.nom as "auteurNom", d.resultat, d.motif, d.le, d.tour, d.affectation_id as "affectationId",
          d.statut, d.remplacee_par_id as "remplaceeParId", d.recours_id as "recoursId",
          d.decision_appel as "decisionAppel"
        from decisions d join revisions r on r.id = d.revision_id join elements e on e.id = r.element_id
          join campagnes c on c.id = e.campagne_id left join membres m on m.id = d.auteur_id
        where c.espace_id = $1
          and ($2 or (not $4 and e.contributeur_id = $3)
            or ($4 and (d.auteur_id = $3 or exists (
              select 1 from affectations_reviewers a where a.revision_id = d.revision_id
                and a.reviewer_id = $3 and a.etat <> 'recused'))
              and (r.statut <> 'envoye' or d.auteur_id = $3 or exists (
                select 1 from affectations_reviewers a where a.revision_id = d.revision_id
                  and a.reviewer_id = $3 and a.tour in ('tie_breaker', 'appel') and a.etat <> 'recused'))))
        order by d.id`, [moi.espaceId, chef, moi.id, reviewer]),
      base.query(`select rc.id, rc.decision_id as "decisionId", rc.element_id as "elementId", rc.revision_id as "revisionId",
          rc.appelant_id as "appelantId",
          case when $4 then 'Contributeur ' || left(md5(rc.appelant_id), 4) else ma.nom end as "appelantNom",
          rc.type_motif as "typeMotif", rc.motif,
          rc.decouvert_le as "decouvertLe", rc.depose_le as "deposeLe", rc.delai_le as "delaiLe", rc.statut,
          rc.affectation_id as "affectationId", rc.decision_appel_id as "decisionAppelId", rc.resultat,
          rc.motif_decision as "motifDecision", rc.decide_le as "decideLe",
          ra.reviewer_id as "reviewerId", mr.nom as "reviewerNom"
        from recours rc join elements e on e.id = rc.element_id join campagnes c on c.id = e.campagne_id
          left join membres ma on ma.id = rc.appelant_id
          left join affectations_reviewers ra on ra.id = rc.affectation_id
          left join membres mr on mr.id = ra.reviewer_id
        where c.espace_id = $1
          and ($2 or (not $4 and e.contributeur_id = $3)
            or ($4 and (rc.appelant_id = $3 or exists (
              select 1 from affectations_reviewers a where a.revision_id = rc.revision_id
                and a.reviewer_id = $3 and a.etat <> 'recused'))))
        order by rc.depose_le desc, rc.id`, [moi.espaceId, chef, moi.id, reviewer]),
      // Les avis ne sont envoyés qu'au responsable de leur espace, du plus récent au plus ancien.
      chef ? base.query(`select a.id, a.auteur_id as "auteurId", m.nom as "auteurNom", a.auteur_role as "auteurRole",
          a.texte, a.page, a.navigateur, a.cree_le as "creeLe", a.traite_le as "traiteLe",
          a.traite_par as "traitePar", mt.nom as "traiteParNom"
        from avis a join membres m on m.id = a.auteur_id left join membres mt on mt.id = a.traite_par
        where a.espace_id = $1 order by a.cree_le desc, a.id desc`, [moi.espaceId]) : null,
    ]);
    const historique = new Map<string, any[]>();
    for (const { campagneId, ...evenement } of etatsCampagnes.rows) {
      if (!historique.has(campagneId)) historique.set(campagneId, []);
      historique.get(campagneId)!.push(evenement);
    }
    const campagnesAvecHistorique = campagnes.rows.map((c: any) => ({ ...c, historique: historique.get(c.id) ?? [] }));
    const historiqueAffectations = new Map<string, any[]>();
    for (const { affectationId, ...evenement } of etatsAffectations?.rows ?? []) {
      if (!historiqueAffectations.has(affectationId)) historiqueAffectations.set(affectationId, []);
      historiqueAffectations.get(affectationId)!.push(evenement);
    }
    const affectationsAvecHistorique = (affectations?.rows ?? []).map((a: any) => ({ ...a, historique: historiqueAffectations.get(a.id) ?? [] }));
    const parContribution = new Map<string, any[]>();
    for (const e of elements.rows) {
      const liste = parContribution.get(e.contributionId) || [];
      liste.push(e);
      parContribution.set(e.contributionId, liste);
    }
    const avecEtat = contributions.rows.map((co: any) => ({ ...co, etat: M.etatContribution(parContribution.get(co.id) || []) }));
    const maintenant = Date.now();
    const parCampagneVersions = new Map<string, any[]>();
    for (const v of versions.rows) {
      if (!parCampagneVersions.has(v.campagneId)) parCampagneVersions.set(v.campagneId, []);
      parCampagneVersions.get(v.campagneId)!.push(v);
    }
    const versionsAvecStatut = versions.rows.map((v: any) => {
      if (!['approved', 'active'].includes(v.statut) || new Date(v.dateEffet).getTime() > maintenant) return v;
      const applicables = (parCampagneVersions.get(v.campagneId) || [])
        .filter((x: any) => ['approved', 'active'].includes(x.statut) && new Date(x.dateEffet).getTime() <= maintenant)
        .sort((a: any, b: any) => (new Date(b.dateEffet).getTime() - new Date(a.dateEffet).getTime()) || (b.numero - a.numero));
      return { ...v, statut: applicables[0]?.id === v.id ? 'active' : 'superseded' };
    });
    const dernierControle = new Map<string, any>();
    for (const controle of controlesAudio.rows) {
      if (!dernierControle.has(controle.revisionId)) dernierControle.set(controle.revisionId, controle);
    }
    const elementsAvecControles = elements.rows.map((e: any) => {
      const controle = dernierControle.get(e.revisionId) ?? null;
      return { ...e, controle, alertesControles: controle?.alertes ?? [] };
    });
    return { revision, copieDeSecours: Boolean(copies), conserverVoix: config.conserverVoix, affectationAuto: config.affectationAuto, campagnes: campagnesAvecHistorique, accords: accords.rows,
      contributions: avecEtat, elements: elementsAvecControles, revisions: revisions.rows, versions: versionsAvecStatut,
      affectations: affectationsAvecHistorique, membres: membres?.rows ?? [], invitations: invitations?.rows ?? [],
      gestionnaires: gestionnairesCampagne?.rows ?? [], commanditaires: commanditairesCampagne?.rows ?? [],
      autorisations: autorisationsAcces?.rows ?? [], controles: controlesAudio.rows,
      sommesDues: sommesDues.rows, reglements: reglements.rows,
      lotsPaiement: lotsPaiement?.rows ?? [], lotsPaiementItems: lotsPaiementItems?.rows ?? [],
      tentativesPaiement: tentativesPaiement?.rows ?? [], rapprochementsPaiement: rapprochementsPaiement?.rows ?? [],
      correctionsReglement: correctionsReglement?.rows ?? [],
      decisions: decisionsRevue.rows, recours: recours.rows,
      ...(chef && { audit: audit?.rows ?? [], avis: avis?.rows ?? [] }) }; // l'historique et les avis ne sont envoyés qu'au responsable
  });

  // ---------- Campagnes et accords ----------
  const champsInitiateur = { initiateurType: { enum: ['plateforme', 'membre', 'espace'] }, initiateurId: texte(100) };
  const champsPolitique = {
    reviewersRequis: { type: 'integer', minimum: 1, maximum: 2 },
    delaiRecoursJours: { type: 'integer', minimum: 1, maximum: 30 },
  };
  app.post<{ Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; initiateurType?: string; initiateurId?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes', {
    schema: { body: corps({ titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0), textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), ...champsInitiateur, ...champsPolitique }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: randomUUID(), maintenant: new Date().toISOString() });
    await ecrire(async (t) => {
      const initiateur = await verifierInitiateur(t, moi, req.body.initiateurType, req.body.initiateurId);
      await t.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par, description, etat,
          initiateur_type, initiateur_membre_id, initiateur_espace_id)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [c.id, moi.espaceId, c.titre, c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, moi.id, req.body.description.trim(), c.etat,
        initiateur.type, initiateur.membreId, initiateur.espaceId]);
      await t.query('insert into campagne_etats (campagne_id, etat, auteur_id) values ($1, $2, $3)', [c.id, c.etat, moi.id]);
      await t.query(`insert into campagne_versions (campagne_id, numero, titre, description, langue, prix, devise, textes_relus,
          taches, accord_texte, auteur_id, motif, date_effet, statut, reviewers_requis, delai_recours_jours)
        values ($1, 1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Version initiale', now(), 'draft', $11, $12)`,
      [c.id, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, moi.id,
        c.reviewersRequis, c.delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.creee', ressource: `campagne:${c.id}`, details: { campagne: c.titre } });
    });
    return rep.code(201).send({ id: c.id });
  });

  app.patch<{ Params: { id: string }; Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; initiateurType?: string; initiateurId?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes/:id', {
    schema: { params: avecId, body: corps({ titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0), textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), ...champsInitiateur, ...champsPolitique }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte']) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'campagne');
    const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: req.params.id, maintenant: new Date().toISOString() });
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const { rows: [camp] } = await t.query('select etat from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!M.campagneModifiable(camp.etat)) throw new Refus(409, 'Une campagne ne se modifie plus une fois ouverte.');
      await t.query(`update campagnes set titre = $3, langue = $4, prix = $5, devise = $6, textes_relus = $7, taches = $8, accord_texte = $9, description = $10
        where id = $1 and espace_id = $2`,
      [req.params.id, moi.espaceId, c.titre, c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, req.body.description.trim()]);
      if (req.body.initiateurType !== undefined) {
        const initiateur = await verifierInitiateur(t, moi, req.body.initiateurType, req.body.initiateurId);
        await t.query(`update campagnes set initiateur_type = $3, initiateur_membre_id = $4, initiateur_espace_id = $5
          where id = $1 and espace_id = $2`, [req.params.id, moi.espaceId, initiateur.type, initiateur.membreId, initiateur.espaceId]);
      }
      const { rows: [actuelle] } = await t.query(`select reviewers_requis, delai_recours_jours from campagne_versions
        where campagne_id = $1 and numero = 1 and statut = 'draft'`, [req.params.id]);
      const reviewersRequis = req.body.reviewersRequis ?? actuelle?.reviewers_requis ?? c.reviewersRequis;
      const delaiRecoursJours = req.body.delaiRecoursJours ?? actuelle?.delai_recours_jours ?? c.delaiRecoursJours;
      await t.query(`update campagne_versions set titre = $2, description = $3, langue = $4, prix = $5, devise = $6,
          textes_relus = $7, taches = $8, accord_texte = $9, date_effet = now(),
          reviewers_requis = $10, delai_recours_jours = $11
        where campagne_id = $1 and numero = 1 and statut = 'draft'`,
      [req.params.id, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte,
        reviewersRequis, delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.modifiee', ressource: `campagne:${req.params.id}`, details: { campagne: c.titre } });
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { etat: string } }>('/api/campagnes/:id/etat', {
    schema: { params: avecId, body: corps({ etat: { enum: M.ETATS_CAMPAGNE } }) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'campagne');
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const { rows: [camp] } = await t.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const vers = M.verifierTransitionCampagne(camp.etat, req.body.etat);
      await t.query('update campagnes set etat = $2 where id = $1 and espace_id = $3', [req.params.id, vers, moi.espaceId]);
      await t.query('insert into campagne_etats (campagne_id, precedent, etat, auteur_id) values ($1, $2, $3, $4)', [req.params.id, camp.etat, vers, moi.id]);
      if (vers === 'open' && camp.etat === 'configured') {
        await t.query(`update campagne_versions set statut = 'active', date_effet = now()
          where campagne_id = $1 and numero = 1 and statut = 'draft'`, [req.params.id]);
      }
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.etat', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, de: camp.etat, vers } });
    });
    return { ok: true, etat: req.body.etat };
  });

  // ---------- Versions des règles ----------
  app.post<{ Params: { id: string }; Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; motif: string; dateEffet?: string; effectiveFrom?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes/:id/versions', {
    schema: { params: avecId, body: corps({
      titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0),
      textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), motif: texte(500), dateEffet: texte(40), effectiveFrom: texte(40),
      ...champsPolitique,
    }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte', 'motif']) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'campagne');
    const id = randomUUID();
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const dateEffet = M.verifierDateEffet(req.body.dateEffet ?? req.body.effectiveFrom);
      const motif = req.body.motif.trim();
      if (!motif) throw new Refus(400, 'Indiquez le motif de la nouvelle version.');
      const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: req.params.id, maintenant: new Date().toISOString() });
      const { rows: [camp] } = await t.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!['open', 'paused'].includes(camp.etat)) throw new Refus(409, 'Une nouvelle version s\'ajoute à une campagne ouverte ou en pause.');
      const { rows: [{ numero }] } = await t.query('select coalesce(max(numero), 0) + 1 as numero from campagne_versions where campagne_id = $1', [req.params.id]);
      const { rows: [actuelle] } = await t.query(`select reviewers_requis, delai_recours_jours from campagne_versions
        where campagne_id = $1 order by numero desc limit 1`, [req.params.id]);
      const reviewersRequis = req.body.reviewersRequis ?? actuelle?.reviewers_requis ?? c.reviewersRequis;
      const delaiRecoursJours = req.body.delaiRecoursJours ?? actuelle?.delai_recours_jours ?? c.delaiRecoursJours;
      await t.query(`insert into campagne_versions (id, campagne_id, numero, titre, description, langue, prix, devise, textes_relus,
          taches, accord_texte, auteur_id, motif, date_effet, statut, reviewers_requis, delai_recours_jours)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending_approval', $15, $16)`,
      [id, req.params.id, numero, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus,
        JSON.stringify(c.taches), c.accordTexte, moi.id, motif, dateEffet, reviewersRequis, delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'version.proposee', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, version: numero } });
    });
    return rep.code(201).send({ id });
  });

  app.post<{ Params: { id: string; versionId: string } }>('/api/campagnes/:id/versions/:versionId/approuver', {
    schema: { params: { type: 'object', required: ['id', 'versionId'], properties: { id: UUID, versionId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (t) => {
      const { rows: [v] } = await t.query(`select v.id, v.statut, v.auteur_id, v.date_effet, v.numero, c.titre as campagne_titre
        from campagne_versions v join campagnes c on c.id = v.campagne_id
        where v.id = $1 and v.campagne_id = $2 and c.espace_id = $3 for update of v`,
      [req.params.versionId, req.params.id, moi.espaceId]);
      if (!v) throw new Refus(404, 'Cette version n\'existe pas.');
      if (v.auteur_id === moi.id) throw new Refus(403, 'L\'auteur d\'une version ne peut pas l\'approuver lui-même.');
      if (v.statut !== 'pending_approval') throw new Refus(409, 'Cette version n\'attend pas d\'approbation.');
      if (new Date(v.date_effet).getTime() <= Date.now()) throw new Refus(400, 'La date d\'effet est passée. Proposez une nouvelle version.');
      await t.query("update campagne_versions set statut = 'approved', approuve_par = $2, approuve_le = now() where id = $1", [v.id, moi.id]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'version.approuvee', ressource: `campagne:${req.params.id}`,
        details: { campagne: v.campagne_titre, version: v.numero } });
    });
    return { ok: true };
  });

  // ---------- Gestionnaires mandatés, commanditaires et accès aux résultats ----------
  app.post<{ Params: { id: string }; Body: { membreId: string; perimetre?: string; expireLe?: string } }>('/api/campagnes/:id/gestionnaires', {
    schema: { params: avecId, body: corps({ membreId: texte(100), perimetre: texte(100), expireLe: texte(40) }, ['membreId']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const expireLe = req.body.expireLe ? new Date(req.body.expireLe) : null;
    if (req.body.expireLe && (expireLe === null || Number.isNaN(expireLe.getTime()) || expireLe.getTime() <= Date.now())) {
      throw new Refus(400, 'La fin du mandat doit être une date future.');
    }
    const id = await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [m] } = await c.query(`select m.id, m.nom from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null`, [req.body.membreId, moi.espaceId]);
      if (!m) throw new Refus(400, 'Ce gestionnaire n\'appartient pas à cet espace.');
      const { rowCount } = await c.query(`select 1 from gestionnaires_campagne
        where campagne_id = $1 and membre_id = $2 and revoque_le is null and (expire_le is null or expire_le > now())`, [camp.id, m.id]);
      if (rowCount) throw new Refus(409, 'Ce gestionnaire a déjà un mandat actif pour cette campagne.');
      const { rows: [g] } = await c.query(`insert into gestionnaires_campagne (campagne_id, membre_id, perimetre, mandat_par, expire_le)
        values ($1, $2, $3, $4, $5) returning id`,
      [camp.id, m.id, (req.body.perimetre || 'campagne').trim() || 'campagne', moi.id, expireLe ? expireLe.toISOString() : null]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.gestionnaire_mandate', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, membre: m.nom } });
      return g.id;
    });
    return rep.code(201).send({ id });
  });
  app.delete<{ Params: { id: string; gestionnaireId: string } }>('/api/campagnes/:id/gestionnaires/:gestionnaireId', {
    schema: { params: { type: 'object', required: ['id', 'gestionnaireId'], properties: { id: UUID, gestionnaireId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [g] } = await c.query(`update gestionnaires_campagne set revoque_le = now(), revoque_par = $3
        where id = $1 and campagne_id = $2 and revoque_le is null returning id, membre_id`, [req.params.gestionnaireId, camp.id, moi.id]);
      if (!g) throw new Refus(404, 'Ce mandat n\'existe pas ou n\'est plus actif.');
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.gestionnaire_revoque', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, mandat: g.id } });
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { nom: string; type?: string; role?: string; montantEngage?: number; devise?: string; contact?: string; membreId?: string; espaceId?: string } }>('/api/campagnes/:id/commanditaires', {
    schema: { params: avecId, body: corps({
      nom: texte(120), type: { enum: ['espace', 'organisation', 'personne'] }, role: { enum: ['financeur', 'porteur_de_besoin', 'les_deux'] },
      montantEngage: { type: 'integer', minimum: 0, maximum: 1_000_000_000 }, devise: texte(20), contact: texte(200),
      membreId: texte(100), espaceId: UUID,
    }, ['nom']) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'campagne');
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez le nom du commanditaire.');
    if (req.body.montantEngage !== undefined && !req.body.devise?.trim()) throw new Refus(400, 'Indiquez la devise du montant engagé.');
    const resultat = await ecrire(async (c) => {
      const camp = await autoriserGestionCampagne(c, moi, req.params.id);
      if (req.body.membreId) {
        const { rowCount } = await c.query('select 1 from membres where id = $1 and desactive_le is null', [req.body.membreId]);
        if (!rowCount) throw new Refus(400, 'Ce commanditaire ne correspond à aucun compte actif.');
      }
      if (req.body.espaceId) {
        const { rowCount } = await c.query('select 1 from espaces where id = $1', [req.body.espaceId]);
        if (!rowCount) throw new Refus(400, 'Cet espace commanditaire n\'existe pas.');
      }
      const type = req.body.type ?? (req.body.espaceId ? 'espace' : req.body.membreId ? 'personne' : 'organisation');
      const role = req.body.role ?? 'financeur';
      const { rows: [co] } = await c.query(`insert into commanditaires (type, nom, contact_ref, membre_id, espace_id)
        values ($1, $2, $3, $4, $5) returning id`,
      [type, nom, req.body.contact?.trim() || null, req.body.membreId || null, req.body.espaceId || null]);
      const { rows: [cc] } = await c.query(`insert into campagne_commanditaires (campagne_id, commanditaire_id, role, montant_engage, devise, conditions_ref, ajoute_par)
        values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [camp.id, co.id, role, req.body.montantEngage ?? null, req.body.devise?.trim() || null, null, moi.id]);
      await tracer(c, { espaceId: camp.espace_id, acteurId: moi.id, action: 'campagne.commanditaire_ajoute', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, commanditaire: nom, role } });
      return { id: cc.id, commanditaireId: co.id };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string }; Body: { beneficiaireType: 'membre' | 'espace'; beneficiaireId: string; permissions?: string[]; expireLe: string; motif: string } }>('/api/campagnes/:id/acces', {
    schema: { params: avecId, body: corps({
      beneficiaireType: { enum: ['membre', 'espace'] }, beneficiaireId: texte(100),
      permissions: { type: 'array', minItems: 1, maxItems: 3, items: { enum: ['soumissions', 'resultats', 'exports'] } },
      expireLe: texte(40), motif: texte(500),
    }, ['beneficiaireType', 'beneficiaireId', 'expireLe', 'motif']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const expireLe = new Date(req.body.expireLe);
    if (Number.isNaN(expireLe.getTime()) || expireLe.getTime() <= Date.now()) throw new Refus(400, 'La fin de l\'autorisation doit être une date future.');
    const motif = req.body.motif.trim();
    if (!motif) throw new Refus(400, 'Indiquez la raison de l\'autorisation.');
    const permissions = [...new Set(req.body.permissions ?? ['resultats'])];
    const id = await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      let beneficiaireMembreId: string | null = null;
      let beneficiaireEspaceId: string | null = null;
      if (req.body.beneficiaireType === 'membre') {
        const { rowCount } = await c.query('select 1 from membres where id = $1 and desactive_le is null', [req.body.beneficiaireId]);
        if (!rowCount) throw new Refus(400, 'Ce bénéficiaire ne correspond à aucun compte actif.');
        beneficiaireMembreId = req.body.beneficiaireId;
      } else {
        if (!UUID_RE.test(req.body.beneficiaireId)) throw new Refus(400, 'Cet espace bénéficiaire est invalide.');
        const { rowCount } = await c.query('select 1 from espaces where id = $1', [req.body.beneficiaireId]);
        if (!rowCount) throw new Refus(400, 'Cet espace bénéficiaire n\'existe pas.');
        beneficiaireEspaceId = req.body.beneficiaireId;
      }
      const { rows: [a] } = await c.query(`insert into autorisations_acces
          (campagne_id, beneficiaire_type, beneficiaire_membre_id, beneficiaire_espace_id, permissions, accorde_par, expire_le, motif)
        values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [camp.id, req.body.beneficiaireType, beneficiaireMembreId, beneficiaireEspaceId, permissions, moi.id, expireLe.toISOString(), motif]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.acces_accorde', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, beneficiaire: req.body.beneficiaireType, permissions: permissions.join(','), expireLe: expireLe.toISOString() } });
      return a.id;
    });
    return rep.code(201).send({ id });
  });
  app.delete<{ Params: { id: string; accesId: string } }>('/api/campagnes/:id/acces/:accesId', {
    schema: { params: { type: 'object', required: ['id', 'accesId'], properties: { id: UUID, accesId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [a] } = await c.query(`update autorisations_acces set revoque_le = now(), revoque_par = $3
        where id = $1 and campagne_id = $2 and revoque_le is null returning id`, [req.params.accesId, camp.id, moi.id]);
      if (!a) throw new Refus(404, 'Cette autorisation n\'existe pas ou n\'est plus active.');
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.acces_revoque', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, autorisation: a.id } });
    });
    return { ok: true };
  });

  // L'accès aux résultats exige le rôle de responsable de l'espace ou une autorisation explicite,
  // vérifiée en base à chaque demande (une révocation ou une expiration agit immédiatement).
  app.get<{ Params: { id: string } }>('/api/campagnes/:id/resultats', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, undefined, 'lecture');
    const camp = await autoriserResultats(base, moi, req.params.id, 'resultats');
    const { rows } = await base.query(`select e.id, e.campagne_id as "campagneId", e.tache_id as "tacheId", e.statut,
        r.numero as "revisionNumero", r.decide_le as "decideLe", e.prix, e.devise, e.duree_ms as "dureeMs", e.sha256,
        'Contributeur ' || left(md5(e.contributeur_id), 4) as contributeur
      from elements e join revisions r on r.id = e.revision_courante_id
      where e.campagne_id = $1 and e.statut = 'accepte' and e.retire_le is null
        and not exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen'))
      order by r.decide_le, e.id`, [req.params.id]);
    return { campagne: { id: camp.id, titre: camp.titre, etat: camp.etat }, elements: rows };
  });

  // Le responsable affecte les reviewers aux voix en attente, selon la politique de la campagne.
  // Une double revue crée deux tours indépendants ; un troisième avis tranche un désaccord.
  app.post<{ Params: { id: string }; Body: { reviewerId: string; tour?: 'initial' | 'second_reviewer' | 'tie_breaker'; revisionId?: string } }>('/api/campagnes/:id/reviewers', {
    schema: {
      params: avecId,
      body: corps({
        reviewerId: texte(100),
        tour: { enum: ['initial', 'second_reviewer', 'tie_breaker'] },
        revisionId: UUID,
      }, ['reviewerId']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'affectation');
    const { rows: [camp] } = await base.query('select cree_par from campagnes where id = $1 and espace_id = $2', [req.params.id, moi.espaceId]);
    if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
    if (camp.cree_par === req.body.reviewerId || await estGestionnaireCampagne(base, req.params.id, req.body.reviewerId, moi.espaceId)
      || await estCommanditaireMembre(base, req.params.id, req.body.reviewerId)) {
      throw new Refus(403, 'Le gestionnaire de la campagne ou un commanditaire ne peut pas être reviewer de sa campagne.');
    }
    const { rows: [rev] } = await base.query(`select m.id, m.nom from membres m join appartenances a on a.membre_id = m.id
      where m.id = $1 and a.espace_id = $2 and a.role = 'reviewer' and m.desactive_le is null`, [req.body.reviewerId, moi.espaceId]);
    if (!rev) throw new Refus(400, 'Cette personne n\'est pas reviewer dans cet espace.');
    const ids = await ecrire(async (c) => {
      // Le verrou sur la campagne sérialise deux affectations simultanées.
      const { rows: [campagne] } = await c.query('select cree_par, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!campagne) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (campagne.cree_par === req.body.reviewerId || await estGestionnaireCampagne(c, req.params.id, req.body.reviewerId, moi.espaceId)
        || await estCommanditaireMembre(c, req.params.id, req.body.reviewerId)) {
        throw new Refus(403, 'Le gestionnaire de la campagne ou un commanditaire ne peut pas être reviewer de sa campagne.');
      }
      const { rows } = await c.query(`select r.id as revision_id, r.version_id,
          coalesce(v.reviewers_requis, 1) as requis,
          (select count(*)::int from affectations_reviewers a where a.revision_id = r.id and a.tour = 'initial' and a.etat <> 'recused') as initial,
          (select count(*)::int from affectations_reviewers a where a.revision_id = r.id and a.tour = 'second_reviewer' and a.etat <> 'recused') as second,
          (select count(*)::int from affectations_reviewers a where a.revision_id = r.id and a.tour = 'tie_breaker' and a.etat <> 'recused') as tie,
          (select count(*)::int from affectations_reviewers a where a.revision_id = r.id and a.etat <> 'recused') as actives,
          (select count(*)::int from decisions d where d.revision_id = r.id and d.tour in ('initial', 'second_reviewer') and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective') as votes,
          (select count(distinct d.resultat)::int from decisions d where d.revision_id = r.id and d.tour in ('initial', 'second_reviewer') and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective') as avis
        from elements e join revisions r on r.id = e.revision_courante_id
          left join campagne_versions v on v.id = r.version_id
        where e.campagne_id = $1 and e.retire_le is null and r.fichier_efface_le is null and r.statut = 'envoye'
          and e.contributeur_id <> $2 and r.soumise_par <> $2
          and ($3::uuid is null or r.id = $3)
          and not exists (select 1 from affectations_reviewers a where a.revision_id = r.id and a.reviewer_id = $2 and a.etat <> 'recused')
          and not exists (select 1 from decisions d where d.revision_id = r.id and d.auteur_id = $2 and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective')
        order by r.soumise_le for update of e, r`, [req.params.id, req.body.reviewerId, req.body.revisionId ?? null]);
      const aAffecter: Array<{ revision_id: string; version_id: string | null; tour: string }> = [];
      for (const r of rows) {
        let tour: string | null = null;
        if (req.body.tour === 'tie_breaker') {
          if (r.requis >= 2 && r.votes >= 2 && r.avis > 1 && r.tie === 0) tour = 'tie_breaker';
        } else if (req.body.tour === 'initial') {
          if (r.initial === 0 && r.votes === 0) tour = 'initial';
        } else if (req.body.tour === 'second_reviewer') {
          if (r.requis >= 2 && r.initial > 0 && r.second === 0 && r.votes < 2) tour = 'second_reviewer';
        } else if (r.requis <= 1) {
          if (r.initial === 0 && r.actives === 0 && r.votes === 0) tour = 'initial';
        } else if (r.initial === 0 && r.votes === 0) {
          tour = 'initial';
        } else if (r.initial > 0 && r.second === 0 && r.votes < 2) {
          tour = 'second_reviewer';
        }
        if (tour) aAffecter.push({ revision_id: r.revision_id, version_id: r.version_id, tour });
      }
      if (!aAffecter.length) {
        const { rowCount } = await c.query(`select 1 from elements e join revisions r on r.id = e.revision_courante_id
          where e.campagne_id = $1 and e.retire_le is null and r.fichier_efface_le is null and r.statut = 'envoye' limit 1`, [req.params.id]);
        if (req.body.tour === 'tie_breaker') throw new Refus(409, 'Aucune voix n\'attend un troisième avis.');
        throw new Refus(409, rowCount ? 'Ces voix sont déjà affectées ou ne peuvent pas l\'être.' : 'Aucune voix en attente à affecter.');
      }
      const creees = [];
      for (const { revision_id: revisionId, version_id: versionId, tour } of aAffecter) {
        const id = randomUUID();
        await c.query(`insert into affectations_reviewers (id, campagne_id, revision_id, reviewer_id, affectee_par, tour, version_id)
          values ($1, $2, $3, $4, $5, $6, $7)`, [id, req.params.id, revisionId, req.body.reviewerId, moi.id, tour, versionId]);
        await c.query(`insert into affectations_reviewers_etats (affectation_id, etat, auteur_id) values ($1, 'assigned', $2)`, [id, moi.id]);
        creees.push(id);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'affectation.creee', ressource: `campagne:${req.params.id}`,
        details: { campagne: campagne.titre, reviewer: rev.nom, nombre: creees.length,
          ...(req.body.tour === 'tie_breaker' ? { tour: 'tie_breaker' } : {}) } });
      return creees;
    });
    return rep.code(201).send({ ok: true, affectations: ids });
  });

  app.post<{ Params: { id: string }; Body: { motif: string } }>('/api/affectations/:id/recuser', {
    schema: { params: avecId, body: corps({ motif: texte(500) }) },
  }, async (req) => {
    const moi = await exiger(req, 'reviewer', 'affectation');
    const motif = req.body.motif.trim();
    if (!motif) throw new Refus(400, 'Expliquez le conflit d\'intérêts.');
    await ecrire(async (c) => {
      const { rows: [a] } = await c.query(`select a.id, a.etat, a.reviewer_id, c.titre as campagne_titre from affectations_reviewers a
        join campagnes c on c.id = a.campagne_id where a.id = $1 and c.espace_id = $2 for update of a`, [req.params.id, moi.espaceId]);
      if (!a || a.reviewer_id !== moi.id) throw new Refus(404, 'Cette affectation n\'existe pas.');
      if (a.etat === 'recused') throw new Refus(409, 'Vous êtes déjà récusé pour cette voix.');
      if (a.etat === 'completed') throw new Refus(409, 'Une décision a déjà été rendue sur cette voix.');
      await libererAffectations(c, { ids: [a.id] }, { motif, acteurId: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'affectation.recusee', ressource: `affectation:${a.id}`,
        details: { campagne: a.campagne_titre } });
    });
    await affecterNouvelles(moi.espaceId);
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/campagnes/:id/accord', { schema: { params: avecId } }, async (req, rep) => {
    const moi = await exiger(req, 'contributeur', 'accord');
    await ecrire(async (c) => {
      // Le texte enregistré vient de la version des règles applicable, pas du navigateur.
      const { rows: [camp] } = await c.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for share', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (camp.etat === 'draft') throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!M.campagneOuverte(camp.etat)) throw new Refus(409, M.messageCampagneNonOuverte(camp.etat));
      const { rows: [v] } = await c.query(`select id, accord_texte from campagne_versions
        where campagne_id = $1 and statut in ('approved', 'active') and date_effet <= now()
        order by date_effet desc, numero desc limit 1 for share`, [req.params.id]);
      if (!v) throw new Refus(409, 'Aucune version des règles n\'est approuvée pour cette campagne.');
      const version = createHash('sha256').update(v.accord_texte).digest('hex').slice(0, 12);
      const { rowCount } = await c.query(`insert into accords (campagne_id, contributeur_id, version, texte, version_id) values ($1, $2, $3, $4, $5)
        on conflict (campagne_id, contributeur_id, version_id) where retire_le is null do nothing returning id`,
      [req.params.id, moi.id, version, v.accord_texte, v.id]);
      if (rowCount) await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'accord.donne', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre } });
    });
    return rep.code(201).send({ ok: true });
  });

  // Retrait : plus d'écoute ni d'export, et les fichiers sont effacés. Ce qui a déjà été accepté reste dû.
  app.delete<{ Params: { id: string } }>('/api/campagnes/:id/accord', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'contributeur', 'accord');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select titre from campagnes where id = $1 and espace_id = $2', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rowCount } = await c.query('update accords set retire_le = now() where campagne_id = $1 and contributeur_id = $2 and retire_le is null', [req.params.id, moi.id]);
      if (!rowCount) throw new Refus(404, 'Vous n\'avez pas d\'accord actif pour cette campagne.');
      const { rows: retirees } = await c.query('update elements set retire_le = now() where campagne_id = $1 and contributeur_id = $2 and retire_le is null returning id',
        [req.params.id, moi.id]);
      const voixRetirees = retirees.length;
      if (voixRetirees) {
        const elements = retirees.map((e) => e.id);
        await libererAffectations(c, { elements }, { motif: MOTIF_RETRAIT, acteurId: moi.id });
        await fermerRecours(c, elements, { motif: MOTIF_RETRAIT, acteurId: moi.id });
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'accord.retire', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp?.titre ?? '', voixRetirees } });
    });
    await effacerVoixRetirees({ base, voix, copies }).catch((e) => req.log.error(e)); // sera repris au prochain passage
    return { ok: true };
  });

  // L'export est préparé dans le navigateur du responsable ; le serveur en garde la trace.
  app.post<{ Params: { id: string } }>('/api/campagnes/:id/export', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, undefined, 'lecture');
    const enregistrements = await ecrire(async (c) => {
      const camp = await autoriserResultats(c, moi, req.params.id, 'exports');
      const { rows: [{ nombre }] } = await c.query(`select count(*)::int as nombre from elements e
        where e.campagne_id = $1 and e.statut = 'accepte' and e.retire_le is null
          and not exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen'))`, [req.params.id]);
      if (!nombre) throw new Refus(409, 'Aucun enregistrement accepté à exporter.');
      await tracer(c, { espaceId: camp.espace_id, acteurId: moi.id, action: 'export.effectue', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, enregistrements: nombre } });
      return nombre;
    });
    return { ok: true, enregistrements };
  });

  // ---------- Enregistrements ----------
  // Un envoi déjà reçu répond comme au premier envoi : succès pour son auteur, refus pour les autres,
  // sans jamais révéler le contenu de la voix. Sert aussi quand la base refuse une demande simultanée.
  async function dejaRecuElement(id: string, moi: Membre): Promise<{ ok: true } | null> {
    const { rows: [e] } = await base.query(`select e.contributeur_id, c.espace_id from elements e join campagnes c on c.id = e.campagne_id
      where e.id = $1`, [id]);
    if (!e) return null;
    if (e.espace_id !== moi.espaceId) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
    if (e.contributeur_id === moi.id) return { ok: true };
    throw new Refus(409, 'Cet enregistrement existe déjà.');
  }
  async function dejaRecuRevision(elementId: string, revisionId: string, moi: Membre): Promise<{ ok: true } | null> {
    const { rows: [r] } = await base.query(`select r.element_id, r.est_courante, e.contributeur_id, c.espace_id
      from revisions r join elements e on e.id = r.element_id join campagnes c on c.id = e.campagne_id where r.id = $1`, [revisionId]);
    if (!r) return null;
    if (r.espace_id !== moi.espaceId) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
    if (r.element_id !== elementId || r.contributeur_id !== moi.id) throw new Refus(409, 'Cette révision existe déjà.');
    if (r.est_courante) return { ok: true }; // seul l'envoi a été répété après une coupure
    throw new Refus(409, 'Cette révision a déjà été remplacée.');
  }
  app.addContentTypeParser(/^audio\//, { parseAs: 'buffer', bodyLimit: TAILLE_MAX }, (_req, octets, fini) => fini(null, octets));
  app.put<{ Params: { id: string }; Querystring: { campagne: string; tache: string; dureeMs: number; cretes: string }; Body: Buffer }>('/api/elements/:id', {
    bodyLimit: TAILLE_MAX,
    schema: { params: avecId, querystring: { type: 'object', required: ['campagne', 'tache', 'dureeMs', 'cretes'],
      properties: { campagne: UUID, tache: texte(10), ...audioQuery.properties } } },
  }, async (req, rep) => {
    const moi = await exiger(req, 'contributeur', 'envoi');
    const { campagne, tache, dureeMs, cretes } = req.query;
    const format = Buffer.isBuffer(req.body) && formatAudio(req.body);
    if (!format) throw new Refus(415, 'Ce format audio n\'est pas accepté.');
    const deja = await dejaRecuElement(req.params.id, moi); // le premier envoi était passé, seule la réponse s'est perdue
    if (deja) return deja;
    await verifierEspaceDisque();
    const fichier = `${randomUUID()}.${format.ext}`;
    const revisionId = randomUUID();
    const sha256 = createHash('sha256').update(req.body).digest('hex');
    const cretesJson = JSON.stringify(cretes ? cretes.split(',').map(Number) : []);
    await voix.ecrire(fichier, req.body);
    try {
      await ecrire(async (c) => {
        const { rows: [camp] } = await c.query('select etat from campagnes where id = $1 and espace_id = $2 for share', [campagne, moi.espaceId]);
        if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
        if (camp.etat === 'draft') throw new Refus(404, 'Cette campagne n\'existe pas.');
        if (!M.campagneOuverte(camp.etat)) throw new Refus(409, M.messageCampagneNonOuverte(camp.etat));
        // Seule une version approuvée et arrivée à sa date d'effet s'applique aux nouveaux envois.
        const { rows: [v] } = await c.query(`select id, numero, prix, devise, taches, accord_texte from campagne_versions
          where campagne_id = $1 and statut in ('approved', 'active') and date_effet <= now()
          order by date_effet desc, numero desc limit 1 for share`, [campagne]);
        if (!v) throw new Refus(409, 'Aucune version des règles n\'est approuvée pour cette campagne.');
        if (!v.taches.some((t: { id: string }) => t.id === tache)) throw new Refus(400, 'Cette phrase ne fait pas partie de la campagne.');
        // Le verrou empêche un retrait de l'accord pendant l'envoi. Un accord garde sa valeur tant que le texte ne change pas.
        const { rows: [accord] } = await c.query('select id from accords where campagne_id = $1 and contributeur_id = $2 and texte = $3 and retire_le is null for update',
          [campagne, moi.id, v.accord_texte]);
        if (!accord) {
          const ancien = await c.query('select 1 from accords where campagne_id = $1 and contributeur_id = $2 and retire_le is null', [campagne, moi.id]);
          if (ancien.rowCount) throw new Refus(409, 'Le texte de l\'accord a changé. Lisez-le et donnez votre accord de nouveau.');
          throw new Refus(403, 'Votre accord est obligatoire avant tout envoi.');
        }
        const { rowCount: recoursEnCours } = await c.query(`select 1 from recours rc join elements e on e.id = rc.element_id
          where e.campagne_id = $1 and e.tache_id = $2 and e.contributeur_id = $3 and e.retire_le is null and rc.statut in ('soumis', 'en_examen') limit 1`,
          [campagne, tache, moi.id]);
        if (recoursEnCours) throw new Refus(409, 'Un recours est en cours sur cette voix. Attendez sa décision avant de la réenregistrer.');
        const contributionId = randomUUID();
        await c.query('insert into contributions (id, campagne_id, tache_id, contributeur_id, accord_id, version_id) values ($1, $2, $3, $4, $5, $6)',
          [contributionId, campagne, tache, moi.id, accord.id, v.id]);
        // La clé étrangère vers la révision est différée : l'élément et sa première révision naissent ensemble.
        await c.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, contribution_id, revision_courante_id,
            version_id, type, statut, mime, duree_ms, octets, sha256, cretes, fichier)
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'audio', 'envoye', $11, $12, $13, $14, $15, $16)`,
        [req.params.id, campagne, tache, moi.id, accord.id, v.prix, v.devise, contributionId, revisionId, v.id,
          format.mime, dureeMs, req.body.length, sha256, cretesJson, fichier]);
        await c.query(`insert into revisions (id, element_id, numero, soumise_par, mime, duree_ms, octets, sha256, cretes, fichier, version_id)
          values ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [revisionId, req.params.id, moi.id, format.mime, dureeMs, req.body.length, sha256, cretesJson, fichier, v.id]);
      });
    } catch (e: any) {
      try {
        // Deux demandes identiques simultanées : la base refuse l'identifiant du second, on répond comme au premier.
        if (e.code === '23505' && e.constraint === 'elements_pkey') {
          const deja = await dejaRecuElement(req.params.id, moi);
          if (deja) return rep.code(200).send(deja);
        }
        throw e;
      } finally { await voix.supprimer(fichier); } // le fichier de la demande en double, et lui seul
    }
    await affecterNouvelles(moi.espaceId);
    await planifierControle(revisionId, moi.id);
    return rep.code(201).send({ ok: true });
  });

  // Une correction ou une nouvelle prise après rejet crée une révision du même élément.
  app.put<{ Params: { id: string; revisionId: string }; Querystring: { dureeMs: number; cretes: string }; Body: Buffer }>('/api/elements/:id/revisions/:revisionId', {
    bodyLimit: TAILLE_MAX,
    schema: { params: avecElementRevision, querystring: audioQuery },
  }, async (req, rep) => {
    const moi = await exiger(req, 'contributeur', 'envoi');
    const { id: elementId, revisionId } = req.params;
    const { dureeMs, cretes } = req.query;
    const format = Buffer.isBuffer(req.body) && formatAudio(req.body);
    if (!format) throw new Refus(415, 'Ce format audio n\'est pas accepté.');
    const deja = await dejaRecuRevision(elementId, revisionId, moi); // le premier envoi était passé, seule la réponse s'est perdue
    if (deja) return deja;
    const fiche = await base.query(`select e.contributeur_id, e.retire_le, r.statut, c.etat as campagne_etat
      from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
      where e.id = $1 and c.espace_id = $2`, [elementId, moi.espaceId]);
    if (!fiche.rowCount || fiche.rows[0].contributeur_id !== moi.id) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
    if (fiche.rows[0].campagne_etat === 'draft') throw new Refus(404, 'Cet enregistrement n\'existe pas.');
    if (!M.campagneOuverte(fiche.rows[0].campagne_etat)) throw new Refus(409, M.messageCampagneNonOuverte(fiche.rows[0].campagne_etat));
    if (fiche.rows[0].retire_le) throw new Refus(409, 'Cette voix a été retirée.');
    if (!['rejete', 'a_corriger'].includes(fiche.rows[0].statut)) {
      // La correction a pu passer entre les deux lectures : le doublon reprend la main.
      const tard = await dejaRecuRevision(elementId, revisionId, moi);
      if (tard) return tard;
      throw new Refus(409, 'Cette voix n\'est pas à corriger.');
    }
    await verifierEspaceDisque();
    const fichier = `${randomUUID()}.${format.ext}`;
    const sha256 = createHash('sha256').update(req.body).digest('hex');
    const cretesJson = JSON.stringify(cretes ? cretes.split(',').map(Number) : []);
    await voix.ecrire(fichier, req.body);
    let cree = false;
    try {
      cree = await ecrire(async (c) => {
        // Le verrou partagé empêche une pause ou une fin de campagne pendant l'écriture de la révision.
        const { rows: [camp] } = await c.query(`select c.etat from campagnes c join elements e on e.campagne_id = c.id
          where e.id = $1 and c.espace_id = $2 for share of c`, [elementId, moi.espaceId]);
        if (!camp) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        if (camp.etat === 'draft') throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        if (!M.campagneOuverte(camp.etat)) throw new Refus(409, M.messageCampagneNonOuverte(camp.etat));
        // Le verrou sur l'élément sérialise les corrections simultanées de la même voix.
        const { rows: [element] } = await c.query(`select e.id, e.accord_id, e.contributeur_id, e.retire_le, e.version_id, e.revision_courante_id
          from elements e where e.id = $1 for update`, [elementId]);
        if (!element || element.contributeur_id !== moi.id) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        const { rowCount: recoursEnCours } = await c.query(`select 1 from recours where element_id = $1 and statut in ('soumis', 'en_examen') limit 1`, [elementId]);
        if (recoursEnCours) throw new Refus(409, 'Un recours est en cours sur cette voix. Attendez sa décision avant de la réenregistrer.');
        // La révision courante est relue après le verrou : une correction concurrente a pu la remplacer.
        const { rows: [e] } = await c.query(`select r.id as revision_id, r.numero, r.statut, r.motif
          from revisions r where r.id = $1 for update`, [element.revision_courante_id]);
        if (!e) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        // Le doublon se reconnaît avant l'état de la voix : une correction déjà reçue reste un succès.
        const deja = await c.query('select element_id, est_courante from revisions where id = $1', [revisionId]);
        if (deja.rowCount) {
          if (deja.rows[0].element_id !== elementId) throw new Refus(409, 'Cette révision existe déjà.');
          if (deja.rows[0].est_courante) return false;
          throw new Refus(409, 'Cette révision a déjà été remplacée.');
        }
        if (element.retire_le) throw new Refus(409, 'Cette voix a été retirée.');
        if (!['rejete', 'a_corriger'].includes(e.statut)) throw new Refus(409, 'Cette voix n\'est pas à corriger.');
        // Le verrou empêche un retrait de l'accord pendant la correction.
        const { rows: [accord] } = await c.query('select id from accords where id = $1 and retire_le is null for update', [element.accord_id]);
        if (!accord) throw new Refus(403, 'Votre accord est obligatoire avant tout envoi.');
        const audio = { source: 'microphone', mime: format.mime, dureeMs, octets: req.body.length, sha256, cretes: cretes ? cretes.split(',').map(Number) : [] };
        const suivante = M.nouvelleRevision({ id: element.id, statut: e.statut, revisionNumero: e.numero }, audio, { revisionId, maintenant: new Date().toISOString() });
        await c.query('update revisions set est_courante = false where id = $1', [e.revision_id]);
        await c.query(`insert into revisions (id, element_id, numero, soumise_par, motif_changement, mime, duree_ms, octets, sha256, cretes, fichier, version_id)
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [revisionId, element.id, suivante.revisionNumero, moi.id, e.motif, format.mime, Math.round(dureeMs), req.body.length, sha256, cretesJson, fichier, element.version_id]);
        await c.query(`update elements set revision_courante_id = $2, statut = 'envoye', motif = null, decide_le = null,
            mime = $3, duree_ms = $4, octets = $5, sha256 = $6, cretes = $7, fichier = $8, fichier_efface_le = null, copie_le = null
          where id = $1`,
        [element.id, revisionId, format.mime, Math.round(dureeMs), req.body.length, sha256, cretesJson, fichier]);
        return true;
      });
    } catch (e: any) {
      try {
        // Deux corrections identiques simultanées : la base refuse la seconde, on répond comme à la première.
        if (e.code === '23505' && ['revisions_pkey', 'revisions_une_courante', 'revisions_numero'].includes(e.constraint)) {
          const deja = await dejaRecuRevision(elementId, revisionId, moi);
          if (deja) return deja;
        }
        throw e;
      } finally { await voix.supprimer(fichier); } // le fichier de la demande en double, et lui seul
    }
    if (!cree) { await voix.supprimer(fichier); return { ok: true }; }
    await affecterNouvelles(moi.espaceId);
    await planifierControle(revisionId, moi.id);
    return rep.code(201).send({ ok: true });
  });

  app.get<{ Params: { id: string } }>('/api/elements/:id/audio', { schema: { params: avecId } }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'audio');
    const { rows: [e] } = await base.query(`select r.id as revision_id, r.fichier, r.mime, e.contributeur_id
      from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
      where e.id = $1 and c.espace_id = $2 and e.retire_le is null and r.fichier_efface_le is null`, [req.params.id, moi.espaceId]);
    if (!e || (moi.role === 'contributeur' && e.contributeur_id !== moi.id)) throw new Refus(404, 'Cet enregistrement n\'est pas disponible.');
    if (moi.role === 'reviewer') {
      // Un reviewer n'écoute que la révision précise qui lui est affectée et non récusée.
      await transaction(base, async (c) => {
        const { rows: [a] } = await c.query(`select id, etat from affectations_reviewers
          where revision_id = $1 and reviewer_id = $2 and etat <> 'recused'
          order by affectee_le desc, id desc limit 1 for update`, [e.revision_id, moi.id]);
        if (!a) throw new Refus(404, 'Cet enregistrement n\'est pas disponible.');
        if (a.etat === 'assigned') {
          await c.query("update affectations_reviewers set etat = 'in_progress', mise_a_jour_le = now() where id = $1", [a.id]);
          await c.query(`insert into affectations_reviewers_etats (affectation_id, precedent, etat, auteur_id)
            values ($1, 'assigned', 'in_progress', $2)`, [a.id, moi.id]);
        }
      });
    }
    return rep.type(e.mime).send(await voix.lire(e.fichier));
  });

  // Relancer les contrôles ajoute un résultat : l'ancien reste dans l'historique.
  app.post<{ Params: { id: string }; Body: { revision?: string } }>('/api/elements/:id/controles', {
    schema: { params: avecId, body: corps({ revision: UUID }, []) },
  }, async (req) => {
    const moi = await exiger(req, EQUIPE, 'controle');
    if (!controles) throw new Refus(503, 'Les contrôles du son ne sont pas disponibles.');
    const { rows: [e] } = await base.query(`select e.id, r.id as "revisionId", r.fichier, r.fichier_efface_le, e.retire_le
      from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
      where e.id = $1 and c.espace_id = $2`, [req.params.id, moi.espaceId]);
    if (!e) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
    if (req.body?.revision && req.body.revision !== e.revisionId) throw new Refus(409, 'Cette voix a changé de révision. Rechargez la page.');
    if (e.retire_le) throw new Refus(409, 'Cette voix a été retirée.');
    if (e.fichier_efface_le) throw new Refus(409, 'La voix n\'est plus disponible sur le serveur.');
    if (moi.role === 'reviewer') {
      const { rowCount } = await base.query(`select 1 from affectations_reviewers
        where revision_id = $1 and reviewer_id = $2 and etat <> 'recused' limit 1`, [e.revisionId, moi.id]);
      if (!rowCount) throw new Refus(403, 'Cette révision ne vous est pas affectée.');
    }
    if (!await voix.existe(e.fichier)) throw new Refus(409, 'La voix n\'est plus disponible sur le serveur.');
    const tache = await controles.planifier(e.revisionId, moi.id);
    if (!tache) throw new Refus(503, 'Les contrôles du son ne sont pas disponibles.');
    return { ok: true };
  });

  /** Relit la révision courante en la verrouillant : deux reviewers ne peuvent pas décider en même temps. */
  async function verrouiller(c: Client, id: string, moi: Membre, action: 'decider' | 'annuler') {
    const { rows: [e] } = await c.query(`select e.id, e.contributeur_id, e.prix, e.devise, r.id as revision_id, r.version_id,
        r.statut, r.motif, r.fichier_efface_le, c.id as campagne_id, c.espace_id, c.cree_par, c.titre as campagne,
        coalesce(v.reviewers_requis, 1) as reviewers_requis, coalesce(v.delai_recours_jours, 14) as delai_recours_jours
      from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
        left join campagne_versions v on v.id = r.version_id
      where e.id = $1 and c.espace_id = $2 and e.retire_le is null for update of e, r`, [id, moi.espaceId]);
    if (!e) throw new Refus(404, 'Cet enregistrement n\'est plus disponible.');
    if (e.contributeur_id === moi.id) throw new Refus(403, 'Vous ne pouvez pas vérifier votre propre voix.');
    if (action === 'decider') {
      if (moi.role === 'responsable' || e.cree_par === moi.id
        || await estGestionnaireCampagne(c, e.campagne_id, moi.id, e.espace_id)) {
        throw new Refus(403, 'Le gestionnaire de la campagne ne peut pas y décider.');
      }
      if (await estCommanditaireMembre(c, e.campagne_id, moi.id)) throw new Refus(403, 'Un commanditaire ne peut pas y décider.');
      if (moi.role !== 'reviewer') throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    }
    const { rows: [aff] } = action === 'annuler' && moi.role === 'responsable'
      ? await c.query(`select id, etat, tour from affectations_reviewers
          where revision_id = $1 and etat <> 'recused'
          order by (etat in ('assigned', 'in_progress')) desc, affectee_le desc, id desc limit 1 for update`, [e.revision_id])
      : await c.query(`select id, etat, tour from affectations_reviewers
          where revision_id = $1 and reviewer_id = $2 and etat <> 'recused'
          order by (etat in ('assigned', 'in_progress')) desc, affectee_le desc, id desc limit 1 for update`, [e.revision_id, moi.id]);
    if ((action === 'decider' || moi.role !== 'responsable') && !aff) {
      const { rowCount: recuse } = await c.query(`select 1 from affectations_reviewers
        where revision_id = $1 and reviewer_id = $2 and etat = 'recused' limit 1`, [e.revision_id, moi.id]);
      throw new Refus(403, recuse ? 'Vous vous êtes récusé pour cette voix.' : 'Cette révision ne vous est pas affectée.');
    }
    return { ...e, affectation: aff || null };
  }
  app.post<{ Params: { id: string }; Body: { accepte?: boolean; resultat?: string; motif?: string; revision?: string } }>('/api/elements/:id/decision', {
    schema: { params: avecId, body: corps({ accepte: { type: 'boolean' }, resultat: { enum: M.RESULTATS }, motif: texte(200, 0), revision: UUID }, []) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'decision');
    if (moi.role === 'contributeur') throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    let enAttente = false;
    await ecrire(async (c) => {
      const e = await verrouiller(c, req.params.id, moi, 'decider');
      if (req.body.revision && req.body.revision !== e.revision_id) throw new Refus(409, 'Cette voix a changé de révision. Rechargez la page.');
      if (e.affectation.etat === 'completed' && e.statut === 'envoye') {
        throw new Refus(409, 'Vous avez déjà rendu votre décision sur cette voix.');
      }
      const { statut, decision } = M.decider(e, {
        accepte: req.body.accepte, resultat: req.body.resultat, motif: (req.body.motif || '').trim(),
      }, new Date().toISOString());
      await c.query(`insert into decisions (element_id, revision_id, auteur_id, resultat, motif, tour, affectation_id)
        values ($1, $2, $3, $4, $5, $6, $7)`,
      [e.id, e.revision_id, moi.id, statut, decision.motif || null, e.affectation.tour, e.affectation.id]);
      // En double revue, la décision finale attend le second avis (ou le troisième en cas de désaccord).
      let resultatFinal: string | null = null;
      if (e.reviewers_requis <= 1 || e.affectation.tour === 'tie_breaker') {
        resultatFinal = statut;
      } else if (['initial', 'second_reviewer'].includes(e.affectation.tour)) {
        const { rows: votes } = await c.query(`select resultat from decisions
          where revision_id = $1 and tour in ('initial', 'second_reviewer') and resultat <> 'annule' and statut = 'effective' order by id`, [e.revision_id]);
        if (votes.length >= e.reviewers_requis && new Set(votes.map((v: any) => v.resultat)).size === 1) {
          resultatFinal = votes[0].resultat;
        }
      }
      if (resultatFinal) {
        await appliquerResultat(c, {
          elementId: e.id, revisionId: e.revision_id, resultat: resultatFinal,
          motif: resultatFinal === 'accepte' ? null : (decision.motif || null), le: decision.le, acteurId: moi.id,
        });
      } else {
        enAttente = true;
      }
      if (e.affectation.etat !== 'completed') {
        await c.query("update affectations_reviewers set etat = 'completed', terminee_le = now(), mise_a_jour_le = now() where id = $1",
          [e.affectation.id]);
        await c.query(`insert into affectations_reviewers_etats (affectation_id, precedent, etat, motif, auteur_id)
          values ($1, $2, 'completed', $3, $4)`, [e.affectation.id, e.affectation.etat, statut, moi.id]);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'decision.prise', ressource: `element:${e.id}`,
        details: { campagne: e.campagne, resultat: statut } });
    });
    return { ok: true, enAttente };
  });
  app.delete<{ Params: { id: string } }>('/api/elements/:id/decision', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, EQUIPE, 'decision');
    await ecrire(async (c) => {
      const e = await verrouiller(c, req.params.id, moi, 'annuler');
      if (e.statut === 'envoye') throw new Refus(409, 'Il n\'y a pas de décision à annuler.');
      if (e.fichier_efface_le) throw new Refus(409, 'La voix est déjà effacée. Cette décision ne peut plus être annulée.');
      const { rowCount: recoursEnCours } = await c.query(`select 1 from recours
        where element_id = $1 and statut in ('soumis', 'en_examen') limit 1`, [e.id]);
      if (recoursEnCours) throw new Refus(409, 'Un recours est en cours sur cette décision.');
      const { rows: [derniere] } = await c.query("select id, auteur_id, tour from decisions where revision_id = $1 and resultat <> 'annule' and statut = 'effective' order by id desc limit 1", [e.revision_id]);
      if (!derniere || (derniere.auteur_id !== moi.id && moi.role !== 'responsable')) throw new Refus(403, 'Seul l\'auteur de la décision ou un responsable peut l\'annuler.');
      if (derniere.tour === 'appel') throw new Refus(409, 'appel');
      if (derniere.auteur_id === null) throw new Refus(409, 'moteur');
      const { rowCount: sommeEngagee } = await c.query(`select 1 from sommes_dues
        where element_id = $1 and statut not in ('du', 'annule') for update`, [e.id]);
      if (sommeEngagee) throw new Refus(409, 'Cette somme due est déjà engagée dans un lot ou réglée.');
      await c.query("update revisions set statut = 'envoye', motif = null, decide_le = null where id = $1", [e.revision_id]);
      await c.query("update elements set statut = 'envoye', motif = null, decide_le = null where id = $1", [e.id]);
      const { rows: [annulee] } = await c.query("insert into decisions (element_id, revision_id, auteur_id, resultat) values ($1, $2, $3, 'annule') returning id", [e.id, e.revision_id, moi.id]);
      await c.query("update decisions set statut = 'remplacee', remplacee_par_id = $2 where id = $1", [derniere.id, annulee.id]);
      await actualiserSommes(c, { elements: [e.id] }, { motif: 'Décision annulée', acteurId: moi.id });
      if (e.affectation?.etat === 'completed') {
        await c.query("update affectations_reviewers set etat = 'in_progress', terminee_le = null, mise_a_jour_le = now() where id = $1",
          [e.affectation.id]);
        await c.query(`insert into affectations_reviewers_etats (affectation_id, precedent, etat, motif, auteur_id)
          values ($1, 'completed', 'in_progress', 'Décision annulée', $2)`, [e.affectation.id, moi.id]);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'decision.annulee', ressource: `element:${e.id}`,
        details: { campagne: e.campagne } });
    });
    return { ok: true };
  });

  // ---------- Recours (#10, #34) ----------
  // Le contributeur conteste une décision finale dans le délai, avec un motif. Un seul recours
  // par décision ; le dépôt suspend l'export et la somme due jusqu'à la décision d'appel.
  app.post<{ Params: { id: string }; Body: { motif: string; typeMotif?: string; decouvertLe?: string } }>('/api/elements/:id/recours', {
    schema: {
      params: avecId,
      body: corps({ motif: texte(2000), typeMotif: { enum: M.TYPES_MOTIF_RECOURS }, decouvertLe: texte(40) }, ['motif']),
    },
  }, async (req, rep) => {
    const moi = await exiger(req, 'contributeur', 'recours');
    const motif = req.body.motif.trim();
    if (!motif) throw new Refus(400, 'Expliquez le motif du recours.');
    const typeMotif = req.body.typeMotif ?? 'autre';
    const decouvertBrut = req.body.decouvertLe?.trim() || null;
    let decouverte: string | null = null;
    if (decouvertBrut) {
      const d = new Date(decouvertBrut);
      if (Number.isNaN(d.getTime())) throw new Refus(400, 'La date de découverte est invalide.');
      if (d.getTime() > Date.now()) throw new Refus(400, 'La date de découverte ne peut pas être dans le futur.');
      decouverte = d.toISOString();
    } else if (M.MOTIFS_RECOURS_EXCEPTION.includes(typeMotif)) {
      decouverte = new Date().toISOString();
    }
    const id = await ecrire(async (c) => {
      const { rows: [e] } = await c.query(`select e.id, e.contributeur_id, e.statut, e.prix, e.devise, e.version_id, e.retire_le,
          r.id as revision_id, r.statut as revision_statut, r.soumise_par, r.fichier_efface_le, c.id as campagne_id, c.espace_id, c.titre as campagne,
          coalesce(v.delai_recours_jours, 14) as delai_recours_jours
        from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
          left join campagne_versions v on v.id = r.version_id
        where e.id = $1 and c.espace_id = $2 for update of e, r`, [req.params.id, moi.espaceId]);
      if (!e || e.contributeur_id !== moi.id) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
      if (e.revision_statut === 'envoye' || !['accepte', 'rejete', 'a_corriger'].includes(e.statut)) {
        throw new Refus(409, 'Aucune décision finale à contester.');
      }
      if (e.retire_le) throw new Refus(409, 'Cette voix a été retirée.');
      if (e.fichier_efface_le) throw new Refus(409, 'Le son n\\'est plus disponible.');
      const { rowCount: autreVoix } = await c.query(`select 1 from elements
        where campagne_id = $1 and tache_id = (select tache_id from elements where id = $2) and contributeur_id = $3 and retire_le is null and id <> $2 limit 1`,
        [e.campagne_id, e.id, moi.id]);
      if (autreVoix) throw new Refus(409, 'Une autre voix est déjà en cours pour cette phrase.');
      // Sérialise le dépôt avec un envoi ou un retrait simultanés.
      await c.query('select id from accords where campagne_id = $1 and contributeur_id = $2 and retire_le is null for update',
        [e.campagne_id, moi.id]);
      const { rows: [decision] } = await c.query(`select id, resultat, le, tour from decisions
        where revision_id = $1 and resultat <> 'annule' and statut = 'effective' order by id desc limit 1`, [e.revision_id]);
      if (!decision) throw new Refus(409, 'Aucune décision finale à contester.');
      if (decision.tour === 'appel') throw new Refus(409, 'Une décision d\'appel ne peut pas être contestée.');
      const { rowCount: deja } = await c.query('select 1 from recours where decision_id = $1', [decision.id]);
      if (deja) throw new Refus(409, 'Un recours a déjà été déposé contre cette décision.');
      const maintenant = Date.now();
      const delaiLe = M.calculerDelaiRecours({
        decisionLe: decision.le, jours: e.delai_recours_jours, typeMotif, decouvertLe: decouverte ?? undefined, maintenant,
      });
      if (new Date(delaiLe).getTime() < maintenant) throw new Refus(409, 'Le délai de recours est dépassé.');
      const { rows: [r] } = await c.query(`insert into recours
          (decision_id, element_id, revision_id, appelant_id, type_motif, motif, decouvert_le, delai_le)
        values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [decision.id, e.id, e.revision_id, moi.id, typeMotif, motif, decouverte, delaiLe]);
      await c.query(`insert into recours_etats (recours_id, statut, motif, auteur_id) values ($1, 'soumis', $2, $3)`,
        [r.id, motif, moi.id]);
      await actualiserSommes(c, { elements: [e.id] }, { motif: 'Recours déposé', acteurId: moi.id, recoursId: r.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'recours.depose', ressource: `recours:${r.id}`,
        details: { campagne: e.campagne, motifType: typeMotif } });
      return r.id;
    });
    return rep.code(201).send({ id });
  });

  // Le responsable confie le recours à un reviewer qui n'a pas pris la première décision.
  app.post<{ Params: { id: string }; Body: { reviewerId: string } }>('/api/recours/:id/affecter', {
    schema: { params: avecId, body: corps({ reviewerId: texte(100) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'recours');
    const { rows: [rev] } = await base.query(`select m.id, m.nom from membres m join appartenances a on a.membre_id = m.id
      where m.id = $1 and a.espace_id = $2 and a.role = 'reviewer' and m.desactive_le is null`, [req.body.reviewerId, moi.espaceId]);
    if (!rev) throw new Refus(400, 'Cette personne n\'est pas reviewer dans cet espace.');
    const id = await ecrire(async (c) => {
      const { rows: [r] } = await c.query(`select rc.id, rc.statut, rc.revision_id, rc.element_id, rc.appelant_id, rc.affectation_id,
          c.id as campagne_id, c.espace_id, c.cree_par, c.titre as campagne, e.contributeur_id, e.version_id, r.version_id as revision_version_id
        from recours rc join elements e on e.id = rc.element_id join revisions r on r.id = rc.revision_id
          join campagnes c on c.id = e.campagne_id
        where rc.id = $1 and c.espace_id = $2 for update of rc`, [req.params.id, moi.espaceId]);
      if (!r) throw new Refus(404, 'Ce recours n\'existe pas.');
      if (r.statut === 'decide') throw new Refus(409, 'Ce recours est déjà décidé.');
      if (r.statut === 'irrecevable') throw new Refus(409, 'Ce recours est fermé : il n\'a plus d\'objet.');
      if (r.appelant_id === rev.id || r.contributeur_id === rev.id) {
        throw new Refus(403, 'Le contributeur ne peut pas examiner son propre recours.');
      }
      if (r.affectation_id) {
        const { rows: [ancienne] } = await c.query('select id, etat from affectations_reviewers where id = $1', [r.affectation_id]);
        if (ancienne && ancienne.etat !== 'recused') throw new Refus(409, 'Ce recours a déjà un reviewer.');
      }
      const { rowCount: dejaRecuse } = await c.query(`select 1 from affectations_reviewers
        where revision_id = $1 and reviewer_id = $2 and etat = 'recused' limit 1`, [r.revision_id, rev.id]);
      if (dejaRecuse) throw new Refus(403, 'Cette personne s\'est déjà récusée sur cette voix et ne peut pas examiner le recours.');
      const { rowCount: implique } = await c.query(`select 1 from decisions
        where revision_id = $1 and auteur_id = $2 and resultat <> 'annule' and statut = 'effective' limit 1`, [r.revision_id, rev.id]);
      if (implique) throw new Refus(403, 'Cette personne a déjà décidé sur cette révision et ne peut pas examiner le recours.');
      if (r.cree_par === rev.id || await estGestionnaireCampagne(c, r.campagne_id, rev.id, r.espace_id)
        || await estCommanditaireMembre(c, r.campagne_id, rev.id)) {
        throw new Refus(403, 'Le gestionnaire de la campagne ou un commanditaire ne peut pas examiner un recours de sa campagne.');
      }
      const affId = randomUUID();
      await c.query(`insert into affectations_reviewers (id, campagne_id, revision_id, reviewer_id, affectee_par, tour, version_id)
        values ($1, $2, $3, $4, $5, 'appel', $6)`,
      [affId, r.campagne_id, r.revision_id, rev.id, moi.id, r.revision_version_id ?? r.version_id]);
      await c.query(`insert into affectations_reviewers_etats (affectation_id, etat, auteur_id) values ($1, 'assigned', $2)`,
        [affId, moi.id]);
      await c.query(`update recours set statut = 'en_examen', affectation_id = $2 where id = $1`, [r.id, affId]);
      if (r.statut === 'soumis') {
        await c.query(`insert into recours_etats (recours_id, precedent, statut, auteur_id)
          values ($1, 'soumis', 'en_examen', $2)`, [r.id, moi.id]);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'recours.affecte', ressource: `recours:${r.id}`,
        details: { campagne: r.campagne, reviewer: rev.nom } });
      return affId;
    });
    return rep.code(201).send({ id });
  });

  // Le reviewer indépendant tranche le recours : confirmer, infirmer ou renvoyer la décision.
  app.post<{ Params: { id: string }; Body: { decision?: string; resultat?: string; motif: string } }>('/api/recours/:id/decision', {
    schema: {
      params: avecId,
      body: corps({ decision: { enum: M.RESULTATS_RECOURS }, resultat: { enum: M.RESULTATS }, motif: texte(2000) }, ['motif']),
    },
  }, async (req) => {
    const moi = await exiger(req, 'reviewer', 'recours');
    const motif = req.body.motif.trim();
    if (!motif) throw new Refus(400, 'Motivez la décision du recours.');
    await ecrire(async (c) => {
      const { rows: [r] } = await c.query(`select rc.id, rc.statut, rc.element_id, rc.revision_id, rc.decision_id, rc.affectation_id,
          rc.appelant_id, e.contributeur_id, e.prix, e.devise, e.version_id, e.campagne_id, c.espace_id, c.titre as campagne,
          coalesce(v.delai_recours_jours, 14) as delai_recours_jours
        from recours rc join elements e on e.id = rc.element_id join revisions r on r.id = rc.revision_id
          join campagnes c on c.id = e.campagne_id left join campagne_versions v on v.id = r.version_id
        where rc.id = $1 and c.espace_id = $2 for update of rc, e, r`, [req.params.id, moi.espaceId]);
      if (!r) throw new Refus(404, 'Ce recours n\'existe pas.');
      if (r.statut === 'decide') throw new Refus(409, 'Ce recours est déjà décidé.');
      if (r.statut === 'irrecevable') throw new Refus(409, 'Ce recours est fermé : il n\'a plus d\'objet.');
      if (!r.affectation_id) throw new Refus(409, 'Ce recours n\'est pas encore affecté à un reviewer.');
      const { rows: [aff] } = await c.query('select id, etat, reviewer_id, tour from affectations_reviewers where id = $1 for update', [r.affectation_id]);
      if (!aff || aff.reviewer_id !== moi.id) throw new Refus(403, 'Ce recours ne vous est pas affecté.');
      if (aff.etat === 'recused') throw new Refus(403, 'Vous vous êtes récusé pour ce recours.');
      const { rowCount: dejaRecuse } = await c.query(`select 1 from affectations_reviewers
        where revision_id = $1 and reviewer_id = $2 and etat = 'recused' limit 1`, [r.revision_id, moi.id]);
      if (dejaRecuse) throw new Refus(403, 'Vous vous êtes récusé pour ce recours.');
      if (aff.etat === 'completed') throw new Refus(409, 'Vous avez déjà décidé de ce recours.');
      const { rowCount: implique } = await c.query(`select 1 from decisions
        where revision_id = $1 and auteur_id = $2 and resultat <> 'annule' and statut = 'effective' limit 1`, [r.revision_id, moi.id]);
      if (implique) throw new Refus(403, 'Vous avez déjà décidé sur cette révision et ne pouvez pas examiner le recours.');
      const { rows: [initiale] } = await c.query('select id, resultat, le, tour from decisions where id = $1', [r.decision_id]);
      if (!initiale) throw new Refus(409, 'La décision contestée n\'existe plus.');
      let decision = req.body.decision;
      let resultat = req.body.resultat;
      if (!decision && resultat) decision = resultat === initiale.resultat ? 'confirme' : 'infirme';
      if (!decision) throw new Refus(400, 'Indiquez la décision du recours.');
      if (decision === 'confirme') {
        resultat = initiale.resultat;
      } else {
        if (!resultat) throw new Refus(400, 'Indiquez le nouveau résultat de la voix.');
        if (resultat === initiale.resultat) throw new Refus(400, 'Un recours infirmé ou renvoyé change la décision.');
      }
      const le = new Date().toISOString();
      const { rows: [nouvelle] } = await c.query(`insert into decisions
          (element_id, revision_id, auteur_id, resultat, motif, tour, affectation_id, recours_id, decision_appel)
        values ($1, $2, $3, $4, $5, 'appel', $6, $7, $8) returning id`,
      [r.element_id, r.revision_id, moi.id, resultat, motif, aff.id, r.id, decision]);
      if (decision !== 'confirme') {
        await c.query(`update decisions set statut = 'remplacee', remplacee_par_id = $2 where id = $1`, [initiale.id, nouvelle.id]);
        await appliquerResultat(c, {
          elementId: r.element_id, revisionId: r.revision_id, resultat: resultat ?? initiale.resultat,
          motif: resultat === 'accepte' ? null : motif, le, acteurId: moi.id, recoursId: r.id,
        });
      }
      await c.query(`update recours set statut = 'decide', resultat = $2, motif_decision = $3,
          decision_appel_id = $4, decide_le = now() where id = $1`, [r.id, decision, motif, nouvelle.id]);
      await actualiserSommes(c, { elements: [r.element_id] },
        { motif: decision === 'confirme' ? 'Recours confirmé' : 'Décision d\'appel', acteurId: moi.id, recoursId: r.id });
      await c.query(`insert into recours_etats (recours_id, precedent, statut, motif, auteur_id)
        values ($1, 'en_examen', 'decide', $2, $3)`, [r.id, motif, moi.id]);
      await c.query(`update affectations_reviewers set etat = 'completed', terminee_le = now(), mise_a_jour_le = now() where id = $1`, [aff.id]);
      await c.query(`insert into affectations_reviewers_etats (affectation_id, precedent, etat, motif, auteur_id)
        values ($1, $2, 'completed', $3, $4)`, [aff.id, aff.etat, decision, moi.id]);
      await tracer(c, { espaceId: r.espace_id, acteurId: moi.id, action: 'recours.decide', ressource: `recours:${r.id}`,
        details: { campagne: r.campagne, resultat: decision } });
    });
    return { ok: true };
  });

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
