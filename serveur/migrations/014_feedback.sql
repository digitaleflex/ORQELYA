-- Avis des testeurs (#17). Chaque avis garde le texte, la page, le rôle et le navigateur de son
-- auteur, sans capture automatique ni voix. Seul le responsable de l'espace lit les avis.
create table avis (
  id uuid primary key default gen_random_uuid(),
  espace_id uuid not null references espaces (id),
  auteur_id text not null references membres (id),
  auteur_role text not null check (auteur_role in ('contributeur', 'reviewer', 'responsable')),
  texte text not null check (char_length(btrim(texte)) between 1 and 2000),
  page text not null check (page in ('compte', 'studio', 'avis')),
  navigateur text not null check (char_length(btrim(navigateur)) between 1 and 300),
  cree_le timestamptz not null default now(),
  traite_le timestamptz,
  traite_par text references membres (id),
  check ((traite_le is null) = (traite_par is null))
);
create index avis_espace on avis (espace_id, cree_le desc, id desc);

-- Le texte et l'auteur d'un avis ne changent plus : seul l'état « traité » s'ajoute une fois.
create function avis_invariable() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Un avis ne s''efface pas.';
  end if;
  if (new.id, new.espace_id, new.auteur_id, new.auteur_role, new.texte, new.page, new.navigateur, new.cree_le)
      is distinct from (old.id, old.espace_id, old.auteur_id, old.auteur_role, old.texte, old.page, old.navigateur, old.cree_le)
    or (old.traite_le is not null and (new.traite_le, new.traite_par) is distinct from (old.traite_le, old.traite_par)) then
    raise exception 'Un avis ne se modifie pas : seul l''état traité s''ajoute.';
  end if;
  return new;
end $$;
create trigger avis_ajout_seul before update or delete on avis
  for each row execute function avis_invariable();
create trigger avis_suppression before truncate on avis
  for each statement execute function refuser_modification();
