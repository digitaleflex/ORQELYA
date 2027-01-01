-- Paiements justes : une phrase acceptée se paie une fois par personne, et un paiement réussi ne s'annule pas.

-- Après un retrait puis un nouvel accord, la même phrase donne un nouvel élément, mais pas une nouvelle somme due.
-- Un doublon déjà enregistré garde une phrase vide : la migration ne change aucune somme, un responsable en décide.
alter table sommes_dues add column phrase text;
update sommes_dues s set phrase = classees.phrase
from (
  select s.id, e.campagne_id || ':' || e.tache_id as phrase, s.statut,
    row_number() over (partition by s.beneficiaire_id, e.campagne_id, e.tache_id, s.statut = 'annule'
      order by array_position(array['regle', 'en_lot', 'suspendu', 'du'], s.statut), s.cree_le, s.id) as rang
  from sommes_dues s join elements e on e.id = s.element_id
) classees
where classees.id = s.id and (classees.rang = 1 or classees.statut = 'annule');
create unique index sommes_dues_une_par_phrase on sommes_dues (beneficiaire_id, phrase) where statut <> 'annule';

-- Le résultat qui compte : un rapprochement tranche une tentative au résultat inconnu.
create view resultats_tentatives as
  select t.item_id, t.numero, coalesce(r.resultat, t.resultat) as resultat
  from tentatives_paiement t left join rapprochements_paiement r on r.tentative_id = t.id;

create function proteger_item_paye() returns trigger language plpgsql as $$
begin
  if new.statut in ('annule', 'echoue')
    and exists (select 1 from resultats_tentatives where item_id = new.id and resultat <> 'echoue') then
    raise exception 'Un paiement réussi ou au résultat inconnu ne s''annule pas.';
  end if;
  return new;
end $$;
create trigger lots_paiement_items_paye before update of statut on lots_paiement_items
  for each row execute function proteger_item_paye();
