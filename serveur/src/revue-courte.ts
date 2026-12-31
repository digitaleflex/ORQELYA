// Mode sans conservation (CONSERVER_VOIX=non) : une voix ne reste que le temps de la revue.
import { transaction, type Base } from './base.ts';
import type { Copies } from './copies.ts';
import type { StockageVoix } from './voix.ts';

export const DELAI_ANNULATION = '1 hour'; // le temps de corriger une décision
export const DELAI_REVUE = '7 days';
export const MOTIF_EXPIRE = 'Voix effacée avant la revue, à enregistrer de nouveau';

export async function terminerRevues({ base, voix, copies }: { base: Base; voix: StockageVoix; copies: Copies | null }) {
  const bilan = { effacees: 0, expirees: 0 };
  const { rows } = await base.query(`select id, fichier, statut, copie_le as copie,
      case when statut = 'envoye' then cree_le < now() - $1::interval else decide_le < now() - $2::interval end as echue
    from elements where fichier_efface_le is null and retire_le is null`, [DELAI_REVUE, DELAI_ANNULATION]);
  for (const { id, fichier, statut, copie, echue } of rows) {
    // Sans volume, une mise à jour emporte les voix. Une phrase pas encore revue est alors proposée de nouveau.
    if (!echue && await voix.existe(fichier)) continue;
    const fait = await transaction(base, async (c) => {
      const { rowCount } = await c.query('select 1 from elements where id = $1 and statut = $2 and retire_le is null and fichier_efface_le is null for update', [id, statut]);
      if (!rowCount) return false; // décision, annulation ou retrait entre-temps : revu au prochain passage
      await voix.supprimer(fichier);
      if (copie && copies) await copies.supprimer(fichier);
      await c.query('update elements set fichier_efface_le = now() where id = $1', [id]);
      if (statut === 'envoye') {
        await c.query("update elements set statut = 'rejete', motif = $2, decide_le = now() where id = $1", [id, MOTIF_EXPIRE]);
        await c.query("insert into decisions (element_id, auteur_id, resultat, motif) values ($1, null, 'rejete', $2)", [id, MOTIF_EXPIRE]);
      }
      return true;
    });
    if (fait) bilan[statut === 'envoye' ? 'expirees' : 'effacees'] += 1;
  }
  if (bilan.effacees || bilan.expirees) await base.query("select nextval('revision')");
  return bilan;
}
