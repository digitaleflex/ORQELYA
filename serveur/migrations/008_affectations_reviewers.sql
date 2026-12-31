-- Affectations des reviewers à une révision précise (#22).
-- Une affectation n'est jamais effacée : son état change et chaque changement est tracé.

create table affectations_reviewers (
  id uuid primary key,
  campagne_id uuid not null references campagnes (id),
  revision_id uuid not null references revisions (id),
  reviewer_id text not null references membres (id),
  etat text not null default 'assigned' check (etat in ('assigned', 'in_progress', 'completed', 'recused')),
  affectee_par text not null references membres (id),
  affectee_le timestamptz not null default now(),
  mise_a_jour_le timestamptz not null default now(),
  motif_recusation text,
  recusee_le timestamptz,
  terminee_le timestamptz,
  check (motif_recusation is null or char_length(btrim(motif_recusation)) between 1 and 500),
  check ((etat = 'recused') = (recusee_le is not null)),
  check ((etat = 'completed') = (terminee_le is not null)),
  check ((etat = 'recused') = (motif_recusation is not null))
);
-- Une seule affectation active par révision : une récusation libère la voix.
-- La double revue viendra plus tard (#34).
create unique index affectations_une_active on affectations_reviewers (revision_id) where etat <> 'recused';
create index affectations_campagne on affectations_reviewers (campagne_id);
create index affectations_reviewer on affectations_reviewers (reviewer_id, etat);
create index affectations_revision on affectations_reviewers (revision_id);

create table affectations_reviewers_etats (
  id bigint generated always as identity primary key,
  affectation_id uuid not null references affectations_reviewers (id),
  precedent text check (precedent in ('assigned', 'in_progress', 'completed', 'recused')),
  etat text not null check (etat in ('assigned', 'in_progress', 'completed', 'recused')),
  motif text check (motif is null or char_length(btrim(motif)) between 1 and 500),
  auteur_id text references membres (id),
  le timestamptz not null default now(),
  check (precedent is null or precedent <> etat)
);
create index affectations_reviewers_etats_affectation on affectations_reviewers_etats (affectation_id, id);

-- L'historique est en ajout seul, comme celui des campagnes.
create trigger affectations_reviewers_etats_ajout_seul before update or delete or truncate on affectations_reviewers_etats
  for each statement execute function refuser_modification();
-- Une affectation récusée ou terminée reste dans l'historique.
create trigger affectations_reviewers_suppression before delete or truncate on affectations_reviewers
  for each statement execute function refuser_modification();
