// Mode sans conservation (CONSERVER_VOIX=non) : une voix ne reste que le temps de la revue.
import { transaction, type Base } from './base.ts';
import type { Copies } from './copies.ts';
import { rejeterParLeMoteur } from './decisions.ts';
import { fermerRecours, RECOURS_OUVERT } from './recours.ts';
import type { StockageVoix } from './voix.ts';

export const DELAI_ANNULATION = '1 hour'; // le temps de corriger une décision
export const DELAI_REVUE = '7 days';
export const MOTIF_SON_PERDU = 'Le son n\'est plus disponible';
export const MOTIF_EXPIRE = 'Voix effacée avant la revue, à enregistrer de nouveau';

export async function terminerRevues({ base, voix, copies }: { base: Base; voix: StockageVoix; copies: Copies | null }) {
  const bilan = { effacees: 0, expirees: 0 };
  const { rows } = await base.query(`select r.id, r.element_id, r.fichier, r.statut, r.copie_le as copie,
      case when r.id in (select revision_id from recours where ${RECOURS_OUVERT}) then false when r.statut = 'envoye' then r.soumise_le < now() - $1::interval else r.decide_le < now() - $2::interval end as echue
    from revisions r join elements e on e.id = r.element_id
    where r.fichier_efface_le is null and e.retire_le is null`, [DELAI_REVUE, DELAI_ANNULATION]);
  for (const { id, element_id: elementId, fichier, statut, copie, echue } of rows) {
    // Sans volume, une mise à jour emporte les voix. Une phrase pas encore revue est alors proposée de nouveau.
    const present = await voix.existe(fichier);
    if (!echue && present) continue; // un recours ouvert garde le son jusqu'à sa décision
    const fait = await transaction(base, async (c) => {
      const { rows: [verrou] } = await c.query(`select r.id, r.est_courante from revisions r join elements e on e.id = r.element_id
        where r.id = $1 and r.statut = $2 and r.fichier_efface_le is null and e.retire_le is null for update of e, r`, [id, statut]);
      if (!verrou) return false; // décision, annulation, correction ou retrait entre-temps : revu au prochain passage
      if (present && (await c.query(`select 1 from recours where revision_id = $1 and ${RECOURS_OUVERT}`, [id])).rowCount) return false;
      await fermerRecours(c, [elementId], { motif: MOTIF_SON_PERDU, acteurId: null });
      await voix.supprimer(fichier);
      if (copie && copies) await copies.supprimer(fichier);
      await c.query('update revisions set fichier_efface_le = now() where id = $1', [id]);
      if (verrou.est_courante) await c.query('update elements set fichier_efface_le = now() where revision_courante_id = $1', [id]);
      if (statut === 'envoye') await rejeterParLeMoteur(c, { elementId, revisionId: id, motif: MOTIF_EXPIRE });
      return true;
    });
    if (fait) bilan[statut === 'envoye' ? 'expirees' : 'effacees'] += 1;
  }
  if (bilan.effacees || bilan.expirees) await base.query("select nextval('revision')");
  return bilan;
}
