// Les recours ouverts suspendent la somme et gardent le son : on les ferme dès qu'ils n'ont plus d'objet.
import { libererAffectations } from './affectation.ts';
import type { Client } from './base.ts';
import { actualiserSommes, type Cause } from './sommes.ts';

export const RECOURS_OUVERT = "statut in ('soumis', 'en_examen')";
export const MOTIF_SANS_OBJET = 'Sans objet';
export const MOTIF_RETRAIT = 'Retrait de l\'accord';
export const MOTIF_SON_PERDU = 'Le son n\'est plus disponible';

type Phrase = { campagneId: string; tacheId: string; contributeurId: string };
const MEME_PHRASE = 'e.campagne_id = $1 and e.tache_id = $2 and e.contributeur_id = $3';

/**
 * Verrou commun à l'envoi, à la correction, au recours et au retrait : pour une personne et une campagne, un seul passe à la fois.
 * Il se prend avant celui de la voix, toujours dans cet ordre.
 */
export async function verrouillerAccords(c: Client, campagneId: string, contributeurId: string): Promise<{ id: string; texte: string }[]> {
  return (await c.query(`select id, texte from accords
    where campagne_id = $1 and contributeur_id = $2 and retire_le is null order by id for update`, [campagneId, contributeurId])).rows;
}

/** Tant qu'un recours est ouvert sur une prise, la phrase ne se réenregistre pas : le reviewer écoute la voix contestée. */
export async function recoursOuvertSur(c: Client, { campagneId, tacheId, contributeurId }: Phrase) {
  return Boolean((await c.query(`select 1 from recours rc join elements e on e.id = rc.element_id
    where ${MEME_PHRASE} and rc.${RECOURS_OUVERT}`, [campagneId, tacheId, contributeurId])).rowCount);
}

/** Une autre voix de la même phrase est acceptée, en vérification ou en recours : elle a pris la place de celle-ci. */
export async function remplaceeParUneAutre(c: Client, { campagneId, tacheId, contributeurId }: Phrase, elementId: string) {
  return Boolean((await c.query(`select 1 from elements e
    where ${MEME_PHRASE} and e.id <> $4 and e.retire_le is null and (e.statut in ('envoye', 'accepte')
      or exists (select 1 from recours rc where rc.element_id = e.id and rc.${RECOURS_OUVERT}))`,
  [campagneId, tacheId, contributeurId, elementId])).rowCount);
}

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
