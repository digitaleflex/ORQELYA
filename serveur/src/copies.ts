// Copie de secours des voix, chiffrée avant l'envoi, vers un stockage compatible S3 hors du serveur.
// L'hébergeur sauvegarde la base mais pas les fichiers : sans cette copie, un disque perdu emporte les voix.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import type { Base } from './base.ts';
import type { Config } from './config.ts';
import type { StockageVoix } from './voix.ts';

export type Copies = {
  envoyer(nom: string, octets: Buffer): Promise<void>;
  recuperer(nom: string): Promise<Buffer>;
  supprimer(nom: string): Promise<void>;
};
type Outils = { base: Base; voix: StockageVoix; copies: Copies | null };

export function creerCopies(config: Config): Copies | null {
  const c = config.copie;
  if (!c) return null;
  const s3 = new AwsClient({ accessKeyId: c.cleId, secretAccessKey: c.cleSecrete, region: c.region, service: 's3', retries: 2 });
  const cle = scryptSync(c.motDeChiffrement, 'orqelya-voix-1', 32);
  const demander = async (nom: string, init: RequestInit, acceptes: number[]) => {
    const r = await s3.fetch(`${c.url}/voix/${nom}`, { ...init, signal: AbortSignal.timeout(30_000) });
    if (!acceptes.includes(r.status)) throw new Error(`Copie de secours : réponse ${r.status} pour ${init.method}.`);
    return Buffer.from(await r.arrayBuffer());
  };
  return {
    async envoyer(nom, octets) {
      const iv = randomBytes(12);
      const chiffre = createCipheriv('aes-256-gcm', cle, iv).setAAD(Buffer.from(nom));
      const donnees = Buffer.concat([chiffre.update(octets), chiffre.final()]);
      await demander(nom, { method: 'PUT', body: Buffer.concat([iv, chiffre.getAuthTag(), donnees]) }, [200]);
    },
    async recuperer(nom) {
      const o = await demander(nom, { method: 'GET' }, [200]);
      const clair = createDecipheriv('aes-256-gcm', cle, o.subarray(0, 12)).setAAD(Buffer.from(nom)).setAuthTag(o.subarray(12, 28));
      return Buffer.concat([clair.update(o.subarray(28)), clair.final()]);
    },
    async supprimer(nom) { await demander(nom, { method: 'DELETE' }, [200, 204, 404]); },
  };
}

/** Efface les voix retirées, copie comprise. Un échec laisse la ligne à traiter : il est donc toujours repris. */
export async function effacerVoixRetirees({ base, voix, copies }: Outils) {
  const { rows } = await base.query(`select r.id, r.fichier, r.copie_le
    from revisions r join elements e on e.id = r.element_id
    where e.retire_le is not null and r.fichier_efface_le is null`);
  let oubliees = 0;
  for (const { id, fichier, copie_le: copie } of rows) {
    await voix.supprimer(fichier);
    if (copie && !copies) { oubliees += 1; continue; }
    if (copie) await copies!.supprimer(fichier);
    await base.query('update revisions set fichier_efface_le = now() where id = $1', [id]);
    await base.query('update elements set fichier_efface_le = now() where revision_courante_id = $1', [id]);
  }
  if (oubliees) throw new Error(`${oubliees} voix retirées ont encore une copie de secours, mais les réglages COPIE_S3 manquent.`);
  return rows.length;
}

export async function copierVoix({ base, voix, copies }: Outils) {
  if (!copies) return 0;
  const { rows } = await base.query(`select r.id, r.fichier from revisions r join elements e on e.id = r.element_id
    where r.copie_le is null and e.retire_le is null and r.fichier_efface_le is null
    order by r.soumise_le limit 500`);
  let faites = 0;
  for (const { id, fichier } of rows) {
    if (!await voix.existe(fichier)) continue; // retirée entre-temps, ou manquante et déjà signalée
    await copies.envoyer(fichier, await voix.lire(fichier));
    const { rowCount } = await base.query(`update revisions r set copie_le = now() from elements e
      where r.id = $1 and e.id = r.element_id and e.retire_le is null`, [id]);
    if (rowCount) {
      await base.query('update elements set copie_le = now() where revision_courante_id = $1', [id]);
      faites += 1;
    } else {
      // accord retiré pendant l'envoi : à effacer au prochain passage
      await base.query('update revisions set copie_le = now() where id = $1', [id]);
      await base.query('update elements set copie_le = now(), fichier_efface_le = null where revision_courante_id = $1', [id]);
    }
  }
  return faites;
}

/** Au démarrage : remet les fichiers absents du disque à partir de leur copie. */
export async function retrouverVoix({ base, voix, copies }: Outils) {
  const { rows } = await base.query(`select r.fichier, r.sha256, r.copie_le
    from revisions r join elements e on e.id = r.element_id
    where e.retire_le is null and r.fichier_efface_le is null`);
  const bilan = { retrouvees: 0, perdues: 0 };
  for (const { fichier, sha256, copie_le: copie } of rows) {
    if (await voix.existe(fichier)) continue;
    try {
      if (!copie || !copies) throw new Error('pas de copie');
      const octets = await copies.recuperer(fichier);
      if (createHash('sha256').update(octets).digest('hex') !== sha256) throw new Error('copie altérée');
      await voix.ecrire(fichier, octets);
      bilan.retrouvees += 1;
    } catch { bilan.perdues += 1; }
  }
  return bilan;
}
