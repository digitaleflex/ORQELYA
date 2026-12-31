// Contrôles du son mesurés sur le serveur avec FFmpeg (#27).
// L'analyse tourne en arrière-plan dans pg-boss : l'envoi n'attend jamais FFmpeg.
// Chaque résultat garde la version des contrôles utilisée ; relancer ajoute un résultat sans effacer l'ancien.
// Un fichier illisible est refusé par le moteur ; une voix lisible n'est jamais acceptée ou rejetée par un contrôle.
import { spawn } from 'node:child_process';
import { PgBoss, type Job } from 'pg-boss';
import { transaction, type Base } from './base.ts';
import type { Config } from './config.ts';
import type { StockageVoix } from './voix.ts';

export const VERSION_CONTROLES = '1';
export const QUEUE_CONTROLES = 'controles-audio';
export const DELAI_ANALYSE_MS = 30_000;
export const MOTIF_ILLISIBLE = 'Fichier audio illisible : le serveur ne peut pas lire ce son. Enregistrez-le de nouveau.';

/** Seuils de la version 1 des contrôles, repris dans versions_controles_audio (migration 010). */
export const SEUILS_CONTROLES = {
  dureeMinMs: 700,
  dureeMaxMs: 21000,
  ecartDureeMs: 500,
  ecartDureeRatio: 0.2,
  silenceSeuilDb: -35,
  silenceMinMs: 300,
  silenceAlerteMs: 1500,
  silenceAlerteRatio: 0.3,
  volumeFaibleDb: -35,
  saturationDb: -0.1,
} as const;

export type AlerteControle = 'duree_hors_limites' | 'duree_ecart' | 'silence' | 'volume_faible' | 'saturation';

export type MesureSonore = {
  dureeMs: number;
  silenceMs: number;
  silenceMaxMs: number;
  volumeDb: number;
  creteDb: number;
  sature: boolean;
  alertes: AlerteControle[];
};

export type ResultatControle =
  | { statut: 'termine'; mesure: MesureSonore }
  | { statut: 'illisible' | 'echec'; motif: string };

export type Controles = {
  planifier(revisionId: string, demandeePar?: string | null): Promise<string | null>;
  demarrer(): Promise<void>;
  arreter(): Promise<void>;
};

type OptionsControles = {
  base: Base;
  config: Config;
  voix: StockageVoix;
  /** Nom de la file pg-boss (surchargé dans les tests). */
  file?: string;
  /** Faux pour un producteur seul, sans travailleur. */
  travailleur?: boolean;
  journal?: (message: string) => void;
};

type DonneesTache = { revisionId: string; demandeePar?: string | null };

type SortieFfmpeg = { statut: 'brut'; code: number | null; signal: string | null; fini: boolean; stdout: string; stderr: string }
  | { statut: 'echec'; motif: string };

const nombre = (texte: string | undefined) => {
  if (!texte) return null;
  if (/^-?inf$/i.test(texte)) return -120;
  const n = Number(texte);
  return Number.isFinite(n) ? n : null;
};

