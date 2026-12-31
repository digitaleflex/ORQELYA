-- Collecte vocale. Les droits se vérifient dans l'API ; les règles qui protègent l'argent et les preuves sont aussi ici.

create table espaces (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  cree_le timestamptz not null default now()
);
insert into espaces (nom) values ('ORQELYA'); -- un seul espace pour l'instant

create table membres (
  id text primary key references auth_user (id),
  nom text not null check (char_length(btrim(nom)) between 1 and 40),
  cree_le timestamptz not null default now(),
  desactive_le timestamptz
);

create table appartenances (
  membre_id text not null references membres (id),
  espace_id uuid not null references espaces (id),
  role text not null check (role in ('responsable', 'reviewer', 'contributeur')),
  primary key (membre_id, espace_id)
);

create table invitations (
  code text primary key,
  espace_id uuid not null references espaces (id),
  role text not null check (role in ('responsable', 'reviewer', 'contributeur')),
  places integer not null check (places between 1 and 500),
  utilisees integer not null default 0 check (utilisees between 0 and places),
  expire_le timestamptz not null,
  cree_par text references membres (id),
  cree_le timestamptz not null default now()
);

create table campagnes (
  id uuid primary key,
  espace_id uuid not null references espaces (id),
  titre text not null check (char_length(titre) between 1 and 100),
  langue text not null check (char_length(langue) between 1 and 40),
  prix integer not null check (prix between 0 and 1000000),
  devise text not null,
  textes_relus boolean not null,
  taches jsonb not null check (jsonb_typeof(taches) = 'array' and jsonb_array_length(taches) between 1 and 200),
  accord_texte text not null check (char_length(accord_texte) between 40 and 5000),
  cree_par text not null references membres (id),
  cree_le timestamptz not null default now()
);

create table accords (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid not null references campagnes (id),
  contributeur_id text not null references membres (id),
  version text not null,
  texte text not null,
  donne_le timestamptz not null default now(),
  retire_le timestamptz
);
-- Un seul accord actif par personne et par campagne. Les accords retirés restent comme preuve.
create unique index accords_actif on accords (campagne_id, contributeur_id) where retire_le is null;
create index accords_contributeur on accords (contributeur_id);

create table elements (
  id uuid primary key,
  campagne_id uuid not null references campagnes (id),
  tache_id text not null,
  contributeur_id text not null references membres (id),
  accord_id uuid not null references accords (id),
  prix integer not null check (prix >= 0),
  devise text not null,
  statut text not null default 'envoye' check (statut in ('envoye', 'accepte', 'rejete')),
  motif text,
  decide_le timestamptz,
  mime text not null,
  duree_ms integer not null check (duree_ms between 700 and 21000),
  octets integer not null check (octets > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  cretes jsonb not null default '[]',
  fichier text not null unique,
  cree_le timestamptz not null default now(),
  retire_le timestamptz,
  fichier_efface_le timestamptz,
  copie_le timestamptz, -- copie chiffrée hors du serveur
  check ((statut = 'envoye') = (decide_le is null))
);
-- Une phrase ne peut pas être envoyée, donc payée, deux fois par la même personne.
create unique index elements_un_par_phrase on elements (campagne_id, tache_id, contributeur_id)
  where statut <> 'rejete' and retire_le is null;
create index elements_contributeur on elements (contributeur_id);
create index elements_a_copier on elements (id) where copie_le is null and retire_le is null;
create index elements_a_effacer on elements (id) where retire_le is not null and fichier_efface_le is null;

create table decisions (
  id bigint generated always as identity primary key,
  element_id uuid not null references elements (id),
  auteur_id text not null references membres (id),
  resultat text not null check (resultat in ('accepte', 'rejete', 'annule')),
  motif text,
  le timestamptz not null default now()
);
create index decisions_element on decisions (element_id, id);

-- L'historique des décisions ne se modifie pas et ne s'efface pas.
create function refuser_modification() returns trigger language plpgsql as $$
begin
  raise exception 'Cette table est en ajout seul.';
end $$;
create trigger decisions_ajout_seul before update or delete or truncate on decisions
  for each statement execute function refuser_modification();

-- Change après chaque écriture : évite de renvoyer des données inchangées.
create sequence revision;
