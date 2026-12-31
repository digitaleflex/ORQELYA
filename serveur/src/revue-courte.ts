// Mode sans conservation (CONSERVER_VOIX=non) : une voix ne reste que le temps de la revue.
import { transaction, type Base } from './base.ts';
import type { Copies } from './copies.ts';
import type { StockageVoix } from './voix.ts';

export const DELAI_ANNULATION = '1 hour'; // le temps de corriger une décision
export const DELAI_REVUE = '7 days';
export const MOTIF_EXPIRE = 'Voix effacée avant la revue, à enregistrer de nouveau';

export async function terminerRevues({ base, voix, copies }: { base: Base; voix: StockageVoix; copies: Copies | null }) {
  const bilan = { effacees: 0, expirees: 0 };
  const { rows } = await base.query(`select r.id, r.element_id, r.fichier, r.statut, r.copie_le as copie, r.est_courante,
      case when r.statut = 'envoye' then r.soumise_le < now() - $1::interval else r.decide_le < now() - $2::interval end as echue
    from revisions r join elements e on e.id = r.element_id
    where r.fichier_efface_le is null and e.retire_le is null`, [DELAI_REVUE, DELAI_ANNULATION]);
  for (const { id, element_id: elementId, fichier, statut, copie, est_courante: courante, echue } of rows) {
    // Sans volume, une mise à jour emporte les voix. Une phrase pas encore revue est alors proposée de nouveau.
    if (!echue && await voix.existe(fichier)) continue;
    const fait = await transaction(base, async (c) => {
      const { rows: [verrou] } = await c.query(`select r.id, r.est_courante from revisions r join elements e on e.id = r.element_id
        where r.id = $1 and r.statut = $2 and r.fichier_efface_le is null and e.retire_le is null for update of r`, [id, statut]);
      if (!verrou) return false; // décision, annulation, correction ou retrait entre-temps : revu au prochain passage
      await voix.supprimer(fichier);
      if (copie && copies) await copies.supprimer(fichier);
      await c.query('update revisions set fichier_efface_le = now() where id = $1', [id]);
      if (verrou.est_courante) await c.query('update elements set fichier_efface_le = now() where revision_courante_id = $1', [id]);
      if (statut === 'envoye') {
        await c.query("update revisions set statut = 'rejete', motif = $2, decide_le = now() where id = $1", [id, MOTIF_EXPIRE]);
        if (verrou.est_courante) await c.query("update elements set statut = 'rejete', motif = $2, decide_le = now() where revision_courante_id = $1", [id, MOTIF_EXPIRE]);
        await c.query("insert into decisions (element_id, revision_id, auteur_id, resultat, motif) values ($1, $2, null, 'rejete', $3)", [elementId, id, MOTIF_EXPIRE]);
      }
      return true;
    });
    if (fait) bilan[statut === 'envoye' ? 'expirees' : 'effacees'] += 1;
  }
  if (bilan.effacees || bilan.expirees) await base.query("select nextval('revision')");
  return bilan;
}