/** Lit la sortie de FFmpeg : durée décodée, volume RMS et crête, silences. */
export function lireMesure(sortie: { code: number | null; signal: string | null; fini: boolean; stdout: string; stderr: string }, dureeDeclareeMs: number | null): ResultatControle {
  if (!sortie.fini) return { statut: 'echec', motif: 'L\'analyse du son a pris trop de temps. Réessayez plus tard.' };
  if (sortie.code !== 0 || sortie.signal) return { statut: 'illisible', motif: MOTIF_ILLISIBLE };
  if (!/progress=end/.test(sortie.stdout)) return { statut: 'illisible', motif: MOTIF_ILLISIBLE };
  const temps = [...sortie.stdout.matchAll(/out_time_us=(\d+)/g)].map((m) => Number(m[1]));
  const dureeMs = Math.round((temps.at(-1) ?? 0) / 1000);
  const cretes = [...sortie.stderr.matchAll(/Peak level dB: (-?[\d.]+|-?inf)/gi)].map((m) => nombre(m[1]));
  const volumes = [...sortie.stderr.matchAll(/RMS level dB: (-?[\d.]+|-?inf)/gi)].map((m) => nombre(m[1]));
  const echantillons = [...sortie.stderr.matchAll(/Number of samples: (\d+)/g)].map((m) => Number(m[1])).at(-1);
  const creteDb = cretes.at(-1) ?? null;
  const volumeDb = volumes.at(-1) ?? null;
  if (!dureeMs || !echantillons || creteDb === null || volumeDb === null) {
    return { statut: 'illisible', motif: MOTIF_ILLISIBLE };
  }
  const dureeSec = dureeMs / 1000;
  let silenceMs = 0;
  let silenceMaxMs = 0;
  const durees = [...sortie.stderr.matchAll(/silence_duration: ([\d.]+)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  for (const d of durees) {
    silenceMs += d * 1000;
    silenceMaxMs = Math.max(silenceMaxMs, d * 1000);
  }
  const debuts = [...sortie.stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1])).filter(Number.isFinite);
  if (debuts.length > durees.length) {
    const reste = Math.max(0, dureeSec - debuts.at(-1)!);
    silenceMs += reste * 1000;
    silenceMaxMs = Math.max(silenceMaxMs, reste * 1000);
  }
  silenceMs = Math.min(Math.round(silenceMs), dureeMs);
  silenceMaxMs = Math.min(Math.round(silenceMaxMs), dureeMs);

  const alertes: AlerteControle[] = [];
  if (dureeMs < SEUILS_CONTROLES.dureeMinMs || dureeMs > SEUILS_CONTROLES.dureeMaxMs) alertes.push('duree_hors_limites');
  if (dureeDeclareeMs !== null && Math.abs(dureeMs - dureeDeclareeMs) > Math.max(SEUILS_CONTROLES.ecartDureeMs, dureeDeclareeMs * SEUILS_CONTROLES.ecartDureeRatio)) {
    alertes.push('duree_ecart');
  }
  if (silenceMaxMs >= SEUILS_CONTROLES.silenceAlerteMs || silenceMs / dureeMs >= SEUILS_CONTROLES.silenceAlerteRatio) alertes.push('silence');
  if (volumeDb <= SEUILS_CONTROLES.volumeFaibleDb) alertes.push('volume_faible');
  if (creteDb >= SEUILS_CONTROLES.saturationDb) alertes.push('saturation');

  return {
    statut: 'termine',
    mesure: {
      dureeMs,
      silenceMs,
      silenceMaxMs,
      volumeDb: Math.round(volumeDb * 100) / 100,
      creteDb: Math.round(creteDb * 100) / 100,
      sature: creteDb >= SEUILS_CONTROLES.saturationDb,
      alertes,
    },
  };
}

