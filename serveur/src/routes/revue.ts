// La revue : affectation des reviewers, récusation et décisions.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { libererAffectations } from '../affectation.ts';
import { EQUIPE, estCommanditaireMembre, estGestionnaireCampagne } from '../acces.ts';
import { tracer } from '../audit.ts';
import type { Client } from '../base.ts';
import type { Membre } from '../comptes.ts';
import { appliquerResultat } from '../decisions.ts';
import { avecId, corps, Refus, texte, UUID, type Outils } from '../outils.ts';
import { actualiserSommes } from '../sommes.ts';
import * as M from '../../../interface/js/domaine.js';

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

export function routesRevue(app: FastifyInstance, { base, affecterNouvelles, ecrire, exiger }: Outils) {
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
}
