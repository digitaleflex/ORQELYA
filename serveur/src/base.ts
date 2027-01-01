// Connexion à PostgreSQL, transactions et migrations.
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

export type Base = pg.Pool;
export type Client = pg.PoolClient;

export const ouvrirBase = (url: string): Base => {
  const base = new pg.Pool({ connectionString: url, max: 10 });
  base.on('error', (e) => console.error('Connexion PostgreSQL perdue :', e.message)); // le pool en rouvrira une
  return base;
};

const ESSAIS = 3;

/** Joue l'action en entier ou pas du tout. Si deux transactions se bloquent, PostgreSQL en arrête une : elle est rejouée. */
export async function transaction<T>(base: Base, action: (c: Client) => Promise<T>): Promise<T> {
  for (let essai = 1; ; essai += 1) {
    try { return await jouer(base, action); }
    catch (e: any) { if (e.code !== '40P01' || essai === ESSAIS) throw e; }
  }
}

async function jouer<T>(base: Base, action: (c: Client) => Promise<T>): Promise<T> {
  const c = await base.connect();
  try {
    await c.query('begin');
    const resultat = await action(c);
    await c.query('commit');
    return resultat;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}

/** Joue les fichiers SQL numérotés qui ne l'ont pas encore été. Tout passe, ou rien. */
export async function migrer(base: Base): Promise<string[]> {
  const dossier = new URL('../migrations/', import.meta.url);
  const fichiers = (await readdir(dossier)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  return transaction(base, async (c) => {
    await c.query('select pg_advisory_xact_lock(7203114)'); // deux démarrages en même temps ne se gênent pas
    await c.query('create table if not exists migrations (nom text primary key, jouee_le timestamptz not null default now())');
    const faites = new Set((await c.query('select nom from migrations')).rows.map((l) => l.nom));
    const nouvelles = fichiers.filter((f) => !faites.has(f));
    for (const nom of nouvelles) {
      await c.query(await readFile(new URL(nom, dossier), 'utf8'));
      await c.query('insert into migrations (nom) values ($1)', [nom]);
    }
    return nouvelles;
  });
}

/** La base gérée peut démarrer après l'application : on lui laisse une trentaine de secondes. */
export async function attendreBase(base: Base, essais = 15) {
  for (let i = 1; ; i += 1) {
    try { await base.query('select 1'); return; } catch (e: any) {
      const passager = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', '57P03'].includes(e.code);
      if (!passager || i >= essais) throw new Error(`Base de données inaccessible (${e.code || e.message}). Vérifiez DATABASE_URL.`);
      await new Promise((ok) => { setTimeout(ok, 2000); });
    }
  }
}