/** Lance FFmpeg une seule fois sur le fichier reçu par l'entrée standard. */
function executerBrut(octets: Buffer): Promise<SortieFfmpeg> {
  return new Promise((resolve) => {
    let enfant: ReturnType<typeof spawn>;
    try {
      enfant = spawn('ffmpeg', [
        '-hide_banner', '-nostdin', '-nostats', '-filter_threads', '1',
        '-i', 'pipe:0', '-map', '0:a:0',
        '-af', `silencedetect=noise=${SEUILS_CONTROLES.silenceSeuilDb}dB:d=${SEUILS_CONTROLES.silenceMinMs / 1000},astats=metadata=0:reset=0`,
        '-threads', '1', '-f', 'null', '-', '-progress', 'pipe:1',
      ], { stdio: ['pipe', 'pipe', 'pipe'] });
    } catch {
      resolve({ statut: 'echec', motif: 'L\'analyse du son n\'est pas disponible sur le serveur.' });
      return;
    }
    let stdout = '';
    let stderr = '';
    let tropLong = false;
    let termine = false;
    let indisponible = false;
    const minuterie = setTimeout(() => { tropLong = true; enfant.kill('SIGKILL'); }, DELAI_ANALYSE_MS);
    const capter = (texte: string, morceau: Buffer, limite: number) => (texte.length >= limite ? texte : texte + morceau.toString('utf8').slice(0, limite - texte.length));
    enfant.stdout?.on('data', (m: Buffer) => { stdout = capter(stdout, m, 64_000); });
    enfant.stderr?.on('data', (m: Buffer) => { stderr = capter(stderr, m, 512_000); });
    enfant.stdin?.on('error', () => {}); // le tuyau se ferme si FFmpeg refuse le fichier avant la fin
    const finir = (code: number | null, signal: string | null) => {
      if (termine) return;
      termine = true;
      clearTimeout(minuterie);
      if (indisponible || signal === 'ENOENT') resolve({ statut: 'echec', motif: 'L\'analyse du son n\'est pas disponible sur le serveur.' });
      else resolve({ statut: 'brut', code, signal, fini: !tropLong, stdout, stderr });
    };
    enfant.on('error', (e: any) => {
      if (e?.code === 'ENOENT') indisponible = true;
      finir(null, 'ENOENT');
    });
    enfant.on('close', (code, signal) => finir(code, signal));
    enfant.stdin?.end(octets);
  });
}

async function analyser(octets: Buffer, dureeDeclareeMs: number | null): Promise<ResultatControle> {
  const sortie = await executerBrut(octets);
  if (sortie.statut === 'echec') return sortie;
  return lireMesure(sortie, dureeDeclareeMs);
}

