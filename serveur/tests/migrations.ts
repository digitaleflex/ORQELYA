// Liste et rejeu des migrations : ajouter un fichier SQL ne demande de changer aucun nombre dans les tests.
import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';

const DOSSIER = new URL('../migrations/', import.meta.url);
const noms = (await readdir(DOSSIER)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();

/** Les migrations à partir de ce numéro, dans l'ordre. Sans numéro : toutes. */
export const migrationsDepuis = (numero = '000') => noms.filter((f) => f >= numero);

/** Met une base vide dans l'état d'avant ce numéro, comme un serveur pas encore mis à jour. */
export async function migrerAvant(base: pg.Pool | pg.Client, numero: string) {
  await base.query('create table migrations (nom text primary key, jouee_le timestamptz not null default now())');
  for (const nom of noms.filter((f) => f < numero)) {
    await base.query(await readFile(new URL(nom, DOSSIER), 'utf8'));
    await base.query('insert into migrations (nom) values ($1)', [nom]);
  }
}
