-- Double revue, troisième avis et recours (#34).
-- Les décisions, les affectations, les recours et l'historique des sommes dues sont conservés :
-- une décision initiale n'est jamais effacée, elle peut seulement être marquée comme remplacée.

-- La politique de revue suit la version des règles : un ou deux reviewers, et le délai de recours.
alter table campagne_versions
  add column reviewers_requis integer not null default 1 check (reviewers_requis between 1 and 2),
  add column delai_recours_jours integer not null default 14 check (delai_recours_jours between 1 and 30);

-- Les colonnes de politique font partie du contenu protégé d'une version utilisée.
create or replace function proteger_version() returns trigger language plpgsql as $$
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
        or new.date_effet is distinct from old.date_effet or new.cree_le is distinct from old.cree_le
        or new.reviewers_requis is distinct from old.reviewers_requis
        or new.delai_recours_jours is distinct from old.delai_recours_jours then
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

-- Un tour de revue par affectation : initial, second reviewer, troisième avis ou recours.
alter table affectations_reviewers
  add column tour text not null default 'initial'
    check (tour in ('initial', 'second_reviewer', 'tie_breaker', 'appel')),
  add column version_id uuid references campagne_versions (id);
update affectations_reviewers a set version_id = r.version_id
from revisions r where r.id = a.revision_id and a.version_id is null;

drop index if exists affectations_une_active;
-- Un tour actif par révision, et un même reviewer ne siège pas deux fois au même tour.
create unique index affectations_une_active on affectations_reviewers (revision_id, tour) where etat <> 'recused';
create unique index affectations_un_reviewer_par_revision on affectations_reviewers (revision_id, reviewer_id) where etat <> 'recused';

-- Les décisions gardent leur tour, leur auteur et leur statut. Une décision remplacée par un
-- recours n'est jamais effacée : elle reste lisible avec statut « remplacee ».
alter table decisions
  add column tour text not null default 'initial'
    check (tour in ('initial', 'second_reviewer', 'tie_breaker', 'appel')),
  add column affectation_id uuid references affectations_reviewers (id),
  add column statut text not null default 'effective' check (statut in ('effective', 'remplacee')),
  add column remplacee_par_id bigint references decisions (id),
  add column decision_appel text check (decision_appel is null or decision_appel in ('confirme', 'infirme', 'renvoie'));
create index decisions_affectation on decisions (affectation_id);
create index decisions_tour on decisions (revision_id, tour);

-- Recours motivé contre une décision finale : un seul par décision.
create table recours (
  id uuid primary key default gen_random_uuid(),
  decision_id bigint not null unique references decisions (id),
  element_id uuid not null references elements (id),
  revision_id uuid not null references revisions (id),
  appelant_id text not null references membres (id),
  type_motif text not null default 'autre'
    check (type_motif in ('erreur_de_fait', 'mauvaise_application_des_regles', 'irregularite_de_procedure',
      'conflit_interets', 'element_nouveau', 'autre')),
  motif text not null check (char_length(btrim(motif)) between 1 and 2000),
  decouvert_le timestamptz,
  depose_le timestamptz not null default now(),
  delai_le timestamptz not null,
  statut text not null default 'soumis' check (statut in ('soumis', 'en_examen', 'decide', 'irrecevable')),
  affectation_id uuid references affectations_reviewers (id),
  decision_appel_id bigint references decisions (id),
  resultat text check (resultat is null or resultat in ('confirme', 'infirme', 'renvoie')),
  motif_decision text check (motif_decision is null or char_length(btrim(motif_decision)) between 1 and 2000),
  decide_le timestamptz,
  check ((statut = 'decide') = (decide_le is not null)),
  check ((statut = 'decide') = (resultat is not null and decision_appel_id is not null)),
  check ((statut in ('en_examen', 'decide')) = (affectation_id is not null))
);
create index recours_element on recours (element_id, depose_le desc);
create index recours_revision on recours (revision_id);
create index recours_affectation on recours (affectation_id);
create index recours_statut on recours (statut);
create trigger recours_suppression before delete or truncate on recours
  for each statement execute function refuser_modification();

alter table decisions add column recours_id uuid references recours (id);
create index decisions_recours on decisions (recours_id);

drop trigger if exists decisions_ajout_seul on decisions;
create function proteger_decision() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Cette table est en ajout seul.';
  end if;
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.element_id is distinct from old.element_id
      or new.revision_id is distinct from old.revision_id or new.auteur_id is distinct from old.auteur_id
      or new.resultat is distinct from old.resultat or new.motif is distinct from old.motif
      or new.le is distinct from old.le or new.tour is distinct from old.tour
      or new.affectation_id is distinct from old.affectation_id or new.recours_id is distinct from old.recours_id
      or new.decision_appel is distinct from old.decision_appel then
      raise exception 'Cette table est en ajout seul.';
    end if;
    if old.statut <> 'effective' then
      raise exception 'Cette table est en ajout seul.';
    end if;
    if new.statut is not distinct from old.statut and new.remplacee_par_id is not distinct from old.remplacee_par_id then
      raise exception 'Cette table est en ajout seul.';
    end if;
    if new.statut = 'remplacee' and new.remplacee_par_id is null then
      raise exception 'Une décision remplacée désigne la décision d''appel.';
    end if;
  end if;
  return new;
end $$;
create trigger decisions_ajout_seul before update or delete on decisions
  for each row execute function proteger_decision();
create trigger decisions_efface before truncate on decisions
  for each statement execute function refuser_modification();

-- L'historique des états d'un recours est en ajout seul, comme celui des affectations.
create table recours_etats (
  id bigint generated always as identity primary key,
  recours_id uuid not null references recours (id),
  precedent text check (precedent in ('soumis', 'en_examen', 'decide', 'irrecevable')),
  statut text not null check (statut in ('soumis', 'en_examen', 'decide', 'irrecevable')),
  motif text check (motif is null or char_length(btrim(motif)) between 1 and 2000),
  auteur_id text references membres (id),
  le timestamptz not null default now(),
  check (precedent is null or precedent <> statut)
);
create index recours_etats_recours on recours_etats (recours_id, id);
create trigger recours_etats_ajout_seul before update or delete or truncate on recours_etats
  for each statement execute function refuser_modification();

-- La somme due peut être suspendue pendant un recours, et chaque changement garde sa trace.
alter table sommes_dues drop constraint if exists sommes_dues_statut_check;
alter table sommes_dues add constraint sommes_dues_statut_check
  check (statut in ('du', 'en_lot', 'regle', 'annule', 'suspendu'));

create table sommes_dues_etats (
  id bigint generated always as identity primary key,
  somme_due_id uuid not null references sommes_dues (id),
  precedent text check (precedent is null or precedent in ('du', 'en_lot', 'regle', 'annule', 'suspendu')),
  statut text not null check (statut in ('du', 'en_lot', 'regle', 'annule', 'suspendu')),
  motif text check (motif is null or char_length(btrim(motif)) between 1 and 500),
  recours_id uuid references recours (id),
  auteur_id text references membres (id),
  le timestamptz not null default now()
);
create index sommes_dues_etats_somme on sommes_dues_etats (somme_due_id, id);
create trigger sommes_dues_etats_ajout_seul before update or delete or truncate on sommes_dues_etats
  for each statement execute function refuser_modification();

insert into sommes_dues_etats (somme_due_id, precedent, statut, motif)
  select id, null, statut, 'Reprise de l''existant' from sommes_dues;
