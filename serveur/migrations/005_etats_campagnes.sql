-- État d'une campagne et historique de ses changements.
-- Les campagnes déjà créées sont ouvertes : elles le restaient jusqu'ici sans état.
alter table campagnes add column etat text not null default 'open'
  check (etat in ('draft', 'configured', 'open', 'paused', 'completed', 'cancelled', 'archived'));
alter table campagnes alter column etat set default 'draft';

create table campagne_etats (
  id bigint generated always as identity primary key,
  campagne_id uuid not null references campagnes (id),
  precedent text check (precedent in ('draft', 'configured', 'open', 'paused', 'completed', 'cancelled', 'archived')),
  etat text not null check (etat in ('draft', 'configured', 'open', 'paused', 'completed', 'cancelled', 'archived')),
  auteur_id text references membres (id),
  le timestamptz not null default now()
);
create index campagne_etats_campagne on campagne_etats (campagne_id, id);

-- Chaque campagne existante devient ouverte, avec une trace de la migration.
insert into campagne_etats (campagne_id, etat, auteur_id)
  select id, 'open', null from campagnes;

-- L'historique est en ajout seul : il ne se modifie ni ne s'efface.
create trigger campagne_etats_ajout_seul before update or delete or truncate on campagne_etats
  for each statement execute function refuser_modification();
