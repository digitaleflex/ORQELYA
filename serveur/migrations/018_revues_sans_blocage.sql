-- Recours et retraits sans blocage : on referme ce qui restait ouvert sur une voix déjà décidée, remplacée ou retirée.

-- Une décision annulée est remplacée par son annulation : elle ne compte plus comme un vote.
update decisions d set statut = 'remplacee', remplacee_par_id = annulees.par
from (
  select a.id as par, (select max(p.id) from decisions p
    where p.revision_id = a.revision_id and p.id < a.id and p.resultat <> 'annule') as decision_id
  from decisions a where a.resultat = 'annule'
) annulees
where d.id = annulees.decision_id and d.statut = 'effective';

-- Les affectations ouvertes qui n'ont plus rien à juger, ou dont le reviewer a quitté l'espace.
with fantomes as (
  select a.id, a.etat from affectations_reviewers a
    join revisions r on r.id = a.revision_id join elements e on e.id = r.element_id join campagnes c on c.id = a.campagne_id
  where a.etat in ('assigned', 'in_progress') and (not r.est_courante or e.retire_le is not null
    or (a.tour <> 'appel' and r.statut <> 'envoye')
    or not exists (select 1 from appartenances ap where ap.membre_id = a.reviewer_id and ap.espace_id = c.espace_id and ap.role = 'reviewer'))
), liberees as (
  update affectations_reviewers a set etat = 'recused', motif_recusation = 'Affectation sans objet', recusee_le = now(), mise_a_jour_le = now()
  from fantomes f where a.id = f.id returning a.id, f.etat as precedent
)
insert into affectations_reviewers_etats (affectation_id, precedent, etat, motif)
  select id, precedent, 'recused', 'Affectation sans objet' from liberees;

-- Un recours sans juge attend de nouveau une affectation ; celui d'une voix retirée se ferme.
with rendus as (
  update recours rc set statut = 'soumis', affectation_id = null from affectations_reviewers a
  where a.id = rc.affectation_id and a.etat = 'recused' and rc.statut = 'en_examen' returning rc.id
)
insert into recours_etats (recours_id, precedent, statut, motif) select id, 'en_examen', 'soumis', 'Reviewer libéré' from rendus;

with fermes as (
  update recours rc set statut = 'irrecevable', motif_decision = 'Voix retirée' from elements e
  where e.id = rc.element_id and e.retire_le is not null and rc.statut = 'soumis' returning rc.id, rc.element_id
), trace as (
  insert into recours_etats (recours_id, precedent, statut, motif) select id, 'soumis', 'irrecevable', 'Voix retirée' from fermes
), sommes as (
  update sommes_dues s set statut = 'du' from fermes f where s.element_id = f.element_id and s.statut = 'suspendu' returning s.id, f.id as recours_id
)
insert into sommes_dues_etats (somme_due_id, precedent, statut, motif, recours_id) select id, 'suspendu', 'du', 'Voix retirée', recours_id from sommes;
