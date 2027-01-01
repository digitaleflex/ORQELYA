// Aides partagées : une application complète sur une base neuve, avec un responsable, un reviewer et deux contributeurs.
// Demande un PostgreSQL de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { after, before } from 'node:test';
import pg from 'pg';
import { creerApi } from '../src/api.ts';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';
import { creerComptes, preparerPremierResponsable } from '../src/comptes.ts';
import { lireConfig } from '../src/config.ts';
import { creerControles } from '../src/controles.ts';
import { creerCopies } from '../src/copies.ts';
import { voixSurDisque } from '../src/voix.ts';
import { migrationsDepuis } from './migrations.ts';

export const ADRESSE = process.env.BASE_TEST || 'postgres://postgres:test@127.0.0.1:55432/postgres';
export const NOM = `test_${process.pid}`;
export const ORIGINE = 'https://orqelya.test';
export const CODE = 'code-installation-de-test-1234';
export const ACCORD = 'J\'accepte que l\'association Exemple enregistre ma voix pour ce test. Contact : contact@exemple.test.';
export const admin = new pg.Client(ADRESSE);
export let base: Base;
export let dossier: string;
export let dossierAudio: string;
export let app: Awaited<ReturnType<typeof creerApi>>;
export let outils: any;
export let audioNormal: Buffer;
export let audioCorrige: Buffer;
export let audioSilence: Buffer;
export let audioSature: Buffer;
export const coffre = new Map<string, Buffer>();
export const s3 = createServer(async (req, res) => { // un faux stockage S3, le temps du test
  const morceaux = [];
  for await (const m of req) morceaux.push(m);
  const cle = req.url!;
  if (!req.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) return res.writeHead(403).end();
  if (req.method === 'PUT') { coffre.set(cle, Buffer.concat(morceaux)); return res.writeHead(200).end(); }
  if (req.method === 'DELETE') { coffre.delete(cle); return res.writeHead(204).end(); }
  return coffre.has(cle) ? res.writeHead(200).end(coffre.get(cle)) : res.writeHead(404).end();
});

