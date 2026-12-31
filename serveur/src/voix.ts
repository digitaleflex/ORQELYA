// Stockage des voix. L'interface tient en trois fonctions pour pouvoir passer plus tard à un stockage S3.
import { access, chown, mkdir, open, readdir, readFile, rename, rm, stat, statfs } from 'node:fs/promises';
import { join, parse, resolve } from 'node:path';

export type StockageVoix = {
  ecrire(nom: string, octets: Uint8Array): Promise<void>;
  lire(nom: string): Promise<Buffer>;
  supprimer(nom: string): Promise<void>;
  existe(nom: string): Promise<boolean>;
  /** Octets réellement disponibles pour le compte qui fait tourner l'application. */
  espaceLibre(): Promise<number>;
};

/**
 * Prépare le dossier des voix avant de servir la moindre page.
 * Un volume monté par l'hébergeur appartient souvent à root : on le confie à un compte sans privilège, puis on abandonne root.
 */
export async function preparerDossier(dossier: string, volumeObligatoire: boolean) {
  await mkdir(dossier, { recursive: true });
  if (volumeObligatoire && (await stat(dossier)).dev === (await stat(parse(resolve(dossier)).root)).dev) {
    throw new Error(`${dossier} n'est pas un volume persistant : les voix seraient perdues à la prochaine mise à jour. Ajoutez un volume sur ce chemin.`);
  }
  if (process.getuid?.() !== 0) return;
  const COMPTE = 1000; // l'utilisateur « node » des images officielles
  await chown(dossier, COMPTE, COMPTE);
  for (const nom of await readdir(dossier)) await chown(join(dossier, nom), COMPTE, COMPTE);
  process.setgroups!([]);
  process.setgid!(COMPTE);
  process.setuid!(COMPTE);
}

export async function voixSurDisque(dossier: string): Promise<StockageVoix> {
  await mkdir(dossier, { recursive: true });
  const chemin = (nom: string) => {
    if (!/^[0-9a-f-]{36}\.(webm|m4a|ogg)$/.test(nom)) throw new Error('Nom de fichier audio refusé.');
    return join(dossier, nom);
  };
  return {
    async ecrire(nom, octets) {
      const final = chemin(nom);
      const fichier = await open(`${final}.tmp`, 'wx', 0o600);
      try { await fichier.writeFile(octets); await fichier.sync(); } finally { await fichier.close(); }
      await rename(`${final}.tmp`, final); // jamais de fichier à moitié écrit
    },
    lire: (nom) => readFile(chemin(nom)),
    supprimer: (nom) => rm(chemin(nom), { force: true }),
    existe: (nom) => access(chemin(nom)).then(() => true, () => false),
    espaceLibre: async () => {
      const s = await statfs(dossier);
      return Number(s.bavail) * Number(s.bsize);
    },
  };
}

/** Reconnaît le format par ses premiers octets, sans croire le navigateur. */
export function formatAudio(o: Buffer): { mime: string; ext: string } | null {
  if (o.length < 12) return null;
  if (o.readUInt32BE(0) === 0x1a45dfa3) return { mime: 'audio/webm', ext: 'webm' };
  if (o.toString('latin1', 4, 8) === 'ftyp') return { mime: 'audio/mp4', ext: 'm4a' };
  if (o.toString('latin1', 0, 4) === 'OggS') return { mime: 'audio/ogg', ext: 'ogg' };
  return null;
}
