-- Sommes dues, lots, tentatives et règlements (#35).
-- La somme due est distincte de son exécution. Les tentatives, rapprochements,
-- règlements et corrections sont en ajout seul : une correction ajoute une écriture
-- et ne modifie jamais l'ancienne.

create table sommes_dues (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references elements (id),
  revision_id uuid not null references revisions (id),
  beneficiaire_id text not null references membres (id),
  montant integer not null check (montant >= 0),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  version_id uuid not null references campagne_versions (id),
  statut text not null default 'du' check (statut in ('du', 'en_lot', 'regle', 'annule')),
  cree_le timestamptz not null default now()
);
-- Un élément accepté a au plus une somme due active ; une somme annulée reste dans l'historique.
create unique index sommes_dues_un_element_actif on sommes_dues (element_id) where statut <> 'annule';
create index sommes_dues_beneficiaire on sommes_dues (beneficiaire_id, statut);
create index sommes_dues_statut on sommes_dues (statut);

-- Les éléments déjà acceptés reçoivent leur somme due, avec la version exacte du barème.
insert into sommes_dues (element_id, revision_id, beneficiaire_id, montant, devise, version_id, statut, cree_le)
select e.id, r.id, e.contributeur_id, e.prix, e.devise, r.version_id, 'du', coalesce(r.decide_le, now())
from elements e
join revisions r on r.element_id = e.id and r.statut = 'accepte'
where not exists (
  select 1 from sommes_dues s where s.element_id = e.id and s.statut <> 'annule'
);

create table lots_paiement (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references espaces (id),
  moyen text not null check (char_length(btrim(moyen)) between 1 and 60),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  statut text not null default 'ouvert'
    check (statut in ('ouvert', 'termine', 'partiellement_termine', 'echoue', 'annule')),
  reference_externe text check (reference_externe is null or char_length(btrim(reference_externe)) between 1 and 120),
  cree_par text not null references membres (id),
  cree_le timestamptz not null default now(),
  clos_le timestamptz,
  check ((statut = 'ouvert') = (clos_le is null))
);
create index lots_paiement_espace on lots_paiement (espace_id, cree_le desc);

create table lots_paiement_items (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references lots_paiement (id),
  somme_due_id uuid not null references sommes_dues (id),
  beneficiaire_id text not null references membres (id),
  montant integer not null check (montant >= 0),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  frais integer not null default 0 check (frais >= 0),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'regle', 'echoue', 'annule')),
  actif boolean not null default true,
  cree_le timestamptz not null default now(),
  constraint lots_paiement_items_un_lot unique (lot_id, somme_due_id)
);
-- Une somme due n'est jamais dans deux lots actifs à la fois, ni fractionnée.
create unique index lots_paiement_items_un_actif on lots_paiement_items (somme_due_id) where actif;
create index lots_paiement_items_lot on lots_paiement_items (lot_id, cree_le);

create function verifier_item_lot() returns trigger language plpgsql as $$
declare l lots_paiement; s sommes_dues;
begin
  select * into l from lots_paiement where id = new.lot_id;
  select * into s from sommes_dues where id = new.somme_due_id;
  if l.id is null or s.id is null then
    raise exception 'Lot ou somme due inconnu.';
  end if;
  if l.devise <> s.devise or new.devise <> s.devise then
    raise exception 'Un lot ne regroupe qu''une seule devise.';
  end if;
  if new.montant <> s.montant or new.beneficiaire_id <> s.beneficiaire_id then
    raise exception 'Un élément de lot reprend la somme due entière.';
  end if;
  return new;
end $$;
create trigger lots_paiement_items_verifie before insert or update on lots_paiement_items
  for each row execute function verifier_item_lot();

create trigger lots_paiement_suppression before delete or truncate on lots_paiement
  for each statement execute function refuser_modification();
create trigger lots_paiement_items_suppression before delete or truncate on lots_paiement_items
  for each statement execute function refuser_modification();
create trigger sommes_dues_suppression before delete or truncate on sommes_dues
  for each statement execute function refuser_modification();