export type Personne = { cookie: string };
export const appelerSur = async (application: typeof app, p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) => {
  const r = await application.inject({ method, url: `/api/${url}`, payload: corps, headers: { origin: ORIGINE, ...(p && { cookie: p.cookie }), ...headers } });
  return { code: r.statusCode, corps: r.headers['content-type']?.startsWith('application/json') ? r.json() : r.rawPayload, cookies: r.cookies, headers: r.headers };
};
export const appeler = (p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
  appelerSur(app, p, method, url, corps, headers);
export const cookie = (r: any): Personne => ({ cookie: r.cookies.map((c: any) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ') });
export const inscrire = async (code: string, nom: string) => {
  const r = await appeler(null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return cookie(r);
};
export const inviter = async (role: string, places = 1) => (await appeler(chef, 'POST', 'invitations', { role, places })).corps.code;
export const webm = (n = 1) => (n === 2 ? audioCorrige : audioNormal);
export const genererAudio = (nom: string, args: string[]) => {
  const chemin = join(dossierAudio, nom);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args, '-c:a', 'libopus', chemin]);
  return readFile(chemin);
};
export const attendreControle = async (revisionId: string, combien = 1, delaiMs = 60_000) => {
  const debut = Date.now();
  for (;;) {
    const { rows } = await base.query('select * from controles_audio where revision_id = $1 order by mesure_le, id', [revisionId]);
    if (rows.length >= combien) return rows;
    if (Date.now() - debut > delaiMs) throw new Error(`Contrôle du son non reçu pour ${revisionId}`);
    await new Promise((ok) => { setTimeout(ok, 100); });
  }
};
export const envoyer = (p: Personne, tache: string, id: string = randomUUID(), corps = webm(), camp = campagne) => appeler(p, 'PUT',
  `elements/${id}?campagne=${camp}&tache=${tache}&dureeMs=1500&cretes=0.1,0.5`, corps, { 'content-type': 'audio/webm' }).then((r) => ({ ...r, id }));
export const corriger = (p: Personne, id: string, revisionId: string, corps = webm(2)) => appeler(p, 'PUT',
  `elements/${id}/revisions/${revisionId}?dureeMs=1600&cretes=0.2,0.4`, corps, { 'content-type': 'audio/webm' });
export const donnees = async (p: Personne) => (await appeler(p, 'GET', 'donnees')).corps;
export const changerEtat = (id: string, etat: string, p: Personne = chef) => appeler(p, 'POST', `campagnes/${id}/etat`, { etat });
export const ouvrir = async (id: string) => {
  assert.equal((await changerEtat(id, 'configured')).code, 200);
  assert.equal((await changerEtat(id, 'open')).code, 200);
};
export const creerCampagne = async (titre: string, phrases = 'Un\nDeux\nTrois', reviewersRequis = 1) => {
  const r = await appeler(chef, 'POST', 'campagnes', { titre, description: 'Pour essayer', langue: 'fon', prix: '150', phrases, textesRelus: false, accordTexte: ACCORD, reviewersRequis });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return r.corps.id;
};
export const affecter = (campagneId: string, reviewerId: string, p: Personne = chef) => appeler(p, 'POST', `campagnes/${campagneId}/reviewers`, { reviewerId });
export const idDe = async (nom: string) => (await donnees(chef)).membres.find((m: any) => m.nom === nom).id;

export type Membre = Personne & { id: string };
let compteur = 0;
const nouveau = async (role: string): Promise<Membre> => {
  compteur += 1;
  const nom = `${role}-${compteur}`;
  return { ...await inscrire(await inviter(role), nom), id: await idDe(nom) };
};
/** Une campagne ouverte avec ses propres membres : chaque test part d'une situation neuve. */
export const scene = async ({ reviewers = 1, requis = 1 } = {}) => {
  const camp = await creerCampagne(`Scène ${compteur}`, undefined, requis);
  await ouvrir(camp);
  const contributeur = await nouveau('contributeur');
  const juges: Membre[] = [];
  for (let i = 0; i < reviewers; i += 1) juges.push(await nouveau('reviewer'));
  const donnerAccord = () => reussir(appeler(contributeur, 'POST', `campagnes/${camp}/accord`));
  const retirerAccord = () => reussir(appeler(contributeur, 'DELETE', `campagnes/${camp}/accord`));
  await donnerAccord();
  const envoyerVoix = async (tache = 't1') => { const r = await envoyer(contributeur, tache, undefined, undefined, camp); assert.equal(r.code, 201); return r.id; };
  const juger = async (id: string, resultat: string, par = juges[0]) => {
    await affecter(camp, par.id);
    return reussir(decider(par, id, resultat));
  };
  return { camp, contributeur, juges, donnerAccord, retirerAccord, envoyerVoix, juger };
};
export const decider = (p: Personne, id: string, resultat: string) =>
  appeler(p, 'POST', `elements/${id}/decision`, { resultat, motif: resultat === 'accepte' ? '' : 'Bruit de fond' });
/** Attend une réponse positive et renvoie son contenu. */
export const reussir = async (demande: ReturnType<typeof appeler>) => {
  const r = await demande;
  assert.ok(r.code < 300, `${r.code} ${JSON.stringify(r.corps)}`);
  return r.corps;
};
/** Attend un refus métier, avec son message. */
export const refuser = async (demande: ReturnType<typeof appeler>, message: RegExp, code = 409) => {
  const r = await demande;
  assert.equal(r.code, code, JSON.stringify(r.corps));
  assert.match(r.corps.message, message);
};
export const contester = async (p: Personne, id: string) => (await reussir(appeler(p, 'POST', `elements/${id}/recours`, { motif: 'Décision à revoir' }))).id;
export const confierRecours = (recours: string, a: Membre) => reussir(appeler(chef, 'POST', `recours/${recours}/affecter`, { reviewerId: a.id }));
export const trancher = (p: Personne, recours: string, resultat: string) =>
  appeler(p, 'POST', `recours/${recours}/decision`, { resultat, motif: 'Après écoute' });
export const etatsSommes = async (elementId: string): Promise<string[]> =>
  (await base.query('select statut from sommes_dues where element_id = $1 order by cree_le', [elementId])).rows.map((s) => s.statut);
export const sommeActive = async (elementId: string): Promise<string> =>
  (await base.query("select id from sommes_dues where element_id = $1 and statut <> 'annule'", [elementId])).rows[0].id;
/** Met une somme seule dans un lot et rend de quoi la payer. */
export const mettreEnLot = async (elementId: string) => {
  const { id: lot } = await reussir(appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [await sommeActive(elementId)] }));
  const { rows: [{ id: item }] } = await base.query('select id from lots_paiement_items where lot_id = $1', [lot]);
  const chemin = `lots/${lot}/items/${item}`;
  return {
    lot, item,
    annuler: () => appeler(chef, 'POST', `lots/${lot}/annuler`),
    annulerItem: () => appeler(chef, 'POST', `${chemin}/annuler`),
    clore: () => appeler(chef, 'POST', `lots/${lot}/clos`),
    tenter: (resultat: string) => appeler(chef, 'POST', `${chemin}/tentatives`, { resultat, preuve: 'Reçu' }),
    rapprocher: (resultat: string) => appeler(chef, 'POST', `${chemin}/rapprochements`, { resultat, preuve: 'Relevé' }),
    regler: () => appeler(chef, 'POST', `${chemin}/reglements`, { reference: 'MM', preuve: 'Reçu' }),
  };
};
export const payer = async (elementId: string): Promise<string> => {
  const lot = await mettreEnLot(elementId);
  await reussir(lot.tenter('reussi'));
  const { id } = await reussir(lot.regler());
  await reussir(lot.clore());
  return id;
};
export const traces = async (action?: string) => (await base.query(
  `select a.acteur_id as "acteurId", m.nom as "acteurNom", a.action, a.ressource, a.resultat, a.details, a.le
   from audit a join membres m on m.id = a.acteur_id ${action ? 'where a.action = $1' : ''} order by a.id`,
  action ? [action] : [])).rows;
export const derniereTrace = async (action: string) => (await traces(action)).at(-1);

export let chef: Personne, juge: Personne, ada: Personne, kofi: Personne, campagne: string, jugeId: string;

before(async () => {
  await admin.connect();
  await admin.query(`create database ${NOM}`);
  await new Promise<void>((ok) => { s3.listen(0, '127.0.0.1', ok); });
  dossier = await mkdtemp(join(tmpdir(), 'orqelya-voix-'));
  dossierAudio = await mkdtemp(join(tmpdir(), 'orqelya-audio-'));
  audioNormal = await genererAudio('normal.webm', ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.5']);
  audioCorrige = await genererAudio('corrige.webm', ['-f', 'lavfi', '-i', 'sine=frequency=550:duration=1.6']);
  audioSilence = await genererAudio('silence.webm', ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=2']);
  audioSature = await genererAudio('sature.webm', ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.5,volume=20']);
  const url = new URL(ADRESSE);
  url.pathname = `/${NOM}`;
  const config = lireConfig({
    URL_PUBLIQUE: ORIGINE, DATABASE_URL: url.href, SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, CODE_INSTALLATION: CODE,
    AFFECTATION_AUTOMATIQUE: 'non', // chaque test choisit ses reviewers ; l'automatique a son propre test
    COPIE_S3_URL: `http://127.0.0.1:${(s3.address() as any).port}/seau`, COPIE_S3_CLE_ID: 'id', COPIE_S3_CLE_SECRETE: 'secret', COPIE_MOT_DE_CHIFFREMENT: 'c'.repeat(40),
  });
  base = ouvrirBase(config.baseDeDonnees);
  assert.deepEqual(await migrer(base), migrationsDepuis());
  assert.equal((await migrer(base)).length, 0, 'une migration ne se joue qu\'une fois');
  const voix = await voixSurDisque(dossier);
  const controles = creerControles({ base, config, voix });
  await controles.demarrer();
  outils = { config, base, comptes: creerComptes(base, config), voix, copies: creerCopies(config), controles };
  app = await creerApi(outils, { limite: 1000 });
  assert.equal(await preparerPremierResponsable(base, config.codeInstallation), false);
  chef = await inscrire(CODE, 'chef');
  juge = await inscrire(await inviter('reviewer'), 'juge');
  jugeId = await idDe('juge');
  const lien = await inviter('contributeur', 2);
  ada = await inscrire(lien, 'ada');
  kofi = await inscrire(lien, 'kofi');
  campagne = await creerCampagne('Essai');
  await ouvrir(campagne);
});
after(async () => {
  await app?.close();
  await outils?.controles?.arreter();
  await base?.end(); s3.close();
  await admin.query(`drop database if exists ${NOM} with (force)`); await admin.end();
  if (dossier) await rm(dossier, { recursive: true });
  if (dossierAudio) await rm(dossierAudio, { recursive: true });
});
