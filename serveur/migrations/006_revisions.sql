-- Contributions, éléments et révisions (#19).
-- La migration ajoute les nouvelles tables et rattache chaque voix existante à sa contribution,
-- son élément et sa première révision. Les colonnes existantes restent en place.

create table contributions (
  id uuid primary key,
  campagne_id uuid not null references campagnes (id),
  tache_id text not null,
  contributeur_id text not null references membres (id),
  accord_id uuid not null references accords (id),
  soumise_le timestamptz not null default now()
);
create index contributions_campagne on contributions (campagne_id);
create index contributions_contributeur on contributions (contributeur_id);

-- Une révision est la version immuable d'un élément : le fichier, l'empreinte et la décision la désignent.
create table revisions (
  id uuid primary key,
  element_id uuid not null references elements (id),
  numero integer not null check (numero >= 1),
  soumise_le timestamptz not null default now(),
  soumise_par text not null references membres (id),
  motif_changement text,
  mime text not null,
  duree_ms integer not null check (duree_ms between 700 and 21000),
  octets integer not null check (octets > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  cretes jsonb not null default '[]',
  fichier text not null unique,
  statut text not null default 'envoye' check (statut in ('envoye', 'accepte', 'rejete', 'a_corriger')),
  motif text,
  decide_le timestamptz,
  fichier_efface_le timestamptz,
  copie_le timestamptz,
  est_courante boolean not null default true,
  check ((statut = 'envoye') = (decide_le is null))
);
-- Une seule révision courante et un seul numéro par élément.
create unique index revisions_une_courante on revisions (element_id) where est_courante;
create unique index revisions_numero on revisions (element_id, numero);
-- Un élément accepté ne peut avoir qu'une seule révision acceptée, donc au plus une somme due.
create unique index revisions_un_accepte on revisions (element_id) where statut = 'accepte';
create index revisions_element on revisions (element_id, numero);
create index revisions_en_revue on revisions (id) where est_courante and statut = 'envoye' and fichier_efface_le is null;
create index revisions_a_copier on revisions (id) where copie_le is null;
create index revisions_a_effacer on revisions (id) where fichier_efface_le is null;

-- L'élément devient l'unité de travail ; la contribution est son enveloppe.
alter table elements
  add column contribution_id uuid references contributions (id),
  add column revision_courante_id uuid,
  add column type text not null default 'audio' check (char_length(type) between 1 and 40),
  add column libelle text;

create temporary table _migration_elements on commit drop as
select id as element_id, gen_random_uuid() as contribution_id, gen_random_uuid() as revision_id
from elements;

insert into contributions (id, campagne_id, tache_id, contributeur_id, accord_id, soumise_le)
select m.contribution_id, e.campagne_id, e.tache_id, e.contributeur_id, e.accord_id, e.cree_le
from elements e join _migration_elements m on m.element_id = e.id;

insert into revisions (id, element_id, numero, soumise_le, soumise_par, motif_changement, mime, duree_ms,
  octets, sha256, cretes, fichier, statut, motif, decide_le, fichier_efface_le, copie_le, est_courante)
select m.revision_id, e.id, 1, e.cree_le, e.contributeur_id, null, e.mime, e.duree_ms,
  e.octets, e.sha256, e.cretes, e.fichier, e.statut, e.motif, e.decide_le, e.fichier_efface_le, e.copie_le, true
from elements e join _migration_elements m on m.element_id = e.id;

update elements e
set contribution_id = m.contribution_id, revision_courante_id = m.revision_id
from _migration_elements m where m.element_id = e.id;

alter table elements
  alter column contribution_id set not null,
  alter column revision_courante_id set not null,
  add constraint elements_revision_courante_fk foreign key (revision_courante_id)
    references revisions (id) deferrable initially deferred;
create index elements_contribution on elements (contribution_id);
create index elements_campagne_tache on elements (campagne_id, tache_id);

-- Chaque décision désigne la révision examinée.
alter table decisions add column revision_id uuid references revisions (id);
-- Les décisions sont en ajout seul : on ouvre le déclencheur le temps du rétro-remplissage.
alter table decisions disable trigger decisions_ajout_seul;
update decisions d set revision_id = m.revision_id
from _migration_elements m where m.element_id = d.element_id;
alter table decisions enable trigger decisions_ajout_seul;
alter table decisions alter column revision_id set not null;
create index decisions_revision on decisions (revision_id, id);

alter table decisions drop constraint if exists decisions_resultat_check;
alter table decisions add constraint decisions_resultat_check
  check (resultat in ('accepte', 'rejete', 'a_corriger', 'annule'));

alter table elements drop constraint if exists elements_statut_check;
alter table elements add constraint elements_statut_check
  check (statut in ('envoye', 'accepte', 'rejete', 'a_corriger'));
