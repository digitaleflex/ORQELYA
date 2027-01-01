-- Une affectation automatique n'a pas d'auteur : « affectee_par » reste vide.
-- Celles d'un responsable gardent son nom.
alter table affectations_reviewers alter column affectee_par drop not null;
