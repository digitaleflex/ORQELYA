// Les voix : envoi, correction, écoute et contrôles du son.
import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { EQUIPE } from '../acces.ts';
import { transaction } from '../base.ts';
import type { Membre } from '../comptes.ts';
import { avecId, corps, Refus, texte, UUID, type Outils } from '../outils.ts';
import { recoursOuvertSur, verrouillerAccords } from '../recours.ts';
import { formatAudio } from '../voix.ts';
import * as M from '../../../interface/js/domaine.js';

const TAILLE_MAX = 2_000_000;
const REFUS_RECOURS_OUVERT = 'Un recours est en cours sur cette voix. Attendez sa décision avant de la réenregistrer.';
const avecElementRevision = { type: 'object', required: ['id', 'revisionId'], properties: { id: UUID, revisionId: UUID } } as const;
const audioQuery = {
  type: 'object', required: ['dureeMs', 'cretes'],
  properties: {
    dureeMs: { type: 'integer', minimum: M.DUREE_MIN_MS, maximum: M.DUREE_MAX_MS + 1000 },
    cretes: { type: 'string', pattern: '^([01](\\.[0-9]{1,2})?(,[01](\\.[0-9]{1,2})?){0,39})?$' },
  },
} as const;

export function routesVoix(app: FastifyInstance, { base, config, controles, voix, affecterNouvelles, ecrire, exiger }: Outils) {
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
        const accords = await verrouillerAccords(c, campagne, moi.id);
        const accord = accords.find((a) => a.texte === v.accord_texte);
        if (!accord) {
          if (accords.length) throw new Refus(409, 'Le texte de l\'accord a changé. Lisez-le et donnez votre accord de nouveau.');
          throw new Refus(403, 'Votre accord est obligatoire avant tout envoi.');
        }
        if (await recoursOuvertSur(c, { campagneId: campagne, tacheId: tache, contributeurId: moi.id })) throw new Refus(409, REFUS_RECOURS_OUVERT);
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
          if (deja) return deja;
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
        const { rows: [camp] } = await c.query(`select c.id, c.etat from campagnes c join elements e on e.campagne_id = c.id
          where e.id = $1 and c.espace_id = $2 for share of c`, [elementId, moi.espaceId]);
        if (!camp) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        if (camp.etat === 'draft') throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        if (!M.campagneOuverte(camp.etat)) throw new Refus(409, M.messageCampagneNonOuverte(camp.etat));
        // Le verrou empêche un retrait de l'accord ou un recours pendant la correction.
        const accords = await verrouillerAccords(c, camp.id, moi.id);
        // Le verrou sur l'élément sérialise les corrections simultanées de la même voix.
        const { rows: [element] } = await c.query(`select e.id, e.tache_id, e.accord_id, e.contributeur_id, e.retire_le, e.version_id, e.revision_courante_id
          from elements e where e.id = $1 for update`, [elementId]);
        if (!element || element.contributeur_id !== moi.id) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
        // La révision courante est relue après le verrou : une correction concurrente a pu la remplacer.
        const { rows: [e] } = await c.query(`select r.id as revision_id, r.numero, r.statut, r.motif
          from revisions r where r.id = $1 for update`, [element.revision_courante_id]);
        // Le doublon se reconnaît avant l'état de la voix : une correction déjà reçue reste un succès.
        const deja = await c.query('select element_id, est_courante from revisions where id = $1', [revisionId]);
        if (deja.rowCount) {
          if (deja.rows[0].element_id !== elementId) throw new Refus(409, 'Cette révision existe déjà.');
          if (deja.rows[0].est_courante) return false;
          throw new Refus(409, 'Cette révision a déjà été remplacée.');
        }
        if (element.retire_le) throw new Refus(409, 'Cette voix a été retirée.');
        if (!['rejete', 'a_corriger'].includes(e.statut)) throw new Refus(409, 'Cette voix n\'est pas à corriger.');
        if (!accords.some((a) => a.id === element.accord_id)) throw new Refus(403, 'Votre accord est obligatoire avant tout envoi.');
        if (await recoursOuvertSur(c, { campagneId: camp.id, tacheId: element.tache_id, contributeurId: moi.id })) throw new Refus(409, REFUS_RECOURS_OUVERT);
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
}
