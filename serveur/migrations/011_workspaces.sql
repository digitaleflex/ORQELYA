-- Espaces séparés, rôles de campagne et accès explicites aux résultats (#33).
-- La migration ajoute seulement : plusieurs espaces et plusieurs rôles par membre étaient déjà
-- permis par (membre_id, espace_id), et les campagnes existantes reçoivent un initiateur par défaut.

-- Un membre peut appartenir à plusieurs espaces avec un rôle différent dans chacun.
create index appartenances_espace on appartenances (espace_id);

-- L'initiateur est distinct du créateur (cree_par) et de l'espace responsable (espace_id).
-- Une campagne existante est initiée par la plateforme ORQELYA par défaut.
alter table campagnes
  add column initiateur_type text not null default 'plateforme'
    check (initiateur_type in ('plateforme', 'membre', 'espace')),
  add column initiateur_membre_id text references membres (id),
  add column initiateur_espace_id uuid references espaces (id);
alter table campagnes
  add constraint campagnes_initiateur_coherent check (
    (initiateur_type = 'plateforme' and initiateur_membre_id is null and initiateur_espace_id is null)
    or (initiateur_type = 'membre' and initiateur_membre_id is not null and initiateur_espace_id is null)
    or (initiateur_type = 'espace' and initiateur_espace_id is not null and initiateur_membre_id is null)
  );

-- Gestionnaire mandaté par l'espace responsable : explicite, limité éventuellement dans le temps,
-- révocable, et jamais déduit du rôle de créateur.
create table gestionnaires_campagne (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid not null references campagnes (id),
  membre_id text not null references membres (id),
  perimetre text not null default 'campagne' check (char_length(btrim(perimetre)) between 1 and 100),
  mandat_par text not null references membres (id),
  mandat_le timestamptz not null default now(),
  expire_le timestamptz,
  revoque_le timestamptz,
  revoque_par text references membres (id),
  check (expire_le is null or expire_le > mandat_le),
  check ((revoque_le is null) = (revoque_par is null))
);
create index gestionnaires_campagne_campagne on gestionnaires_campagne (campagne_id);
create index gestionnaires_campagne_membre on gestionnaires_campagne (membre_id);
create trigger gestionnaires_campagne_suppression before delete or truncate on gestionnaires_campagne
  for each statement execute function refuser_modification();

-- Commanditaires d'une campagne. Plusieurs commanditaires peuvent être associés à une campagne ;
-- financer une campagne ne donne aucun accès aux résultats.
create table commanditaires (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'organisation' check (type in ('espace', 'organisation', 'personne')),
  nom text not null check (char_length(btrim(nom)) between 1 and 120),
  contact_ref text check (contact_ref is null or char_length(contact_ref) <= 200),
  membre_id text references membres (id),
  espace_id uuid references espaces (id),
  cree_le timestamptz not null default now()
);
create table campagne_commanditaires (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid not null references campagnes (id),
  commanditaire_id uuid not null references commanditaires (id),
  role text not null default 'financeur' check (role in ('financeur', 'porteur_de_besoin', 'les_deux')),
  montant_engage integer check (montant_engage is null or montant_engage >= 0),
  devise text,
  conditions_ref text check (conditions_ref is null or char_length(conditions_ref) <= 500),
  ajoute_par text not null references membres (id),
  ajoute_le timestamptz not null default now(),
  unique (campagne_id, commanditaire_id, role),
  check (montant_engage is null or (devise is not null and char_length(btrim(devise)) between 1 and 20))
);
create index campagne_commanditaires_campagne on campagne_commanditaires (campagne_id);
create index campagne_commanditaires_commanditaire on campagne_commanditaires (commanditaire_id);

-- Autorisation explicite d'accès aux soumissions, résultats ou exports. Toujours limitée dans le
-- temps, révocable, et vérifiée à chaque demande (jamais déduite du financement).
create table autorisations_acces (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid not null references campagnes (id),
  beneficiaire_type text not null check (beneficiaire_type in ('membre', 'espace')),
  beneficiaire_membre_id text references membres (id),
  beneficiaire_espace_id uuid references espaces (id),
  permissions text[] not null default array['resultats']::text[]
    check (cardinality(permissions) > 0 and permissions <@ array['soumissions', 'resultats', 'exports']::text[]),
  perimetre text not null default 'campagne' check (perimetre in ('campagne')),
  accorde_par text not null references membres (id),
  accorde_le timestamptz not null default now(),
  expire_le timestamptz not null,
  revoque_le timestamptz,
  revoque_par text references membres (id),
  motif text not null check (char_length(btrim(motif)) between 1 and 500),
  check (
    (beneficiaire_type = 'membre' and beneficiaire_membre_id is not null and beneficiaire_espace_id is null)
    or (beneficiaire_type = 'espace' and beneficiaire_espace_id is not null and beneficiaire_membre_id is null)
  ),
  check (expire_le > accorde_le),
  check ((revoque_le is null) = (revoque_par is null))
);
create index autorisations_acces_campagne on autorisations_acces (campagne_id);
create index autorisations_acces_membre on autorisations_acces (beneficiaire_membre_id) where beneficiaire_type = 'membre';
create index autorisations_acces_espace on autorisations_acces (beneficiaire_espace_id) where beneficiaire_type = 'espace';
create trigger autorisations_acces_suppression before delete or truncate on autorisations_acces
  for each statement execute function refuser_modification();
