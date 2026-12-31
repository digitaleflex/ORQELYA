-- Une décision sans auteur vient du moteur : la voix a expiré ou s'est perdue avant la revue.
alter table decisions alter column auteur_id drop not null;
create index elements_en_revue on elements (id) where fichier_efface_le is null and retire_le is null;
