// Les recours ouverts suspendent la somme et gardent le son : on les ferme dès qu'ils n'ont plus d'objet.
import { libererAffectations } from './affectation.ts';
import type { Client } from './base.ts';
import { actualiserSommes, type Cause } from './sommes.ts';

export const RECOURS_OUVERT = "statut in ('soumis', 'en_examen')";
export const MOTIF_SANS_OBJET = 'Sans objet';
export const MOTIF_RETRAIT = 'Retrait de l\'accord';

/**
 * Ferme sans décision les recours ouverts de ces éléments : la voix est retirée, ou son fichier a disparu.
 * Le reviewer affecté est libéré par la même occasion et la somme due est recalculée depuis les faits.
 */
export async function fermerRecours(c: Client, elements: string[], { motif, acteurId }: Cause) {
  const { rows } = await c.query(`select id, affectation_id from recours
    where element_id = any($1::uuid[]) and ${RECOURS_OUVERT} order by id for update`, [elements]);
  if (!rows.length) return;
  const affectations = rows.map((r) => r.affectation_id).filter(Boolean);
  if (affectations.length) await libererAffectations(c, { ids: affectations }, { motif, acteurId });
  await c.query(`with avant as (
      select id, statut from recours
      where id = any($1::uuid[]) and ${RECOURS_OUVERT} order by id for update
    ), fermes as (
      update recours rc set statut = 'irrecevable', motif_decision = $2
      from avant a where rc.id = a.id returning rc.id, a.statut as precedent
    ) insert into recours_etats (recours_id, precedent, statut, motif, auteur_id)
      select id, precedent, 'irrecevable', $2, $3 from fermes`, [rows.map((r) => r.id), motif, acteurId]);
  await actualiserSommes(c, { elements }, { motif, acteurId });
}
