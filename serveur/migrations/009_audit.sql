-- Trace des actions sensibles (#24). En ajout seul : la base refuse de la modifier ou de l'effacer.
-- Aucune donnée sensible n'y est écrite : ni mot de passe, ni code d'invitation, ni contenu de voix.
create table audit (
  id bigint generated always as identity primary key,
  espace_id uuid not null references espaces (id),
  acteur_id text not null references membres (id),
  action text not null check (action ~ '^[a-z]+(\.[a-z_]+)+$'),
  ressource text not null check (char_length(btrim(ressource)) between 1 and 120),
  resultat text not null check (resultat in ('succes', 'refus')),
  details jsonb check (details is null or jsonb_typeof(details) = 'object'),
  le timestamptz not null default now()
);
create index audit_espace on audit (espace_id, id desc);
create index audit_acteur on audit (acteur_id);

-- Une trace ne se modifie pas et ne s'efface pas, même en SQL.
create trigger audit_ajout_seul before update or delete or truncate on audit
  for each statement execute function refuser_modification();
