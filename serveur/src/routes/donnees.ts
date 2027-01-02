// Tout ce que les pages affichent, selon le rôle. Le numéro de révision évite de renvoyer des données inchangées.
import type { FastifyInstance } from 'fastify';
import type { Outils } from '../outils.ts';
import * as M from '../../../interface/js/domaine.js';

export function routesDonnees(app: FastifyInstance, { base, config, copies, exiger }: Outils) {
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
            'decisionId', (select d.id::text from decisions d where d.revision_id = r.id and d.resultat <> 'annule' and statut = 'effective' and d.statut = 'effective' order by d.id desc limit 1),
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
}
