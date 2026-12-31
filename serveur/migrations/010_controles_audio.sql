-- Contrôles du son mesurés sur le serveur avec FFmpeg (#27).
-- Chaque résultat garde la version des contrôles utilisée. Relancer un contrôle ajoute
-- un nouveau résultat : la table est en ajout seul et l'ancien reste comme preuve.

create table versions_controles_audio (
  version text primary key check (char_length(btrim(version)) between 1 and 40),
  seuils jsonb not null check (jsonb_typeof(seuils) = 'object'),
  cree_le timestamptz not null default now()
);
insert into versions_controles_audio (version, seuils) values ('1', '{
  "dureeMinMs": 700,
  "dureeMaxMs": 21000,
  "ecartDureeMs": 500,
  "ecartDureeRatio": 0.2,
  "silenceSeuilDb": -35,
  "silenceMinMs": 300,
  "silenceAlerteMs": 1500,
  "silenceAlerteRatio": 0.3,
  "volumeFaibleDb": -35,
  "saturationDb": -0.1
}'::jsonb);

create table controles_audio (
  id uuid primary key default gen_random_uuid(),
  revision_id uuid not null references revisions (id),
  version_controles text not null references versions_controles_audio (version),
  statut text not null check (statut in ('termine', 'illisible', 'echec')),
  duree_ms integer check (duree_ms >= 0),
  silence_ms integer check (silence_ms >= 0),
  silence_max_ms integer check (silence_max_ms >= 0),
  volume_db numeric(7, 2),
  crete_db numeric(7, 2),
  sature boolean,
  alertes jsonb not null default '[]'::jsonb check (jsonb_typeof(alertes) = 'array'),
  motif text check (motif is null or char_length(btrim(motif)) between 1 and 500),
  tache_id text not null unique,
  demandee_par text references membres (id),
  demandee_le timestamptz not null default now(),
  mesure_le timestamptz not null default now(),
  check (statut <> 'termine' or (duree_ms is not null and silence_ms is not null and silence_max_ms is not null
    and volume_db is not null and crete_db is not null and sature is not null)),
  check (statut = 'termine' or (motif is not null and duree_ms is null and silence_ms is null and silence_max_ms is null
    and volume_db is null and crete_db is null and sature is null and jsonb_array_length(alertes) = 0))
);
create index controles_audio_revision on controles_audio (revision_id, mesure_le desc, id desc);
create index controles_audio_date on controles_audio (mesure_le desc);

-- Un résultat ne se modifie ni ne s'efface, même en SQL.
create trigger controles_audio_ajout_seul before update or delete on controles_audio
  for each statement execute function refuser_modification();
create trigger controles_audio_efface before truncate on controles_audio
  for each statement execute function refuser_modification();
create trigger versions_controles_audio_protege before update or delete on versions_controles_audio
  for each statement execute function refuser_modification();
create trigger versions_controles_audio_efface before truncate on versions_controles_audio
  for each statement execute function refuser_modification();
