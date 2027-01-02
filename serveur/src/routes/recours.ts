// Les recours : dépôt, affectation à un reviewer indépendant et décision d'appel.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { estCommanditaireMembre, estGestionnaireCampagne } from '../acces.ts';
import { tracer } from '../audit.ts';
import { appliquerResultat } from '../decisions.ts';
import { avecId, corps, Refus, texte, type Outils } from '../outils.ts';
import { remplaceeParUneAutre, verrouillerAccords } from '../recours.ts';
import { actualiserSommes } from '../sommes.ts';
import * as M from '../../../interface/js/domaine.js';

export function routesRecours(app: FastifyInstance, { base, ecrire, exiger }: Outils) {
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
      const { rows: [voixContestee] } = await c.query(`select e.campagne_id, e.tache_id from elements e join campagnes c on c.id = e.campagne_id
        where e.id = $1 and c.espace_id = $2 and e.contributeur_id = $3`, [req.params.id, moi.espaceId, moi.id]);
      if (!voixContestee) throw new Refus(404, 'Cet enregistrement n\'existe pas.');
      const phrase = { campagneId: voixContestee.campagne_id, tacheId: voixContestee.tache_id, contributeurId: moi.id };
      await verrouillerAccords(c, phrase.campagneId, moi.id);
      const { rows: [e] } = await c.query(`select e.id, e.statut, e.retire_le, r.fichier_efface_le,
          r.id as revision_id, r.statut as revision_statut, c.titre as campagne,
          coalesce(v.delai_recours_jours, 14) as delai_recours_jours
        from elements e join revisions r on r.id = e.revision_courante_id join campagnes c on c.id = e.campagne_id
          left join campagne_versions v on v.id = r.version_id
        where e.id = $1 for update of e, r`, [req.params.id]);
      if (e.retire_le) throw new Refus(409, 'Cette voix est retirée. Sa décision ne peut plus être contestée.');
      if (e.revision_statut === 'envoye' || !['accepte', 'rejete', 'a_corriger'].includes(e.statut)) {
        throw new Refus(409, 'Aucune décision finale à contester.');
      }
      const { rows: [decision] } = await c.query(`select id, resultat, le, tour from decisions
        where revision_id = $1 and resultat <> 'annule' and statut = 'effective' order by id desc limit 1`, [e.revision_id]);
      if (!decision) throw new Refus(409, 'Aucune décision finale à contester.');
      if (e.fichier_efface_le) throw new Refus(409, 'Le son de cette voix est effacé : personne ne peut le réécouter. Sa décision ne peut plus être contestée.');
      if (await remplaceeParUneAutre(c, phrase, e.id)) throw new Refus(409, 'Une autre voix de cette phrase est déjà envoyée. Cette décision ne peut plus être contestée.');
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
}
