// Les recours ouverts suspendent la somme et gardent le son : on les ferme dès qu'ils n'ont plus d'objet.
import { libererAffectations } from './affectation.ts';
import type { Client } from './base.ts';
import { actualiserSommes, type Cause } from './sommes.ts';

export const RECOURS_OUVERT = "statut in ('soumis', 'en_examen')";

/** Ferme sans décision les recours ouverts de ces éléments : la voix est retirée, ou son fichier a disparu. */
export async function fermerRecours(c: Client, elements: string[], { motif, acteurId }: Cause) {
  const { rows } = await c.query(`select id, affectation_id from recours where element_id = any($1::uuid[]) and ${RECOURS_OUVERT} order by id for update`, [elements]);
  if (!rows.length) return;
  await libererAffectations(c, { ids: rows.map((r) => r.affectation_id).filter(Boolean) }, { motif, acteurId });
  await c.query(`with fermes as (
      update recours set statut = 'irrecevable', motif_decision = $2 where id = any($1::uuid[]) returning id
    ) insert into recours_etats (recours_id, precedent, statut, motif, auteur_id)
      select id, 'soumis', 'irrecevable', $2, $3 from fermes`, [rows.map((r) => r.id), motif, acteurId]);
  await actualiserSommes(c, { elements }, { motif, acteurId });
}