export function creerControles({ base, config, voix, file = QUEUE_CONTROLES, travailleur = true, journal = () => {} }: OptionsControles): Controles {
  let boss: PgBoss | null = null;
  let demarrage: Promise<void> | null = null;

  const envoyer = (revisionId: string, demandeePar: string | null | undefined, instance: PgBoss) =>
    instance.send(file, { revisionId, demandeePar: demandeePar ?? null }, { retryLimit: 3, retryDelay: 2, expireInSeconds: 120 });

  async function traiter(job: Job<DonneesTache>) {
    const revisionId = job.data?.revisionId;
    if (!revisionId) return;
    const deja = await base.query('select 1 from controles_audio where tache_id = $1', [job.id]);
    if (deja.rowCount) return; // essai déjà enregistré : une reprise ne crée pas de doublon
    const { rows: [r] } = await base.query(`select r.id, r.element_id, r.fichier, r.duree_ms, r.fichier_efface_le, r.statut,
        r.est_courante, e.retire_le, e.revision_courante_id
      from revisions r join elements e on e.id = r.element_id where r.id = $1`, [revisionId]);
    if (!r) return;

    let resultat: ResultatControle;
    if (r.fichier_efface_le || r.retire_le) {
      resultat = { statut: 'echec', motif: 'La voix n\'est plus disponible sur le serveur.' };
    } else {
      try {
        if (!(await voix.existe(r.fichier))) throw new Error('absent');
        const octets = await voix.lire(r.fichier);
        resultat = await analyser(octets, r.duree_ms);
      } catch {
        resultat = { statut: 'echec', motif: 'Fichier audio introuvable sur le serveur.' };
      }
    }

    const insere = await transaction(base, async (c) => {
      const valeurs = resultat.statut === 'termine'
        ? [resultat.mesure.dureeMs, resultat.mesure.silenceMs, resultat.mesure.silenceMaxMs, resultat.mesure.volumeDb,
          resultat.mesure.creteDb, resultat.mesure.sature, JSON.stringify(resultat.mesure.alertes), null]
        : [null, null, null, null, null, null, '[]', resultat.motif];
      const { rowCount } = await c.query(`insert into controles_audio (revision_id, version_controles, statut, duree_ms, silence_ms,
          silence_max_ms, volume_db, crete_db, sature, alertes, motif, tache_id, demandee_par)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) on conflict (tache_id) do nothing`,
      [revisionId, VERSION_CONTROLES, resultat.statut, ...valeurs, job.id, job.data.demandeePar ?? null]);
      if (!rowCount) return false;
      // Seul un fichier illisible est refusé par le moteur. Une voix lisible reste à juger par le reviewer.
      if (resultat.statut === 'illisible') {
        const { rows: [v] } = await c.query(`select r.id, r.element_id, r.statut, r.est_courante, r.fichier_efface_le,
            e.retire_le, e.revision_courante_id
          from revisions r join elements e on e.id = r.element_id where r.id = $1 for update of r, e`, [revisionId]);
        if (v && v.statut === 'envoye' && v.est_courante && !v.fichier_efface_le && !v.retire_le && v.revision_courante_id === v.id) {
          await c.query("update revisions set statut = 'rejete', motif = $2, decide_le = now() where id = $1", [revisionId, resultat.motif]);
          await c.query("update elements set statut = 'rejete', motif = $2, decide_le = now() where id = $1", [v.element_id, resultat.motif]);
          await c.query("insert into decisions (element_id, revision_id, auteur_id, resultat, motif) values ($1, $2, null, 'rejete', $3)",
            [v.element_id, revisionId, resultat.motif]);
        }
      }
      await c.query("select nextval('revision')");
      return true;
    });
    if (insere) journal(`Contrôle du son ${resultat.statut} pour la révision ${revisionId}.`);
  }

  async function reprendre(instance: PgBoss) {
    // La file pg-boss reprend elle-même les tâches interrompues. On remet aussi en file les voix
    // actives qu'un arrêt brutal aurait laissées sans aucun résultat de contrôle.
    const { rows } = await base.query(`select r.id, r.soumise_par as "demandeePar"
      from revisions r join elements e on e.id = r.element_id
      where r.fichier_efface_le is null and e.retire_le is null
        and not exists (select 1 from controles_audio c where c.revision_id = r.id)
        and not exists (select 1 from pgboss.job j where j.name = $1 and j.data->>'revisionId' = r.id::text
          and j.state in ('created', 'retry', 'active'))
      order by r.soumise_le limit 1000`, [file]);
    for (const r of rows) await envoyer(r.id, r.demandeePar, instance);
  }

  return {
    async planifier(revisionId, demandeePar) {
      if (!boss) return null; // l'envoi n'attend jamais la file ; le démarrage suivant reprend la voix
      return envoyer(revisionId, demandeePar, boss);
    },
    async demarrer() {
      if (demarrage) return demarrage;
      demarrage = (async () => {
        const instance = new PgBoss({
          connectionString: config.baseDeDonnees,
          max: 2,
          application_name: 'orqelya-controles',
          supervise: travailleur,
          schedule: false,
          migrate: true,
          createSchema: true,
        });
        instance.on('error', (e: any) => journal(`File des contrôles : ${e?.message ?? e}`));
        await instance.start();
        // La file garde les tâches en base : un redémarrage les reprend.
        await instance.createQueue(file, { expireInSeconds: 120, retryLimit: 3, retryDelay: 2 });
        if (travailleur) {
          await instance.work<DonneesTache>(file, { batchSize: 1, localConcurrency: 1, pollingIntervalSeconds: 1 }, async (jobs) => {
            for (const job of jobs) await traiter(job);
          });
          await reprendre(instance);
        }
        boss = instance;
      })().catch((e) => { demarrage = null; throw e; });
      return demarrage;
    },
    async arreter() {
      const instance = boss;
      boss = null;
      demarrage = null;
      if (instance) await instance.stop({ graceful: true, close: true, timeout: 15_000 });
    },
  };
}