create table tentatives_paiement (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references lots_paiement_items (id),
  numero integer not null check (numero >= 1),
  cle_idempotence text not null unique,
  resultat text not null check (resultat in ('reussi', 'echoue', 'inconnu')),
  montant integer not null check (montant >= 0),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  beneficiaire_id text not null references membres (id),
  reference_externe text check (reference_externe is null or char_length(btrim(reference_externe)) between 1 and 120),
  preuve text not null check (char_length(btrim(preuve)) between 1 and 500),
  motif text check (motif is null or char_length(btrim(motif)) between 1 and 500),
  cree_par text not null references membres (id),
  cree_le timestamptz not null default now(),
  constraint tentatives_paiement_numero unique (item_id, numero)
);
create index tentatives_paiement_item on tentatives_paiement (item_id, numero);

create trigger tentatives_paiement_ajout_seul before update or delete or truncate on tentatives_paiement
  for each statement execute function refuser_modification();

create table rapprochements_paiement (
  id uuid primary key default gen_random_uuid(),
  tentative_id uuid not null unique references tentatives_paiement (id),
  resultat text not null check (resultat in ('reussi', 'echoue')),
  reference_externe text check (reference_externe is null or char_length(btrim(reference_externe)) between 1 and 120),
  preuve text not null check (char_length(btrim(preuve)) between 1 and 500),
  cree_par text not null references membres (id),
  cree_le timestamptz not null default now()
);
create trigger rapprochements_paiement_ajout_seul before update or delete or truncate on rapprochements_paiement
  for each statement execute function refuser_modification();

create table reglements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references lots_paiement_items (id),
  somme_due_id uuid not null references sommes_dues (id),
  beneficiaire_id text not null references membres (id),
  montant_regle integer not null check (montant_regle >= 0),
  frais integer not null default 0 check (frais >= 0),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  reference_externe text not null check (char_length(btrim(reference_externe)) between 1 and 120),
  preuve text not null check (char_length(btrim(preuve)) between 1 and 500),
  confirme_le timestamptz not null default now(),
  cree_par text not null references membres (id),
  constraint reglements_un_item unique (item_id),
  constraint reglements_une_somme unique (somme_due_id)
);
create index reglements_somme on reglements (somme_due_id, confirme_le desc);

create function verifier_reglement() returns trigger language plpgsql as $$
declare i lots_paiement_items; s sommes_dues;
begin
  select * into i from lots_paiement_items where id = new.item_id;
  select * into s from sommes_dues where id = new.somme_due_id;
  if i.id is null or s.id is null or i.somme_due_id <> new.somme_due_id then
    raise exception 'Le règlement doit viser exactement l''élément de lot et sa somme due.';
  end if;
  if i.beneficiaire_id <> new.beneficiaire_id or i.devise <> new.devise or i.montant <> new.montant_regle then
    raise exception 'Le règlement reprend le bénéficiaire, la devise et le montant entiers de l''élément.';
  end if;
  return new;
end $$;
create trigger reglements_verifie before insert on reglements
  for each row execute function verifier_reglement();
create trigger reglements_ajout_seul before update or delete or truncate on reglements
  for each statement execute function refuser_modification();

create table corrections_reglement (
  id uuid primary key default gen_random_uuid(),
  reglement_id uuid not null references reglements (id),
  montant integer not null check (montant > 0),
  devise text not null check (char_length(btrim(devise)) between 1 and 20),
  motif text not null check (char_length(btrim(motif)) between 1 and 500),
  preuve text not null check (char_length(btrim(preuve)) between 1 and 500),
  cree_par text not null references membres (id),
  cree_le timestamptz not null default now()
);
create index corrections_reglement_reglement on corrections_reglement (reglement_id, cree_le);

create function verifier_correction_reglement() returns trigger language plpgsql as $$
declare r reglements;
begin
  select * into r from reglements where id = new.reglement_id;
  if r.id is null or r.devise <> new.devise then
    raise exception 'La correction reprend la devise du règlement.';
  end if;
  if (select coalesce(sum(montant), 0) from corrections_reglement where reglement_id = new.reglement_id) + new.montant > r.montant_regle then
    raise exception 'La correction dépasse le montant réglé.';
  end if;
  return new;
end $$;
create trigger corrections_reglement_verifie before insert on corrections_reglement
  for each row execute function verifier_correction_reglement();
create trigger corrections_reglement_ajout_seul before update or delete or truncate on corrections_reglement
  for each statement execute function refuser_modification();
