// Les sommes dues. Leur état se déduit toujours des faits : règlement, paiement en cours, décision, recours, lot.
import { tracer } from './audit.ts';
import type { Client } from './base.ts';

export type Cause = { motif: string; acteurId: string | null; recoursId?: string | null };

/** Crée la somme due d'un élément accepté. Sans effet si cette personne a déjà une somme active pour cette phrase. */
export async function creerSomme(c: Client, elementId: string, { motif, acteurId, recoursId = null }: Cause) {
  const { rows: [somme] } = await c.query(`insert into sommes_dues (element_id, revision_id, beneficiaire_id, montant, devise, version_id, phrase)
    select e.id, r.id, e.contributeur_id, e.prix, e.devise, r.version_id, e.campagne_id || ':' || e.tache_id
    from elements e join revisions r on r.id = e.revision_courante_id
    where e.id = $1 and e.statut = 'accepte'
    on conflict do nothing returning id, montant, devise`, [elementId]);
  if (!somme) return;
  await c.query(`insert into sommes_dues_etats (somme_due_id, statut, motif, recours_id, auteur_id)
    values ($1, 'du', $2, $3, $4)`, [somme.id, motif, recoursId, acteurId]);
  await tracerSomme(c, 'somme.creee', somme, acteurId);
}

/**
 * Remet les sommes actives en accord avec les faits et garde chaque changement dans l'historique.
 * L'argent parti passe avant tout : un recours ou une annulation n'efface ni un règlement, ni un paiement réussi ou incertain.
 */
export async function actualiserSommes(c: Client, cibles: { sommes?: string[]; elements?: string[] }, { motif, acteurId, recoursId = null }: Cause) {
  const { rows: verrouillees } = await c.query(`select id from sommes_dues
    where statut <> 'annule' and (id = any($1::uuid[]) or element_id = any($2::uuid[])) order by id for update`,
  [cibles.sommes ?? [], cibles.elements ?? []]);
  if (!verrouillees.length) return;
  const { rows: changees } = await c.query(`with attendues as (
      select s.id, s.statut as precedent, case
        when reg.id is not null then case when reg.corrige >= reg.montant_regle and reg.corrige > 0 then 'annule' else 'regle' end
        when exists (select 1 from resultats_tentatives t where t.item_id = i.id and t.resultat <> 'echoue') then 'en_lot'
        when e.statut <> 'accepte' then 'annule'
        when exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen')) then 'suspendu'
        when i.id is not null then 'en_lot'
        else 'du' end as statut
      from sommes_dues s join elements e on e.id = s.element_id
        left join lots_paiement_items i on i.somme_due_id = s.id and i.actif
        left join lateral (
          select r.id, r.montant_regle, coalesce(sum(cr.montant), 0) as corrige
          from reglements r left join corrections_reglement cr on cr.reglement_id = r.id
          where r.somme_due_id = s.id group by r.id
        ) reg on true
      where s.id = any($1::uuid[])
    ), changees as (
      update sommes_dues s set statut = a.statut from attendues a where s.id = a.id and a.statut <> a.precedent
      returning s.id, a.precedent, s.statut, s.montant, s.devise
    ), historique as (
      insert into sommes_dues_etats (somme_due_id, precedent, statut, motif, recours_id, auteur_id)
      select id, precedent, statut, $2, $3, $4 from changees
    ) select * from changees`, [verrouillees.map((s) => s.id), motif, recoursId, acteurId]);
  for (const s of changees) {
    if (s.statut === 'suspendu') await tracerSomme(c, 'somme.suspendue', s, acteurId);
    else if (s.statut === 'annule') await tracerSomme(c, 'somme.annulee', s, acteurId);
    else if (s.precedent === 'suspendu') await tracerSomme(c, 'somme.reactivee', s, acteurId);
  }
}

async function tracerSomme(c: Client, action: string, somme: { id: string; montant: number; devise: string }, acteurId: string | null) {
  if (!acteurId) return; // l'audit suit les personnes ; un changement du moteur reste dans l'historique de la somme
  const { rows: [camp] } = await c.query(`select ca.espace_id, ca.titre from sommes_dues s
    join elements e on e.id = s.element_id join campagnes ca on ca.id = e.campagne_id where s.id = $1`, [somme.id]);
  await tracer(c, { espaceId: camp.espace_id, acteurId, action, ressource: `somme:${somme.id}`,
    details: { campagne: camp.titre, montant: somme.montant, devise: somme.devise } });
}
