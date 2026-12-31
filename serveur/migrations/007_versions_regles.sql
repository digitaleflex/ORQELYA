-- Versions des règles d'une campagne (#21).
-- Une version porte le contenu (phrases, prix, accord), son auteur, son motif, sa date d'effet,
-- son état et la personne qui l'approuve. Elle est immuable dès qu'une contribution l'utilise.

create table campagne_versions (
  id uuid primary key default gen_random_uuid(),
  campagne_id uuid not null references campagnes (id),
  numero integer not null check (numero >= 1),
  titre text not null check (char_length(titre) between 1 and 100),
  description text not null default '' check (char_length(description) <= 160),
  langue text not null check (char_length(langue) between 1 and 40),
  prix integer not null check (prix between 0 and 1000000),
  devise text not null,
  textes_relus boolean not null,
  taches jsonb not null check (jsonb_typeof(taches) = 'array' and jsonb_array_length(taches) between 1 and 200),
  accord_texte text not null check (char_length(accord_texte) between 40 and 5000),
  auteur_id text not null references membres (id),
  motif text not null check (char_length(btrim(motif)) between 1 and 500),
  date_effet timestamptz not null,
  statut text not null default 'draft'
    check (statut in ('draft', 'pending_approval', 'approved', 'active', 'superseded')),
  approuve_par text references membres (id),
  approuve_le timestamptz,
  cree_le timestamptz not null default now(),
  unique (campagne_id, numero),
  -- L'auteur d'une version ne peut pas l'approuver lui-même.
  check (approuve_par is null or approuve_par <> auteur_id),
  -- Une version approuvée indique toujours qui l'a approuvée et quand.
  check (statut <> 'approved' or (approuve_par is not null and approuve_le is not null))
);
create index campagne_versions_campagne on campagne_versions (campagne_id, numero);
create index campagne_versions_effet on campagne_versions (campagne_id, date_effet) where statut in ('approved', 'active');

-- Chaque campagne existante reçoit sa version initiale. Les campagnes encore en brouillon
-- gardent une version modifiable ; les autres reçoivent une version active.
insert into campagne_versions (campagne_id, numero, titre, description, langue, prix, devise, textes_relus,
  taches, accord_texte, auteur_id, motif, date_effet, statut, approuve_par, approuve_le, cree_le)
select id, 1, titre, description, langue, prix, devise, textes_relus, taches, accord_texte, cree_par,
  'Version initiale', cree_le,
  case when etat in ('draft', 'configured') then 'draft' else 'active' end,
  null, null, cree_le
from campagnes;

-- Une migration précédente peut avoir laissé des vérifications différées en attente dans la
-- même transaction ; on les exécute avant de modifier les tables rattachées.
set constraints all immediate;

-- Chaque contribution, chaque élément, chaque révision et chaque accord désignent la version
-- des règles qui s'appliquait à leur envoi. Les données existantes reçoivent la version initiale.
alter table contributions add column version_id uuid references campagne_versions (id);
alter table elements add column version_id uuid references campagne_versions (id);
alter table revisions add column version_id uuid references campagne_versions (id);
alter table accords add column version_id uuid references campagne_versions (id);

update contributions co set version_id = v.id
from campagne_versions v where v.campagne_id = co.campagne_id and v.numero = 1;
update elements e set version_id = v.id
from campagne_versions v where v.campagne_id = e.campagne_id and v.numero = 1;
update revisions r set version_id = v.id
from elements e join campagne_versions v on v.campagne_id = e.campagne_id and v.numero = 1
where r.element_id = e.id;
update accords a set version_id = v.id
from campagne_versions v where v.campagne_id = a.campagne_id and v.numero = 1;

alter table contributions alter column version_id set not null;
alter table elements alter column version_id set not null;
alter table revisions alter column version_id set not null;
alter table accords alter column version_id set not null;

create index contributions_version on contributions (version_id);
create index elements_version on elements (version_id);
create index revisions_version on revisions (version_id);
create index accords_version on accords (version_id);

-- Un accord vaut pour une version donnée : changer le texte de l'accord demande un nouvel accord
-- sans effacer ni réécrire l'ancien, qui reste la preuve des envois précédents.
drop index if exists accords_actif;
create unique index accords_actif on accords (campagne_id, contributeur_id, version_id) where retire_le is null;

-- Une version utilisée ne se modifie ni ne s'efface, même en SQL. Une version non utilisée
-- ne change plus de contenu ; seuls son état et son approbation évoluent, et une date d'effet
-- passée est refusée.
create function proteger_version() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Une version de règles ne s''efface pas.';
  end if;
  if tg_op = 'UPDATE' then
    if exists (select 1 from elements where version_id = old.id)
      or exists (select 1 from contributions where version_id = old.id)
      or exists (select 1 from revisions where version_id = old.id)
      or exists (select 1 from accords where version_id = old.id) then
      raise exception 'Cette version est utilisée et ne peut ni être modifiée ni effacée.';
    end if;
    if old.statut = 'pending_approval' and new.statut not in ('pending_approval', 'approved') then
      raise exception 'Une version proposée doit être approuvée avant d''être utilisée.';
    end if;
    if old.statut <> 'draft' then
      if new.campagne_id is distinct from old.campagne_id or new.numero is distinct from old.numero
        or new.titre is distinct from old.titre or new.description is distinct from old.description
        or new.langue is distinct from old.langue or new.prix is distinct from old.prix
        or new.devise is distinct from old.devise or new.textes_relus is distinct from old.textes_relus
        or new.taches is distinct from old.taches or new.accord_texte is distinct from old.accord_texte
        or new.auteur_id is distinct from old.auteur_id or new.motif is distinct from old.motif
        or new.date_effet is distinct from old.date_effet or new.cree_le is distinct from old.cree_le then
        raise exception 'Le contenu d''une version ne se modifie pas. Créez une nouvelle version.';
      end if;
    end if;
  end if;
  if new.date_effet < now() then
    raise exception 'La date d''effet ne peut pas être dans le passé.';
  end if;
  if tg_op = 'INSERT' and new.statut in ('approved', 'active', 'superseded') then
    raise exception 'Une nouvelle version se propose avant d''être approuvée.';
  end if;
  if new.approuve_par is not null and new.approuve_par = new.auteur_id then
    raise exception 'L''auteur d''une version ne peut pas l''approuver lui-même.';
  end if;
  if new.statut = 'approved' and (new.approuve_par is null or new.approuve_le is null) then
    raise exception 'Une version approuvée indique qui l''a approuvée et quand.';
  end if;
  return new;
end $$;
create trigger campagne_versions_protege before insert or update or delete on campagne_versions
  for each row execute function proteger_version();
create trigger campagne_versions_efface before truncate on campagne_versions
  for each statement execute function refuser_modification();
