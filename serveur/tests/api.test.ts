// Demande un PostgreSQL vide de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { affecterAutomatiquement } from '../src/affectation.ts';
import { creerApi } from '../src/api.ts';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';
import { creerComptes, preparerPremierResponsable } from '../src/comptes.ts';
import { lireConfig } from '../src/config.ts';
import { creerControles, VERSION_CONTROLES } from '../src/controles.ts';
import { copierVoix, creerCopies, effacerVoixRetirees, retrouverVoix } from '../src/copies.ts';
import { terminerRevues } from '../src/revue-courte.ts';
import { preparerDossier, voixSurDisque } from '../src/voix.ts';

const ADRESSE = process.env.BASE_TEST || 'postgres://postgres:test@127.0.0.1:55432/postgres';
const NOM = `test_${process.pid}`;
const ORIGINE = 'https://orqelya.test';
const CODE = 'code-installation-de-test-1234';
const ACCORD = 'J\'accepte que l\'association Exemple enregistre ma voix pour ce test. Contact : contact@exemple.test.';
const admin = new pg.Client(ADRESSE);
let base: Base;
let dossier: string;
let dossierAudio: string;
let app: Awaited<ReturnType<typeof creerApi>>;
let outils: any;
let audioNormal: Buffer;
let audioCorrige: Buffer;
let audioSilence: Buffer;
let audioSature: Buffer;
const coffre = new Map<string, Buffer>();
const s3 = createServer(async (req, res) => { // un faux stockage S3, le temps du test
  const morceaux = [];
  for await (const m of req) morceaux.push(m);
  const cle = req.url!;
  if (!req.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) return res.writeHead(403).end();
  if (req.method === 'PUT') { coffre.set(cle, Buffer.concat(morceaux)); return res.writeHead(200).end(); }
  if (req.method === 'DELETE') { coffre.delete(cle); return res.writeHead(204).end(); }
  return coffre.has(cle) ? res.writeHead(200).end(coffre.get(cle)) : res.writeHead(404).end();
});

type Personne = { cookie: string };
const appelerSur = async (application: typeof app, p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) => {
  const r = await application.inject({ method, url: `/api/${url}`, payload: corps, headers: { origin: ORIGINE, ...(p && { cookie: p.cookie }), ...headers } });
  return { code: r.statusCode, corps: r.headers['content-type']?.startsWith('application/json') ? r.json() : r.rawPayload, cookies: r.cookies, headers: r.headers };
};
const appeler = (p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
  appelerSur(app, p, method, url, corps, headers);
const cookie = (r: any): Personne => ({ cookie: r.cookies.map((c: any) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ') });
const inscrire = async (code: string, nom: string) => {
  const r = await appeler(null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return cookie(r);
};
const inviter = async (role: string, places = 1) => (await appeler(chef, 'POST', 'invitations', { role, places })).corps.code;
const webm = (n = 1) => (n === 2 ? audioCorrige : audioNormal);
const genererAudio = (nom: string, args: string[]) => {
  const chemin = join(dossierAudio, nom);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args, '-c:a', 'libopus', chemin]);
  return readFile(chemin);
};
const attendreControle = async (revisionId: string, combien = 1, delaiMs = 60_000) => {
  const debut = Date.now();
  for (;;) {
    const { rows } = await base.query('select * from controles_audio where revision_id = $1 order by mesure_le, id', [revisionId]);
    if (rows.length >= combien) return rows;
    if (Date.now() - debut > delaiMs) throw new Error(`Contrôle du son non reçu pour ${revisionId}`);
    await new Promise((ok) => { setTimeout(ok, 100); });
  }
};
const envoyer = (p: Personne, tache: string, id: string = randomUUID(), corps = webm(), camp = campagne) => appeler(p, 'PUT',
  `elements/${id}?campagne=${camp}&tache=${tache}&dureeMs=1500&cretes=0.1,0.5`, corps, { 'content-type': 'audio/webm' }).then((r) => ({ ...r, id }));
const corriger = (p: Personne, id: string, revisionId: string, corps = webm(2)) => appeler(p, 'PUT',
  `elements/${id}/revisions/${revisionId}?dureeMs=1600&cretes=0.2,0.4`, corps, { 'content-type': 'audio/webm' });
const donnees = async (p: Personne) => (await appeler(p, 'GET', 'donnees')).corps;
const changerEtat = (id: string, etat: string, p: Personne = chef) => appeler(p, 'POST', `campagnes/${id}/etat`, { etat });
const ouvrir = async (id: string) => {
  assert.equal((await changerEtat(id, 'configured')).code, 200);
  assert.equal((await changerEtat(id, 'open')).code, 200);
};
const creerCampagne = async (titre: string, phrases = 'Un\nDeux\nTrois') => {
  const r = await appeler(chef, 'POST', 'campagnes', { titre, description: 'Pour essayer', langue: 'fon', prix: '150', phrases, textesRelus: false, accordTexte: ACCORD });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return r.corps.id;
};
const affecter = (campagneId: string, reviewerId: string, p: Personne = chef) => appeler(p, 'POST', `campagnes/${campagneId}/reviewers`, { reviewerId });
const idDe = async (nom: string) => (await donnees(chef)).membres.find((m: any) => m.nom === nom).id;
const traces = async (action?: string) => (await base.query(
  `select a.acteur_id as "acteurId", m.nom as "acteurNom", a.action, a.ressource, a.resultat, a.details, a.le
   from audit a join membres m on m.id = a.acteur_id ${action ? 'where a.action = $1' : ''} order by a.id`,
  action ? [action] : [])).rows;
const derniereTrace = async (action: string) => (await traces(action)).at(-1);

let chef: Personne; let juge: Personne; let ada: Personne; let kofi: Personne; let campagne: string; let jugeId: string;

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
  assert.equal((await migrer(base)).length, 16);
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

test('la page est servie avec sa protection, et le reste du dépôt n\'est pas exposé', async () => {
  const page = await app.inject('/');
  assert.match(page.body, /js\/app\.js/);
  assert.match(String(page.headers['content-security-policy']), /default-src 'self'/);
  assert.match(String(page.headers['content-security-policy']), /font-src 'self'/);
  assert.doesNotMatch(String(page.headers['content-security-policy']), /fonts\.googleapis|fonts\.gstatic/);
  assert.doesNotMatch(page.body, /fonts\.googleapis|fonts\.gstatic/);
  assert.equal(page.headers['x-content-type-options'], 'nosniff');
  assert.equal(page.headers['x-frame-options'], 'DENY');
  assert.equal(page.headers['referrer-policy'], 'no-referrer');
  assert.equal(page.headers['cross-origin-resource-policy'], 'same-origin');
  assert.match(String(page.headers['strict-transport-security']), /max-age=31536000/);
  assert.match(String(page.headers['permissions-policy']), /microphone=\(self\)/);
  assert.equal(page.headers['cache-control'], 'no-cache');
  for (const f of ['/tests/parcours.cjs', '/package.json', '/js/../serve.js', '/.env']) assert.equal((await app.inject(f)).statusCode, 404, f);
  assert.equal((await app.inject('/api/sante')).statusCode, 200);
});

test('la police Onest et sa licence sont servies avec un cache long', async () => {
  const police = await app.inject('/police/onest.woff2');
  assert.equal(police.statusCode, 200);
  assert.match(String(police.headers['content-type']), /^font\/woff2/);
  assert.equal(police.headers['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal((await app.inject({ url: '/police/onest.woff2', headers: { 'if-none-match': String(police.headers.etag) } })).statusCode, 304);
  const licence = await app.inject('/police/OFL.txt');
  assert.equal(licence.statusCode, 200);
  assert.match(String(licence.headers['content-type']), /^text\/plain/);
  assert.match(licence.body, /SIL Open Font License/);
  assert.equal((await app.inject('/police/../index.html')).statusCode, 404);
  assert.equal((await app.inject('/police/inconnu.woff2')).statusCode, 404);
});

test('le code d\'installation ne sert qu\'une fois', async () => {
  assert.equal((await appeler(null, 'POST', 'invitation', { code: CODE })).code, 404);
  assert.equal(await preparerPremierResponsable(base, 'autre-code-installation-1234'), true);
  assert.equal((await appeler(null, 'POST', 'invitation', { code: 'autre-code-installation-1234' })).code, 404);
});

test('connexion, déconnexion et limite d\'essais', async () => {
  assert.equal((await appeler(null, 'POST', 'session', { courriel: 'ada@exemple.test', motDePasse: 'faux-mot-de-passe' })).code, 401);
  const r = await appeler(null, 'POST', 'session', { courriel: ' ADA@exemple.test ', motDePasse: 'motdepasse-test' });
  assert.equal(r.code, 200);
  assert.ok(r.cookies.every((c: any) => c.httpOnly && c.secure && c.sameSite === 'Lax'));
  const p = cookie(r);
  assert.deepEqual((await appeler(p, 'GET', 'moi')).corps.role, 'contributeur');
  assert.equal((await appeler(p, 'DELETE', 'session')).code, 200);
  assert.equal((await appeler(p, 'GET', 'moi')).code, 401);
  const stricte = await creerApi(outils, { limite: 2 });
  const codes = [];
  for (let i = 0; i < 3; i += 1) codes.push((await stricte.inject({ method: 'POST', url: '/api/session', headers: { origin: ORIGINE }, payload: { courriel: 'x@x.test', motDePasse: 'x' } })).statusCode);
  assert.deepEqual(codes, [401, 401, 429]);
  await stricte.close();
});

test('un autre site ne peut pas agir avec la session', async () => {
  for (const origin of ['https://pirate.test', '']) assert.equal((await appeler(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 }, { origin })).code, 403);
});

test('chaque rôle est limité à ses actions', async () => {
  for (const p of [ada, juge]) {
    assert.equal((await appeler(p, 'POST', 'invitations', { role: 'responsable', places: 1 })).code, 403);
    assert.equal((await appeler(p, 'POST', 'campagnes', { titre: 'x', description: 'x', langue: 'x', prix: '1', phrases: 'x', textesRelus: true, accordTexte: ACCORD })).code, 403);
  }
  assert.equal((await appeler(ada, 'POST', `elements/${randomUUID()}/decision`, { accepte: true, motif: '' })).code, 403);
  assert.equal((await appeler(juge, 'POST', `campagnes/${campagne}/accord`)).code, 403);
  for (const u of ['donnees', 'moi', `elements/${randomUUID()}/audio`]) assert.equal((await appeler(null, 'GET', u)).code, 401);
  const incomplet = await appeler(chef, 'POST', 'campagnes', { titre: 'x', description: 'x', langue: 'x', prix: '1', phrases: 'x', textesRelus: true, accordTexte: `${ACCORD} [contact]` });
  assert.equal(incomplet.code, 400);
});

test('parcours : accord, envoi, revue, somme due, historique', async () => {
  assert.equal((await envoyer(ada, 't1')).code, 403, 'pas d\'envoi sans accord');
  assert.deepEqual(await readdir(dossier), [], 'un envoi refusé ne laisse pas de fichier');
  assert.equal((await appeler(ada, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  assert.equal((await donnees(ada)).accords[0].texte, ACCORD);

  const un = await envoyer(ada, 't1');
  assert.equal(un.code, 201);
  assert.equal((await envoyer(ada, 't1', un.id)).code, 200, 'un renvoi ne crée pas de doublon');
  assert.equal((await envoyer(ada, 't1')).code, 409, 'une phrase ne peut pas être payée deux fois');
  assert.equal((await envoyer(ada, 't9')).code, 400);
  assert.equal((await envoyer(ada, 't2', randomUUID(), Buffer.alloc(300, 65))).code, 415);
  assert.equal((await envoyer(ada, 't2', randomUUID(), Buffer.concat([webm(), Buffer.alloc(2_000_000)]))).code, 413);

  // Chacun ne voit que ce qui le concerne.
  assert.equal((await donnees(kofi)).elements.length, 0);
  assert.equal((await appeler(kofi, 'GET', `elements/${un.id}/audio`)).code, 404);
  // Un reviewer sans affectation ne voit rien, n'écoute rien et ne décide rien.
  assert.equal((await donnees(juge)).elements.length, 0);
  assert.ok(!(await donnees(juge)).campagnes.some((c: any) => c.id === campagne));
  assert.equal((await appeler(juge, 'GET', `elements/${un.id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 403);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const vuParJuge = await donnees(juge);
  assert.equal(vuParJuge.elements.length, 1);
  assert.match(vuParJuge.elements[0].contributeurNom, /^Contributeur /);
  assert.ok(!vuParJuge.elements.some((e: any) => String(e.contributeurNom || '').includes('ada')));
  assert.ok(!vuParJuge.elements.some((e: any) => e.contributeurNom === 'ada'), 'le pseudonyme du contributeur n\'est pas transmis');
  assert.deepEqual((await appeler(juge, 'GET', `elements/${un.id}/audio`)).corps, webm());

  // Deux décisions en même temps : une seule passe.
  const deux = await Promise.all([1, 2].map(() => appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })));
  assert.deepEqual(deux.map((r) => r.code).sort(), [200, 400]);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: false, motif: '' })).code, 400, 'un rejet a un motif');
  const refusGestionnaire = await appeler(chef, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusGestionnaire.code, 403, 'le gestionnaire de la campagne ne décide pas');
  assert.match(refusGestionnaire.corps.message, /gestionnaire/);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.deepEqual((await base.query('select resultat from decisions order by id')).rows.map((l) => l.resultat), ['accepte', 'annule', 'accepte']);
  await assert.rejects(base.query('delete from decisions'), /ajout seul/);
  await assert.rejects(base.query("update decisions set resultat = 'rejete'"), /ajout seul/);

  const { revision } = await donnees(chef);
  assert.equal((await appeler(chef, 'GET', `donnees?depuis=${revision}`)).code, 204);
});

test('personne ne juge sa propre voix, même après un changement de rôle', async () => {
  const deux = await envoyer(ada, 't2');
  const adaId = await idDe('ada');
  await base.query("update appartenances set role = 'reviewer' where membre_id = (select id from membres where nom = 'ada')");
  assert.equal((await affecter(campagne, adaId)).code, 409, 'un contributeur n\'est pas affecté à sa propre voix');
  assert.equal((await appeler(ada, 'POST', `elements/${deux.id}/decision`, { accepte: true, motif: '' })).code, 403);
  await base.query("update appartenances set role = 'contributeur' where membre_id = (select id from membres where nom = 'ada')");
});

test('copie de secours chiffrée, puis remise en place d\'un fichier perdu', async () => {
  assert.equal(await copierVoix(outils), 2);
  assert.equal(await copierVoix(outils), 0);
  assert.equal(coffre.size, 2);
  for (const o of coffre.values()) assert.ok(!o.includes(Buffer.alloc(50, 1)), 'le contenu est illisible sans la clé');
  const [fichier] = await readdir(dossier);
  await rm(join(dossier, fichier));
  assert.deepEqual(await retrouverVoix(outils), { retrouvees: 1, perdues: 0 });
  assert.deepEqual(await readFile(join(dossier, fichier)), webm());
});

test('retrait : fichiers et copies effacés, somme acceptée toujours due, nouvel accord possible', async () => {
  const [{ id }] = (await donnees(ada)).elements;
  assert.equal((await appeler(ada, 'DELETE', `campagnes/${campagne}/accord`)).code, 200);
  assert.deepEqual(await readdir(dossier), []);
  assert.equal(coffre.size, 0);
  assert.equal((await appeler(chef, 'GET', `elements/${id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'DELETE', `elements/${id}/decision`)).code, 404, 'la somme due ne peut plus être annulée');
  const d = await donnees(chef);
  assert.ok(d.accords[0].retireLe && d.elements.every((e: any) => e.retireLe));
  assert.ok(d.elements.every((e: any) => e.retireLe), 'les enregistrements retirés restent visibles avec leur statut');
  assert.equal((await envoyer(ada, 't3')).code, 403);
  assert.equal((await appeler(ada, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  assert.equal((await envoyer(ada, 't3')).code, 201);
  assert.equal(await effacerVoixRetirees(outils), 0);
});

test('équipe : lien annulé, nouveau mot de passe, compte désactivé', async () => {
  const code = await inviter('contributeur', 5);
  await appeler(chef, 'DELETE', `invitations/${code}`);
  assert.equal((await appeler(null, 'POST', 'inscription', { code, nom: 'z', courriel: 'z@exemple.test', motDePasse: 'motdepasse-test' })).code, 404);
  const { membres } = await donnees(chef);
  const id = (nom: string) => membres.find((m: any) => m.nom === nom).id;
  const { motDePasse } = (await appeler(chef, 'POST', `membres/${id('kofi')}/mot-de-passe`)).corps;
  assert.equal((await appeler(kofi, 'GET', 'moi')).code, 401, 'l\'ancienne session est fermée');
  const connexion = { courriel: 'kofi@exemple.test', motDePasse };
  kofi = cookie(await appeler(null, 'POST', 'session', connexion));
  assert.equal((await appeler(kofi, 'GET', 'moi')).code, 200);
  assert.equal((await appeler(kofi, 'POST', `membres/${id('ada')}/mot-de-passe`)).code, 403);
  assert.equal((await appeler(chef, 'POST', `membres/${id('chef')}/mot-de-passe`)).code, 403);
  assert.equal((await appeler(chef, 'DELETE', `membres/${id('chef')}`)).code, 400);
  assert.equal((await appeler(chef, 'DELETE', `membres/${id('kofi')}`)).code, 200);
  assert.equal((await appeler(kofi, 'GET', 'moi')).code, 401);
  const refus = await appeler(null, 'POST', 'session', connexion);
  assert.equal(refus.code, 403);
  assert.equal(refus.cookies.length, 0);
});

test('chacun change son mot de passe, et les autres sessions se ferment', async () => {
  const entrer = (motDePasse: string) => appeler(null, 'POST', 'session', { courriel: 'juge@exemple.test', motDePasse });
  const telephone = cookie(await entrer('motdepasse-test'));
  const changer = (actuel: string, nouveau: string) => appeler(juge, 'POST', 'moi/mot-de-passe', { actuel, nouveau });
  assert.equal((await changer('faux-mot-de-passe', 'nouveau-mot-de-passe')).code, 400);
  assert.equal((await changer('motdepasse-test', 'court')).code, 400);
  const r = await changer('motdepasse-test', 'nouveau-mot-de-passe');
  assert.equal(r.code, 200);
  juge = cookie(r);
  assert.equal((await appeler(juge, 'GET', 'moi')).code, 200);
  assert.equal((await appeler(telephone, 'GET', 'moi')).code, 401);
  assert.equal((await entrer('motdepasse-test')).code, 401);
  assert.equal((await entrer('nouveau-mot-de-passe')).code, 200);
});

test('chacun modifie son profil ; changer d\'adresse demande le mot de passe', async () => {
  const zoe = await inscrire(await inviter('contributeur'), 'zoe');
  const modifier = (corps: object) => appeler(zoe, 'PATCH', 'moi', corps);
  assert.equal((await modifier({ nom: 'Zoé', courriel: 'zoe@exemple.test' })).code, 200);
  assert.equal((await modifier({ nom: 'Zoé', courriel: 'autre@exemple.test' })).code, 400);
  assert.equal((await modifier({ nom: 'Zoé', courriel: 'autre@exemple.test', motDePasse: 'faux-mot-de-passe' })).code, 400);
  assert.equal((await modifier({ nom: 'Zoé', courriel: 'ada@exemple.test', motDePasse: 'motdepasse-test' })).code, 400, 'adresse déjà prise');
  assert.equal((await modifier({ nom: 'Zoé', courriel: 'autre@exemple.test', motDePasse: 'motdepasse-test' })).code, 200);
  const { nom, courriel } = (await appeler(zoe, 'GET', 'moi')).corps;
  assert.deepEqual({ nom, courriel }, { nom: 'Zoé', courriel: 'autre@exemple.test' });
  assert.equal((await appeler(null, 'POST', 'session', { courriel: 'autre@exemple.test', motDePasse: 'motdepasse-test' })).code, 200);
  assert.equal((await appeler(null, 'PATCH', 'moi', { nom: 'x', courriel: 'x@x.test' })).code, 401);
});

test('une invitation dit qui invite et pour quel rôle', async () => {
  assert.deepEqual((await appeler(null, 'POST', 'invitation', { code: await inviter('reviewer') })).corps, { role: 'reviewer', de: 'chef' });
});

test('inscription libre : fermée par défaut, et contributeur seulement', async () => {
  const personne = (nom: string) => ({ nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
  assert.equal((await appeler(null, 'POST', 'inscription', personne('libre'))).code, 403);
  const ouverte = await creerApi({ ...outils, config: { ...outils.config, inscriptionOuverte: true } }, { limite: 100 });
  const inscrireLibre = (payload: object) => ouverte.inject({ method: 'POST', url: '/api/inscription', headers: { origin: ORIGINE }, payload });
  assert.equal((await inscrireLibre({ ...personne('pirate'), role: 'responsable' })).statusCode, 201, 'un rôle demandé est ignoré');
  assert.equal((await inscrireLibre(personne('pirate'))).statusCode, 400);
  assert.equal((await base.query("select role from appartenances a join membres m on m.id = a.membre_id where m.nom = 'pirate'")).rows[0].role, 'contributeur');
  await ouverte.close();
});

test('sans conservation : la voix part après la revue, la décision et la somme restent', async () => {
  const lea = await inscrire(await inviter('contributeur'), 'lea');
  await appeler(lea, 'POST', `campagnes/${campagne}/accord`);
  const [un, deux, trois] = [await envoyer(lea, 't1'), await envoyer(lea, 't2'), await envoyer(lea, 't3')];
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' });
  assert.deepEqual(await terminerRevues(outils), { effacees: 0, expirees: 0 }, 'une heure pour corriger');
  await base.query("update revisions set decide_le = now() - interval '2 hours' where element_id = $1", [un.id]);
  await base.query("update revisions set soumise_le = now() - interval '8 days' where element_id = $1", [deux.id]);
  const { rows: [{ fichier }] } = await base.query('select fichier from revisions where element_id = $1', [trois.id]);
  await rm(join(dossier, fichier)); // comme une mise à jour sans volume
  assert.deepEqual(await terminerRevues(outils), { effacees: 1, expirees: 2 });
  assert.equal((await appeler(juge, 'GET', `elements/${un.id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 409);
  const { elements } = await donnees(lea);
  assert.deepEqual(elements.map((e: any) => [e.statut, Boolean(e.effaceLe)]).sort(), [['accepte', true], ['rejete', true], ['rejete', true]]);
  assert.equal((await envoyer(lea, 't2')).code, 201, 'une phrase expirée peut être relue');
  assert.deepEqual(await terminerRevues(outils), { effacees: 0, expirees: 0 });
});

test('révisions : demander une correction, enregistrer une nouvelle prise, une seule somme due', async () => {
  const nina = await inscrire(await inviter('contributeur'), 'mila');
  assert.equal((await appeler(nina, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  const un = await envoyer(nina, 't1');
  const deux = await envoyer(nina, 't2');
  assert.equal(un.code, 201);
  assert.equal(deux.code, 201);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const d0 = await donnees(nina);
  assert.equal(d0.contributions.length, 2);
  assert.ok(d0.contributions.every((c: any) => c.etat === 'en_verification'));
  const e1 = d0.elements.find((e: any) => e.id === un.id);
  assert.equal(e1.revisionNumero, 1);
  assert.equal(e1.nombreRevisions, 1);
  const r1 = e1.revisionId;

  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'a_corriger', motif: '' })).code, 400, 'une correction a un motif');
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond', revision: r1 })).code, 200);
  const d1 = await donnees(nina);
  const apres1 = d1.elements.find((e: any) => e.id === un.id);
  assert.equal(apres1.statut, 'a_corriger');
  assert.equal(apres1.motif, 'Bruit de fond');
  assert.equal(apres1.decision.resultat, 'a_corriger');
  assert.equal(apres1.decision.revisionId, r1);
  assert.equal(d1.contributions.find((c: any) => c.id === apres1.contributionId).etat, 'a_corriger');

  // Seule la personne concernée corrige, avec l'identifiant de sa nouvelle révision.
  const r2 = randomUUID();
  assert.equal((await corriger(juge, un.id, r2)).code, 403);
  assert.equal((await corriger(ada, un.id, r2)).code, 404);
  assert.equal((await corriger(nina, un.id, r2)).code, 201);
  assert.equal((await corriger(nina, un.id, r2)).code, 200, 'une coupure pendant l\'envoi ne crée pas de doublon');
  assert.equal((await affecter(campagne, jugeId)).code, 201, 'la nouvelle révision doit être affectée');
  const d2 = await donnees(nina);
  const apres2 = d2.elements.find((e: any) => e.id === un.id);
  assert.equal(apres2.statut, 'envoye');
  assert.equal(apres2.motif, null);
  assert.equal(apres2.revisionId, r2);
  assert.equal(apres2.revisionNumero, 2);
  assert.equal(apres2.nombreRevisions, 2);
  assert.equal(apres2.decision, null);
  assert.deepEqual(d2.revisions.filter((r: any) => r.elementId === un.id).map((r: any) => [r.numero, r.statut, r.motif]),
    [[1, 'a_corriger', 'Bruit de fond'], [2, 'envoye', null]]);
  assert.equal(d2.contributions.find((c: any) => c.id === apres2.contributionId).etat, 'en_verification');
  assert.deepEqual((await appeler(juge, 'GET', `elements/${un.id}/audio`)).corps, webm(2));

  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'accepte', motif: '', revision: r1 })).code, 409, 'une décision vise la révision courante');
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'accepte', motif: '', revision: r2 })).code, 200);
  const d3 = await donnees(nina);
  const accepte = d3.elements.find((e: any) => e.id === un.id);
  assert.equal(accepte.statut, 'accepte');
  assert.equal(accepte.decision.revisionId, r2);
  assert.equal(d3.contributions.find((c: any) => c.id === accepte.contributionId).etat, 'acceptee');

  // Un rejet aussi peut être suivi d'une nouvelle prise, sur le même élément.
  const revDeux = (await donnees(nina)).elements.find((e: any) => e.id === deux.id).revisionId;
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { resultat: 'rejete', motif: 'Phrase incomplète', revision: revDeux })).code, 200);
  const r3 = randomUUID();
  assert.equal((await corriger(nina, deux.id, r3)).code, 201);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const d4 = await donnees(nina);
  const e2 = d4.elements.find((e: any) => e.id === deux.id);
  assert.equal(e2.revisionNumero, 2);
  assert.equal(e2.statut, 'envoye');
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { resultat: 'accepte', motif: '', revision: e2.revisionId })).code, 200);

  const final = await donnees(nina);
  const ninaId = final.elements.find((e: any) => e.id === un.id).contributeurId;
  const acceptes = final.elements.filter((e: any) => e.contributeurId === ninaId && e.statut === 'accepte');
  assert.equal(acceptes.length, 2);
  assert.deepEqual(await base.query(`select count(*)::int as nombre, sum(prix)::int as total from (
      select distinct on (e.id) e.id, e.prix from elements e where e.contributeur_id = $1 and e.statut = 'accepte') s`, [ninaId]).then((r) => r.rows[0]),
  { nombre: 2, total: 300 });

  // La base refuse une seconde révision acceptée pour le même élément.
  await assert.rejects(base.query(`insert into revisions (id, element_id, numero, soumise_par, mime, duree_ms, octets, sha256, cretes, fichier, statut, decide_le, est_courante, version_id)
    select gen_random_uuid(), element_id, numero + 10, soumise_par, mime, duree_ms, octets, sha256, cretes, gen_random_uuid()::text, 'accepte', now(), false, version_id
    from revisions where element_id = $1 and statut = 'accepte' limit 1`, [un.id]), /revisions_un_accepte/);
});

test('versions des règles : proposition, approbation distincte, non-rétroactivité, accord et immutabilité', async () => {
  const second = await inscrire(await inviter('responsable'), 'chef2');
  const vera = await inscrire(await inviter('contributeur'), 'vera');
  const id = await creerCampagne('Campagne versionnée', 'Un\nDeux\nTrois');
  await ouvrir(id);
  assert.equal((await appeler(vera, 'POST', `campagnes/${id}/accord`)).code, 201);
  const un = await envoyer(vera, 't1', randomUUID(), webm(), id);
  assert.equal(un.code, 201);
  let d = await donnees(chef);
  const e1 = d.elements.find((e: any) => e.id === un.id);
  assert.equal(e1.versionNumero, 1);
  assert.ok(e1.versionId);
  assert.equal(e1.prix, 150);
  const v1Id = e1.versionId;
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 200);

  const accord2 = `${ACCORD} Version deux du texte pour les nouveaux envois.`;
  const champs2 = { titre: 'Campagne versionnée', description: 'V2', langue: 'fon', prix: '300', phrases: 'Un\nDeux\nTrois', textesRelus: false, accordTexte: accord2, motif: 'Nouveau tarif et nouvel accord' };
  assert.equal((await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() - 60000).toISOString() })).code, 400, 'date passée refusée');
  assert.equal((await appeler(juge, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() + 2500).toISOString() })).code, 403, 'seul un responsable propose');
  const proposition = await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() + 2500).toISOString() });
  assert.equal(proposition.code, 201, JSON.stringify(proposition.corps));
  const v2Id = proposition.corps.id;
  assert.equal((await appeler(chef, 'POST', `campagnes/${id}/versions/${v2Id}/approuver`)).code, 403, 'l\'auteur ne peut pas approuver sa version');
  assert.equal((await appeler(second, 'POST', `campagnes/${id}/versions/${v2Id}/approuver`)).code, 200);

  // Avant la date d'effet, l'ancienne version s'applique encore.
  d = await donnees(chef);
  assert.equal(d.campagnes.find((c: any) => c.id === id).prix, 150, 'version future pas encore appliquée');
  const version2 = d.versions.find((v: any) => v.id === v2Id);
  assert.equal(version2.statut, 'approved');
  assert.equal(version2.approuvePar, (await appeler(second, 'GET', 'moi')).corps.id);
  await new Promise((r) => setTimeout(r, 2900));
  d = await donnees(chef);
  assert.equal(d.campagnes.find((c: any) => c.id === id).prix, 300);
  assert.equal(d.campagnes.find((c: any) => c.id === id).versionId, v2Id);

  // Le texte de l'accord a changé : l'ancien accord ne vaut plus pour les nouveaux envois.
  const bloque = await envoyer(vera, 't2', randomUUID(), webm(), id);
  assert.equal(bloque.code, 409);
  assert.match(bloque.corps.message, /accord a changé/);
  assert.equal((await appeler(vera, 'POST', `campagnes/${id}/accord`)).code, 201);
  const deux = await envoyer(vera, 't2', randomUUID(), webm(), id);
  assert.equal(deux.code, 201, JSON.stringify(deux.corps));

  d = await donnees(chef);
  const e2 = d.elements.find((e: any) => e.id === deux.id);
  assert.equal(e2.versionNumero, 2);
  assert.equal(e2.prix, 300);
  const e1Apres = d.elements.find((e: any) => e.id === un.id);
  assert.equal(e1Apres.versionNumero, 1);
  assert.equal(e1Apres.prix, 150, 'le prix de l\'ancien enregistrement ne change pas');
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const total = (await donnees(chef)).elements.filter((e: any) => e.campagneId === id && e.statut === 'accepte').reduce((t: number, e: any) => t + e.prix, 0);
  assert.equal(total, 450, 'changer le prix ne modifie pas les sommes déjà dues');

  // Changer seulement le prix ne redemande pas l'accord : son texte n'a pas changé.
  const champs3 = { ...champs2, prix: '400', motif: 'Prix seulement' };
  const proposition3 = await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs3, dateEffet: new Date(Date.now() + 2500).toISOString() });
  assert.equal(proposition3.code, 201, JSON.stringify(proposition3.corps));
  assert.equal((await appeler(second, 'POST', `campagnes/${id}/versions/${proposition3.corps.id}/approuver`)).code, 200);
  await new Promise((r) => setTimeout(r, 2900));
  const trois = await envoyer(vera, 't3', randomUUID(), webm(), id);
  assert.equal(trois.code, 201, JSON.stringify(trois.corps));
  d = await donnees(chef);
  const e3 = d.elements.find((e: any) => e.id === trois.id);
  assert.equal(e3.versionNumero, 3);
  assert.equal(e3.prix, 400);
  assert.equal(d.elements.find((e: any) => e.id === un.id).prix, 150);
  const totalApres = d.elements.filter((e: any) => e.campagneId === id && e.statut === 'accepte').reduce((t: number, e: any) => t + e.prix, 0);
  assert.equal(totalApres, 450, 'le nouveau prix n\'a pas changé les sommes déjà dues');

  // Une version utilisée ne se modifie ni ne s'efface, même en SQL.
  await assert.rejects(base.query('update campagne_versions set prix = 999 where id = $1', [v1Id]), /utilisée/);
  await assert.rejects(base.query('delete from campagne_versions where id = $1', [v1Id]), /efface/);
  assert.equal((await base.query('select prix from campagne_versions where id = $1', [v1Id])).rows[0].prix, 150);
  await assert.rejects(base.query(`insert into campagne_versions (campagne_id, numero, titre, description, langue, prix, devise, textes_relus, taches, accord_texte, auteur_id, motif, date_effet, statut)
    select campagne_id, numero + 1, titre, description, langue, prix, devise, textes_relus, taches, accord_texte, auteur_id, 'passé', now() - interval '1 day', 'pending_approval'
    from campagne_versions where id = $1`, [v1Id]), /passé/);
});

test('la dernière place d\'un lien ne sert qu\'à une personne', async () => {
  const code = await inviter('contributeur', 1);
  const r = await Promise.all(['p1', 'p2'].map((nom) => appeler(null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' })));
  assert.deepEqual(r.map((x) => x.code).sort(), [201, 404]);
  assert.equal((await base.query("select 1 from auth_user where email like 'p_@exemple.test'")).rowCount, 1, 'le compte refusé est effacé');
});

test('le serveur refuse un dossier qui ne survivrait pas à une mise à jour', async () => {
  const racine = (await import('node:fs')).statSync('/').dev;
  if ((await import('node:fs')).statSync(dossier).dev === racine) await assert.rejects(preparerDossier(dossier, true), /volume persistant/);
  assert.throws(() => lireConfig({}), /SECRET_SESSION/);
  assert.throws(() => lireConfig({
    URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier,
    ESPACE_DISQUE_MIN_MO: 'beaucoup',
  }), /ESPACE_DISQUE_MIN_MO/);
});

test('campagne : brouillon invisible, modifiable, puis transitions tracées et interdits refusés', async () => {
  const id = await creerCampagne('Brouillon', 'Un\nDeux');
  const dChef = await donnees(chef);
  const brouillon = dChef.campagnes.find((c: any) => c.id === id);
  assert.equal(brouillon.etat, 'draft');
  assert.deepEqual(brouillon.historique.map((h: any) => [h.precedent, h.etat, h.auteurNom]), [[null, 'draft', 'chef']]);
  assert.ok(brouillon.historique[0].le && brouillon.historique[0].auteurId, 'qui et quand');
  assert.ok(!(await donnees(ada)).campagnes.some((c: any) => c.id === id), 'invisible pour les contributeurs');
  assert.ok(!(await donnees(juge)).campagnes.some((c: any) => c.id === id), 'invisible pour les reviewers');

  // Ni accord ni envoi tant que le brouillon n'est pas ouvert.
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 404);
  assert.equal((await envoyer(ada, 't1', randomUUID(), webm(), id)).code, 404);

  // Modifiable tant qu'elle n'est pas ouverte.
  const modif = { titre: 'Brouillon modifié', description: 'Prête', langue: 'fon', prix: '250', phrases: 'Un\nDeux\nTrois', textesRelus: true, accordTexte: ACCORD };
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, modif)).code, 200);
  const apresModif = (await donnees(chef)).campagnes.find((c: any) => c.id === id);
  assert.equal(apresModif.titre, 'Brouillon modifié');
  assert.equal(apresModif.prix, 250);
  assert.equal(apresModif.taches.length, 3);
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, { ...modif, accordTexte: 'trop court' })).code, 400);

  // draft -> open directement est interdit ; une campagne configurée reste invisible et fermée.
  assert.equal((await changerEtat(id, 'open')).code, 400);
  assert.equal((await changerEtat(id, 'configured')).code, 200);
  assert.equal((await changerEtat(id, 'paused')).code, 400);
  assert.equal((await changerEtat(id, 'configured')).code, 400, 'aucun retour en arrière');
  assert.ok(!(await donnees(ada)).campagnes.some((c: any) => c.id === id), 'configurée invisible');
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 409, 'configurée mais pas ouverte');
  assert.equal((await envoyer(ada, 't1', randomUUID(), webm(), id)).code, 409);

  assert.equal((await changerEtat(id, 'open')).code, 200);
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, modif)).code, 409, 'plus modifiable une fois ouverte');
  const ouverte = (await donnees(ada)).campagnes.find((c: any) => c.id === id);
  assert.equal(ouverte.etat, 'open');
  assert.deepEqual(ouverte.historique.map((h: any) => [h.precedent, h.etat, h.auteurNom]), [
    [null, 'draft', 'chef'], ['draft', 'configured', 'chef'], ['configured', 'open', 'chef'],
  ]);
  assert.equal((await changerEtat(id, 'paused', ada)).code, 403, 'un contributeur ne change pas l\'état');
  assert.equal((await appeler(juge, 'POST', `campagnes/${id}/etat`, { etat: 'paused' })).code, 403);
  await assert.rejects(base.query('delete from campagne_etats'), /ajout seul/);
});

test('pause et fin bloquent accord et envoi, la revue et l\'export continuent', async () => {
  const id = await creerCampagne('Avec pause');
  await ouvrir(id);
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 201);
  const voix = await envoyer(ada, 't1', randomUUID(), webm(), id);
  assert.equal(voix.code, 201);
  const voixACorriger = await envoyer(ada, 't3', randomUUID(), webm(), id);
  assert.equal(voixACorriger.code, 201);
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${voixACorriger.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond' })).code, 200);
  const revisionACorriger = (await donnees(ada)).elements.find((e: any) => e.id === voixACorriger.id).revisionId;

  // En pause : plus d'accord ni de voix, mais la voix déjà reçue reste consultable et modifiable.
  assert.equal((await changerEtat(id, 'paused')).code, 200);
  const nina = await inscrire(await inviter('contributeur'), 'nina');
  assert.equal((await appeler(nina, 'POST', `campagnes/${id}/accord`)).code, 409);
  const fichiersAvant = (await readdir(dossier)).length;
  const refusePause = await envoyer(ada, 't2', randomUUID(), webm(), id);
  assert.equal(refusePause.code, 409);
  assert.match(refusePause.corps.message, /en pause/);
  assert.equal((await readdir(dossier)).length, fichiersAvant, 'un envoi refusé ne laisse pas de fichier');
  const refuseCorrectionPause = await corriger(ada, voixACorriger.id, randomUUID());
  assert.equal(refuseCorrectionPause.code, 409);
  assert.match(refuseCorrectionPause.corps.message, /en pause/);
  assert.equal((await readdir(dossier)).length, fichiersAvant, 'une correction refusée ne laisse pas de fichier');
  assert.equal((await appeler(juge, 'GET', `elements/${voix.id}/audio`)).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const dChef = await donnees(chef);
  assert.ok(dChef.accords.some((a: any) => a.campagneId === id));
  assert.ok(dChef.elements.some((e: any) => e.campagneId === id && e.statut === 'accepte'), 'export toujours possible');

  // Reprendre rouvre les accords et les envois.
  assert.equal((await changerEtat(id, 'open')).code, 200);
  assert.equal((await envoyer(ada, 't2', randomUUID(), webm(), id)).code, 201);
  assert.equal((await affecter(id, jugeId)).code, 201);

  // Terminée : plus de voix, la revue continue, et on ne rouvre pas.
  assert.equal((await changerEtat(id, 'completed')).code, 200);
  const refuseFin = await envoyer(ada, 't3', randomUUID(), webm(), id);
  assert.equal(refuseFin.code, 409);
  assert.match(refuseFin.corps.message, /terminée/);
  const fichiersAvantCorrectionFin = (await readdir(dossier)).length;
  const refuseCorrectionFin = await corriger(ada, voixACorriger.id, randomUUID());
  assert.equal(refuseCorrectionFin.code, 409);
  assert.match(refuseCorrectionFin.corps.message, /terminée/);
  assert.equal((await readdir(dossier)).length, fichiersAvantCorrectionFin, 'une correction refusée ne laisse pas de fichier');
  assert.ok(revisionACorriger, 'la voix à corriger garde sa révision');
  assert.equal((await appeler(nina, 'POST', `campagnes/${id}/accord`)).code, 409);
  assert.equal((await changerEtat(id, 'open')).code, 400, 'une campagne terminée ne se rouvre pas');
  assert.equal((await changerEtat(id, 'paused')).code, 400);
  const d2 = await donnees(juge);
  const deuxieme = d2.elements.find((e: any) => e.campagneId === id && e.tacheId === 't2');
  assert.equal((await appeler(juge, 'POST', `elements/${deuxieme.id}/decision`, { accepte: true, motif: '' })).code, 200);

  // Archivée : état terminal.
  assert.equal((await changerEtat(id, 'archived')).code, 200);
  assert.equal((await changerEtat(id, 'open')).code, 400);
  assert.equal((await envoyer(ada, 't3', randomUUID(), webm(), id)).code, 409);
  const historique = (await donnees(chef)).campagnes.find((c: any) => c.id === id).historique.map((h: any) => h.etat);
  assert.deepEqual(historique, ['draft', 'configured', 'open', 'paused', 'open', 'completed', 'archived']);
});

test('affectations : un reviewer ne voit que ses voix affectées, jamais le gestionnaire', async () => {
  const r1 = await inscrire(await inviter('reviewer'), 'r1');
  const r2 = await inscrire(await inviter('reviewer'), 'r2');
  const contributeur = await inscrire(await inviter('contributeur'), 'c22');
  const [r1Id, r2Id, contributeurId] = [await idDe('r1'), await idDe('r2'), await idDe('c22')];
  const a = await creerCampagne('Affectations A');
  const b = await creerCampagne('Affectations B');
  await ouvrir(a); await ouvrir(b);
  for (const camp of [a, b]) assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const va1 = await envoyer(contributeur, 't1', randomUUID(), webm(), a);
  const va2 = await envoyer(contributeur, 't2', randomUUID(), webm(), a);
  const vb1 = await envoyer(contributeur, 't1', randomUUID(), webm(), b);
  for (const r of [va1, va2, vb1]) assert.equal(r.code, 201);

  // Seul le responsable affecte, et seulement à un reviewer de l'espace.
  assert.equal((await affecter(a, r1Id, r1)).code, 403);
  assert.equal((await affecter(a, r1Id, contributeur)).code, 403);
  assert.equal((await affecter(a, contributeurId)).code, 400);

  // Sans affectation, un reviewer ne voit rien, n'écoute rien et ne décide rien.
  const avant = await donnees(r1);
  assert.ok(!avant.campagnes.some((c: any) => c.id === a || c.id === b));
  assert.equal(avant.elements.length + avant.revisions.length + avant.contributions.length, 0);
  assert.equal((await appeler(r1, 'GET', `elements/${va1.id}/audio`)).code, 404);
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // Les droits du responsable (consultation, audio) et du contributeur restent intacts.
  assert.ok((await donnees(contributeur)).elements.some((e: any) => e.id === va1.id));
  assert.equal((await appeler(contributeur, 'GET', `elements/${va1.id}/audio`)).code, 200);
  assert.ok((await donnees(chef)).elements.some((e: any) => e.id === vb1.id));
  assert.equal((await appeler(chef, 'GET', `elements/${va1.id}/audio`)).code, 200);

  const creees = await affecter(a, r1Id);
  assert.equal(creees.code, 201);
  assert.equal(creees.corps.affectations.length, 2, 'une affectation par révision en attente');
  const vu = await donnees(r1);
  assert.deepEqual(vu.campagnes.map((c: any) => c.id), [a], 'seule la campagne affectée est visible');
  assert.deepEqual(vu.elements.map((e: any) => e.id).sort(), [va1.id, va2.id].sort());
  assert.ok(vu.elements.every((e: any) => e.affectationId && e.affectationEtat === 'assigned'));
  assert.ok(vu.revisions.every((r: any) => [va1.id, va2.id].includes(r.elementId)));
  assert.ok(vu.contributions.every((c: any) => c.campagneId === a));
  assert.ok(!vu.elements.some((e: any) => e.contributeurNom === 'c22'), 'le pseudonyme du contributeur n\'est pas transmis');
  assert.equal((await appeler(r1, 'GET', `elements/${vb1.id}/audio`)).code, 404);
  assert.equal((await appeler(r1, 'POST', `elements/${vb1.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // Un autre reviewer non affecté est refusé, et le gestionnaire ne décide jamais.
  assert.equal((await appeler(r2, 'GET', `elements/${va1.id}/audio`)).code, 404);
  assert.equal((await appeler(r2, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 403);
  const refusGestionnaire = await appeler(chef, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusGestionnaire.code, 403);
  assert.match(refusGestionnaire.corps.message, /gestionnaire/);
  assert.equal((await affecter(a, r2Id)).code, 409, 'les voix déjà affectées ne sont pas prises');

  // État et historique : assigned -> in_progress -> completed -> in_progress -> completed.
  const affVa1 = async () => (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r1Id && x.elementId === va1.id);
  assert.equal((await affVa1()).etat, 'assigned');
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned']);
  assert.equal((await appeler(r1, 'GET', `elements/${va1.id}/audio`)).code, 200);
  assert.equal((await affVa1()).etat, 'in_progress');
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await affVa1()).etat, 'completed');
  assert.ok((await affVa1()).termineeLe);
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned', 'in_progress', 'completed']);
  assert.equal((await appeler(r1, 'DELETE', `elements/${va1.id}/decision`)).code, 200);
  assert.equal((await affVa1()).etat, 'in_progress');
  assert.equal((await affVa1()).termineeLe, null);
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned', 'in_progress', 'completed', 'in_progress']);
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 200);

  // Récusation : motif obligatoire, la voix est libérée, l'affectation reste dans l'historique.
  const affVa2 = (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r1Id && x.elementId === va2.id);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: '   ' })).code, 400);
  assert.equal((await appeler(r2, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Conflit' })).code, 404);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Lien familial avec le contributeur' })).code, 200);
  const recusee = (await donnees(chef)).affectations.find((x: any) => x.id === affVa2.id);
  assert.equal(recusee.etat, 'recused');
  assert.equal(recusee.motifRecusation, 'Lien familial avec le contributeur');
  assert.ok(recusee.recuseeLe);
  assert.deepEqual(recusee.historique.map((h: any) => [h.etat, h.motif]), [['assigned', null], ['recused', 'Lien familial avec le contributeur']]);
  const vuRecuse = await donnees(r1);
  assert.ok(!vuRecuse.elements.some((e: any) => e.id === va2.id));
  assert.ok(vuRecuse.affectations.some((x: any) => x.id === affVa2.id && x.etat === 'recused'));
  assert.equal((await appeler(r1, 'GET', `elements/${va2.id}/audio`)).code, 404);
  const refusRecuse = await appeler(r1, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusRecuse.code, 403);
  assert.match(refusRecuse.corps.message, /récusé/);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Encore' })).code, 409);
  assert.equal((await appeler(r2, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // La voix récusée est libre pour r2 ; l'affectation récusée reste présente.
  const reaffecte = await affecter(a, r2Id);
  assert.equal(reaffecte.code, 201);
  assert.equal(reaffecte.corps.affectations.length, 1);
  assert.deepEqual((await donnees(r2)).elements.map((e: any) => e.id), [va2.id]);
  assert.equal((await appeler(r2, 'GET', `elements/${va2.id}/audio`)).code, 200);
  assert.equal((await appeler(r2, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const finales = (await donnees(chef)).affectations;
  assert.ok(finales.some((x: any) => x.id === affVa2.id && x.etat === 'recused'));
  assert.ok(finales.some((x: any) => x.reviewerId === r2Id && x.elementId === va2.id && x.etat === 'completed'));
  // Le responsable garde son droit d'annuler une décision, ce qui rouvre l'affectation.
  assert.equal((await appeler(chef, 'DELETE', `elements/${va2.id}/decision`)).code, 200);
  const rouverte = (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r2Id && x.elementId === va2.id);
  assert.equal(rouverte.etat, 'in_progress');
  assert.deepEqual(rouverte.historique.at(-1).motif, 'Décision annulée');
  await assert.rejects(base.query("update affectations_reviewers_etats set motif = 'x'"), /ajout seul/);
  await assert.rejects(base.query('delete from affectations_reviewers'), /ajout seul/);
});

test('affectation précise : le gestionnaire actif et une révision remplacée sont refusés', async () => {
  const mgr = await inscrire(await inviter('reviewer'), 'mgr');
  const contributeur = await inscrire(await inviter('contributeur'), 'c22b');
  const mgrId = await idDe('mgr');
  const chefId = await idDe('chef');
  const camp = await creerCampagne('Gestionnaire reviewer');
  await ouvrir(camp);
  assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const voix = await envoyer(contributeur, 't1', randomUUID(), webm(), camp);
  assert.equal(voix.code, 201);

  // Un reviewer qui est aussi gestionnaire actif ne peut pas être affecté...
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, mgrId]);
  const refusAffectation = await affecter(camp, mgrId);
  assert.equal(refusAffectation.code, 403);
  assert.match(refusAffectation.corps.message, /gestionnaire/);

  // ... ni décider même avec une affectation déjà créée.
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, chefId]);
  assert.equal((await affecter(camp, mgrId)).code, 201);
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, mgrId]);
  const refusDecision = await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusDecision.code, 403);
  assert.match(refusDecision.corps.message, /gestionnaire/);

  // Une affectation à la révision 1 ne permet pas de décider la révision 2.
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, chefId]);
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond' })).code, 200);
  const r2 = randomUUID();
  assert.equal((await corriger(contributeur, voix.id, r2)).code, 201);
  assert.ok(!(await donnees(mgr)).elements.some((e: any) => e.id === voix.id));
  assert.equal((await appeler(mgr, 'GET', `elements/${voix.id}/audio`)).code, 404);
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '', revision: r2 })).code, 403);
  const ancienne = (await donnees(chef)).affectations.find((x: any) => x.elementId === voix.id && x.reviewerId === mgrId);
  assert.equal(ancienne.etat, 'completed');
  assert.notEqual(ancienne.revisionId, r2);
  assert.equal((await affecter(camp, mgrId)).code, 201);
  const nouvelle = (await donnees(mgr)).elements.find((e: any) => e.id === voix.id);
  assert.equal(nouvelle.revisionId, r2);
  assert.equal(nouvelle.affectationEtat, 'assigned');
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '', revision: r2 })).code, 200);
});

test('la migration transforme les campagnes existantes en campagnes ouvertes', async () => {
  const nom = `${NOM}_migration`;
  await admin.query(`create database ${nom}`);
  const url = new URL(ADRESSE);
  url.pathname = `/${nom}`;
  const client = new pg.Client(url.href);
  await client.connect();
  try {
    const dossierMigrations = new URL('../migrations/', import.meta.url);
    await client.query('create table migrations (nom text primary key, jouee_le timestamptz not null default now())');
    for (const fichier of ['001_comptes.sql', '002_collecte.sql', '003_revue_courte.sql', '004_pages.sql']) {
      await client.query(await readFile(new URL(fichier, dossierMigrations), 'utf8'));
      await client.query('insert into migrations (nom) values ($1)', [fichier]);
    }
    await client.query(`insert into auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt") values ('u1', 'Ancien', 'ancien@exemple.test', false, now(), now())`);
    await client.query(`insert into membres (id, nom) values ('u1', 'Ancien')`);
    await client.query(`insert into appartenances (membre_id, espace_id, role) select 'u1', id, 'responsable' from espaces limit 1`);
    await client.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par)
      select '00000000-0000-0000-0000-000000000001', id, 'Ancienne campagne', 'fon', 100, 'XOF', false,
      '[{"id":"t1","texte":"Un","traduction":""}]'::jsonb, $1, 'u1' from espaces limit 1`, [ACCORD]);
  } finally { await client.end(); }
  const pool = ouvrirBase(url.href);
  try {
    assert.deepEqual(await migrer(pool), ['005_etats_campagnes.sql', '006_revisions.sql', '007_versions_regles.sql', '008_affectations_reviewers.sql', '009_audit.sql', '010_controles_audio.sql', '011_workspaces.sql', '012_finance.sql', '013_double_revue.sql', '014_feedback.sql', '015_identite.sql', '016_affectation_automatique.sql']);
    assert.equal((await pool.query(`select "emailVerified" from auth_user where id = 'u1'`)).rows[0].emailVerified, true,
      'un compte existant reste utilisable quand la vérification du courriel est activée');
    assert.deepEqual((await pool.query('select version, seuils->>\'saturationDb\' as saturation from versions_controles_audio')).rows,
      [{ version: '1', saturation: '-0.1' }]);
    const { rows: [camp] } = await pool.query(`select etat, initiateur_type from campagnes where id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual({ etat: camp.etat, initiateur: camp.initiateur_type }, { etat: 'open', initiateur: 'plateforme' });
    const { rows: [version] } = await pool.query(`select numero, statut, prix, accord_texte from campagne_versions
      where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(version, { numero: 1, statut: 'active', prix: 100, accord_texte: ACCORD });
    const { rows: hist } = await pool.query(`select precedent, etat, auteur_id from campagne_etats where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(hist, [{ precedent: null, etat: 'open', auteur_id: null }]);
    const { rows: [tables] } = await pool.query(`select
      (select count(*)::int from contributions) as contributions,
      (select count(*)::int from revisions) as revisions,
      (select count(*)::int from affectations_reviewers) as affectations`);
    assert.deepEqual(tables, { contributions: 0, revisions: 0, affectations: 0 }, 'la migration des révisions suit celle des campagnes');
  } finally {
    await pool.end();
    await admin.query(`drop database if exists ${nom} with (force)`);
  }
});

test('audit : chaque action sensible laisse une trace en ajout seul, sans secret', async () => {
  const codeInvitation = await inviter('contributeur', 3);
  const creee = await derniereTrace('invitation.creee');
  assert.equal(creee.acteurNom, 'chef');
  assert.equal(creee.ressource, 'invitation');
  assert.equal(creee.resultat, 'succes');
  assert.deepEqual(creee.details, { role: 'contributeur', places: 3 });

  let rita = await inscrire(codeInvitation, 'rita');
  const ritaId = await idDe('rita');
  const chefId = (await appeler(chef, 'GET', 'moi')).corps.id;
  assert.deepEqual((await derniereTrace('compte.inscription')).details, { role: 'contributeur', parInvitation: true });
  assert.deepEqual((await derniereTrace('invitation.utilisee')).details, { role: 'contributeur' });

  // Un changement de rôle par un responsable est tracé ; les autres rôles et soi-même sont refusés.
  assert.equal((await appeler(rita, 'PATCH', `membres/${chefId}/role`, { role: 'contributeur' })).code, 403);
  assert.equal((await appeler(chef, 'PATCH', `membres/${chefId}/role`, { role: 'reviewer' })).code, 400);
  assert.equal((await appeler(chef, 'PATCH', `membres/${ritaId}/role`, { role: 'reviewer' })).code, 200);
  const roleModifie = await derniereTrace('membre.role_modifie');
  assert.equal(roleModifie.acteurNom, 'chef');
  assert.equal(roleModifie.ressource, `membre:${ritaId}`);
  assert.deepEqual(roleModifie.details, { nom: 'rita', de: 'contributeur', vers: 'reviewer' });

  // Nouveau mot de passe donné par un responsable, puis changement par la personne elle-même.
  const { motDePasse: motDePasseRita } = (await appeler(chef, 'POST', `membres/${ritaId}/mot-de-passe`)).corps;
  assert.equal(typeof motDePasseRita, 'string');
  const reinitialise = await derniereTrace('membre.mot_de_passe_reinitialise');
  assert.equal(reinitialise.acteurNom, 'chef');
  assert.deepEqual(reinitialise.details, { nom: 'rita', role: 'reviewer' });
  rita = cookie(await appeler(null, 'POST', 'session', { courriel: 'rita@exemple.test', motDePasse: motDePasseRita }));
  const change = await appeler(rita, 'POST', 'moi/mot-de-passe', { actuel: motDePasseRita, nouveau: 'nouveau-mot-de-passe-rita' });
  assert.equal(change.code, 200, JSON.stringify(change.corps));
  rita = cookie(change);
  assert.equal((await appeler(rita, 'GET', 'moi')).code, 200);
  assert.equal((await derniereTrace('compte.mot_de_passe')).acteurNom, 'rita');

  // Invitation annulée, compte désactivé.
  const codeAnnule = await inviter('reviewer', 1);
  assert.equal((await appeler(chef, 'DELETE', `invitations/${codeAnnule}`)).code, 200);
  assert.deepEqual((await derniereTrace('invitation.annulee')).details, { role: 'reviewer' });
  const ona = await inscrire(await inviter('contributeur'), 'ona');
  const onaId = await idDe('ona');
  assert.ok(ona);
  assert.equal((await appeler(chef, 'DELETE', `membres/${onaId}`)).code, 200);
  const desactive = await derniereTrace('membre.desactive');
  assert.equal(desactive.acteurNom, 'chef');
  assert.equal(desactive.ressource, `membre:${onaId}`);
  assert.deepEqual(desactive.details, { nom: 'ona', role: 'contributeur' });

  // Campagne : création, modification, état.
  const camp = await creerCampagne('Audit brouillon');
  assert.deepEqual((await derniereTrace('campagne.creee')).details, { campagne: 'Audit brouillon' });
  const modif = { titre: 'Audit modifié', description: 'Pour audit', langue: 'fon', prix: '150', phrases: 'Un\nDeux', textesRelus: false, accordTexte: ACCORD };
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${camp}`, modif)).code, 200);
  assert.deepEqual((await derniereTrace('campagne.modifiee')).details, { campagne: 'Audit modifié' });
  await ouvrir(camp);
  assert.deepEqual((await derniereTrace('campagne.etat')).details, { campagne: 'Audit modifié', de: 'configured', vers: 'open' });

  // Accord, affectation, décision et annulation.
  const theo = await inscrire(await inviter('contributeur'), 'theo');
  assert.equal((await appeler(theo, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const accord = await derniereTrace('accord.donne');
  assert.equal(accord.acteurNom, 'theo');
  assert.equal(accord.ressource, `campagne:${camp}`);
  assert.deepEqual(accord.details, { campagne: 'Audit modifié' });
  const voix = await envoyer(theo, 't1', randomUUID(), webm(), camp);
  assert.equal(voix.code, 201, JSON.stringify(voix.corps));
  assert.equal((await affecter(camp, ritaId)).code, 201);
  const affectation = await derniereTrace('affectation.creee');
  assert.equal(affectation.acteurNom, 'chef');
  assert.deepEqual(affectation.details, { campagne: 'Audit modifié', reviewer: 'rita', nombre: 1 });
  assert.equal((await appeler(rita, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const decision = await derniereTrace('decision.prise');
  assert.equal(decision.acteurNom, 'rita');
  assert.equal(decision.ressource, `element:${voix.id}`);
  assert.deepEqual(decision.details, { campagne: 'Audit modifié', resultat: 'accepte' });
  assert.equal((await appeler(rita, 'DELETE', `elements/${voix.id}/decision`)).code, 200);
  assert.deepEqual((await derniereTrace('decision.annulee')).details, { campagne: 'Audit modifié' });
  assert.equal((await appeler(rita, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 200);

  // Export : le serveur enregistre l'export, refuse les autres rôles et une campagne sans voix.
  const exporte = await appeler(chef, 'POST', `campagnes/${camp}/export`);
  assert.equal(exporte.code, 200, JSON.stringify(exporte.corps));
  assert.equal(exporte.corps.enregistrements, 1);
  const traceExport = await derniereTrace('export.effectue');
  assert.equal(traceExport.acteurNom, 'chef');
  assert.equal(traceExport.ressource, `campagne:${camp}`);
  assert.deepEqual(traceExport.details, { campagne: 'Audit modifié', enregistrements: 1 });
  assert.equal((await appeler(theo, 'POST', `campagnes/${camp}/export`)).code, 403);
  assert.equal((await appeler(rita, 'POST', `campagnes/${camp}/export`)).code, 403);
  assert.equal((await appeler(chef, 'POST', `campagnes/${randomUUID()}/export`)).code, 404);
  const vide = await creerCampagne('Audit vide');
  assert.equal((await appeler(chef, 'POST', `campagnes/${vide}/export`)).code, 409);

  // Retrait de l'accord.
  assert.equal((await appeler(theo, 'DELETE', `campagnes/${camp}/accord`)).code, 200);
  const retrait = await derniereTrace('accord.retire');
  assert.equal(retrait.acteurNom, 'theo');
  assert.deepEqual(retrait.details, { campagne: 'Audit modifié', voixRetirees: 1 });

  // Seul un responsable consulte l'historique.
  const dChef = await donnees(chef);
  assert.ok(Array.isArray(dChef.audit) && dChef.audit.length > 0);
  assert.equal('audit' in await donnees(theo), false);
  assert.equal('audit' in await donnees(rita), false);

  // La base refuse de modifier, d'effacer ou de vider la trace.
  await assert.rejects(base.query("update audit set action = 'invitation.creee'"), /ajout seul/);
  await assert.rejects(base.query('delete from audit'), /ajout seul/);
  await assert.rejects(base.query('truncate audit'), /ajout seul/);

  // Aucun mot de passe, code d'invitation ni contenu de voix dans la trace.
  const texteAudit = JSON.stringify((await base.query('select action, ressource, resultat, details, le from audit')).rows);
  for (const secret of ['motdepasse-test', 'nouveau-mot-de-passe-rita', motDePasseRita]) assert.ok(!texteAudit.includes(secret));
  for (const { code } of (await base.query('select code from invitations')).rows) assert.ok(!texteAudit.includes(code), 'code d\'invitation absent');
  for (const { sha256, fichier } of (await base.query('select distinct sha256, fichier from revisions')).rows) {
    assert.ok(!texteAudit.includes(sha256), 'empreinte de voix absente');
    assert.ok(!texteAudit.includes(fichier), 'nom de fichier de voix absent');
  }
});

test('audit : versions, récusation et rôle d\'un reviewer en attente', async () => {
  const chef3 = await inscrire(await inviter('responsable'), 'chef3');
  const camp = await creerCampagne('Audit versions');
  await ouvrir(camp);
  const champs = { titre: 'Audit versions', description: 'V2', langue: 'fon', prix: '200', phrases: 'Un\nDeux\nTrois', textesRelus: false,
    accordTexte: `${ACCORD} Deuxième version.`, motif: 'Nouveau tarif' };
  const proposition = await appeler(chef, 'POST', `campagnes/${camp}/versions`, { ...champs, dateEffet: new Date(Date.now() + 5000).toISOString() });
  assert.equal(proposition.code, 201, JSON.stringify(proposition.corps));
  assert.deepEqual((await derniereTrace('version.proposee')).details, { campagne: 'Audit versions', version: 2 });
  assert.equal((await appeler(chef3, 'POST', `campagnes/${camp}/versions/${proposition.corps.id}/approuver`)).code, 200);
  const approuvee = await derniereTrace('version.approuvee');
  assert.equal(approuvee.acteurNom, 'chef3');
  assert.deepEqual(approuvee.details, { campagne: 'Audit versions', version: 2 });

  const lea2 = await inscrire(await inviter('contributeur'), 'lea2');
  const rev2 = await inscrire(await inviter('reviewer'), 'rev2');
  const rev2Id = await idDe('rev2');
  assert.equal((await appeler(lea2, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const voix = await envoyer(lea2, 't1', randomUUID(), webm(), camp);
  assert.equal(voix.code, 201, JSON.stringify(voix.corps));
  assert.equal((await affecter(camp, rev2Id)).code, 201);

  // Un reviewer avec des voix en attente ne change pas de rôle.
  const bloque = await appeler(chef, 'PATCH', `membres/${rev2Id}/role`, { role: 'contributeur' });
  assert.equal(bloque.code, 409, JSON.stringify(bloque.corps));
  assert.match(bloque.corps.message, /voix en attente/);
  assert.equal((await traces('membre.role_modifie')).filter((t: any) => t.ressource === `membre:${rev2Id}`).length, 0);
  assert.equal((await appeler(chef, 'PATCH', `membres/${rev2Id}/role`, { role: 'inconnu' })).code, 400);

  // La récusation est tracée ; le motif reste dans l'affectation, pas dans la trace.
  const affectation = (await donnees(chef)).affectations.find((a: any) => a.reviewerId === rev2Id && a.elementId === voix.id);
  assert.equal((await appeler(rev2, 'POST', `affectations/${affectation.id}/recuser`, { motif: 'Lien personnel' })).code, 200);
  const recusee = await derniereTrace('affectation.recusee');
  assert.equal(recusee.acteurNom, 'rev2');
  assert.equal(recusee.ressource, `affectation:${affectation.id}`);
  assert.deepEqual(recusee.details, { campagne: 'Audit versions' });
  assert.ok(!JSON.stringify(recusee).includes('Lien personnel'));

  // La voix libérée, le changement de rôle redevient possible et tracé.
  assert.equal((await appeler(chef, 'PATCH', `membres/${rev2Id}/role`, { role: 'contributeur' })).code, 200);
  const changee = await derniereTrace('membre.role_modifie');
  assert.deepEqual(changee.details, { nom: 'rev2', de: 'reviewer', vers: 'contributeur' });
});

test('limites d\'usage : par compte et globales, message clair et prise gardée sur le téléphone', async () => {
  const a = await inscrire(await inviter('contributeur'), 'lima');
  const b = await inscrire(await inviter('contributeur'), 'lina');
  const camp = await creerCampagne('Limites d\'usage', 'Un\nDeux\nTrois');
  await ouvrir(camp);
  for (const p of [a, b]) assert.equal((await appeler(p, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const envoiSur = (application: typeof app, p: Personne, tache = 't1') => appelerSur(application, p, 'PUT',
    `elements/${randomUUID()}?campagne=${camp}&tache=${tache}&dureeMs=1500&cretes=0.1`, webm(), { 'content-type': 'audio/webm' });

  // Par compte : le premier envoi passe, le deuxième est refusé sans écrire de fichier, un autre compte passe.
  const parCompte = await creerApi(outils, { limite: 1000, limites: { envoi: { compte: 1, global: 100, fenetreMs: 1000 } } });
  assert.equal((await envoiSur(parCompte, a)).code, 201);
  const fichiersAvant = (await readdir(dossier)).length;
  const bloque = await envoiSur(parCompte, a);
  assert.equal(bloque.code, 429);
  assert.match(bloque.corps.message, /gardé sur ce téléphone/);
  assert.match(bloque.corps.message, /Réessayez dans/);
  assert.ok(Number(bloque.headers['retry-after']) >= 1);
  assert.equal((await readdir(dossier)).length, fichiersAvant, 'un envoi refusé pour limite ne laisse pas de fichier');
  assert.equal((await envoiSur(parCompte, b)).code, 201, 'la limite est propre à chaque compte');
  assert.equal((await appelerSur(parCompte, a, 'GET', 'donnees')).code, 200, 'les autres actions ne sont pas bloquées');
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal((await envoiSur(parCompte, a, 't2')).code, 201, 'la fenêtre passée, le compte peut de nouveau envoyer');
  await parCompte.close();

  // Globale : une fois le plafond global atteint, tous les comptes sont refusés pour cette action.
  const globale = await creerApi(outils, { limite: 1000, limites: { envoi: { compte: 100, global: 1, fenetreMs: 60_000 } } });
  assert.equal((await envoiSur(globale, a, 't3')).code, 201);
  const refusB = await envoiSur(globale, b, 't3');
  assert.equal(refusB.code, 429);
  assert.match(refusB.corps.message, /gardé sur ce téléphone/);
  assert.equal((await envoiSur(globale, a, 't3')).code, 429);
  await globale.close();

  // Action publique : une limite par adresse IP, avec un message adapté.
  const ouverte = await creerApi({ ...outils, config: { ...outils.config, inscriptionOuverte: true } },
    { limites: { inscription: { compte: 1, global: 100 } } });
  const personne = (nom: string) => ({ nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
  assert.equal((await appelerSur(ouverte, null, 'POST', 'inscription', personne('lim-public-1'))).code, 201);
  const refusPublic = await appelerSur(ouverte, null, 'POST', 'inscription', personne('lim-public-2'));
  assert.equal(refusPublic.code, 429);
  assert.match(refusPublic.corps.message, /Trop de créations de compte/);
  await ouverte.close();
});

test('seuil d\'espace disque : l\'envoi s\'arrête proprement sans perdre la prise', async () => {
  const contributeur = await inscrire(await inviter('contributeur'), 'disque');
  const camp = await creerCampagne('Disque plein', 'Un\nDeux');
  await ouvrir(camp);
  assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const pleine = await creerApi({ ...outils, config: { ...outils.config, espaceDisqueMinOctets: Number.MAX_SAFE_INTEGER } }, { limite: 1000 });
  const envoiSur = (application: typeof app, id: string = randomUUID()) => appelerSur(application, contributeur, 'PUT',
    `elements/${id}?campagne=${camp}&tache=t1&dureeMs=1500&cretes=0.1`, webm(), { 'content-type': 'audio/webm' });

  const avant = (await readdir(dossier)).length;
  const refus = await envoiSur(pleine);
  assert.equal(refus.code, 507);
  assert.match(refus.corps.message, /assez d'espace/);
  assert.match(refus.corps.message, /gardé sur ce téléphone/);
  assert.equal((await readdir(dossier)).length, avant, 'aucun fichier écrit quand le disque est sous le seuil');

  // Le même envoi passe dès que le seuil est respecté, puis une correction est aussi bloquée si le disque manque.
  const voixId = randomUUID();
  const voix = await envoiSur(app, voixId);
  assert.equal(voix.code, 201);
  assert.equal((await affecter(camp, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${voixId}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);
  const avantCorrection = (await readdir(dossier)).length;
  const revisionId = randomUUID();
  const correctionRefusee = await appelerSur(pleine, contributeur, 'PUT',
    `elements/${voixId}/revisions/${revisionId}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' });
  assert.equal(correctionRefusee.code, 507);
  assert.match(correctionRefusee.corps.message, /gardé sur ce téléphone/);
  assert.equal((await readdir(dossier)).length, avantCorrection);
  assert.equal((await appelerSur(app, contributeur, 'PUT',
    `elements/${voixId}/revisions/${revisionId}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' })).code, 201);
  await pleine.close();
});

test('chaque adresse de l\'API refuse les rôles non autorisés et les visiteurs sans session', async () => {
  const camp = await creerCampagne('Matrice des droits', 'Un\nDeux\nTrois');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'matrice-c');
  const reviewer = await inscrire(await inviter('reviewer'), 'matrice-r');
  const autreReviewer = await inscrire(await inviter('reviewer'), 'matrice-r2');
  const [reviewerId, autreReviewerId] = [await idDe('matrice-r'), await idDe('matrice-r2')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const voix = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  assert.equal(voix.code, 201);
  const revisionId = (await donnees(contrib)).elements.find((e: any) => e.id === voix.id).revisionId;

  const corpsCampagne = { titre: 'x', description: 'x', langue: 'fon', prix: '100', phrases: 'Un', textesRelus: false, accordTexte: ACCORD };
  const audio = { 'content-type': 'audio/webm' };
  const aucun = null;

  // Routes réservées au responsable : reviewer et contributeur reçoivent 403, visiteur 401.
  const routesResponsable: Array<[string, string, any?, Record<string, string>?]> = [
    ['POST', 'invitations', { role: 'contributeur', places: 1 }],
    ['DELETE', 'invitations/inconnu'],
    ['DELETE', `membres/${randomUUID()}`],
    ['PATCH', `membres/${randomUUID()}/role`, { role: 'contributeur' }],
    ['POST', `membres/${randomUUID()}/mot-de-passe`],
    ['POST', 'campagnes', corpsCampagne],
    ['PATCH', `campagnes/${randomUUID()}`, corpsCampagne],
    ['POST', `campagnes/${randomUUID()}/etat`, { etat: 'paused' }],
    ['POST', `campagnes/${randomUUID()}/versions`, { ...corpsCampagne, motif: 'Motif' }],
    ['POST', `campagnes/${randomUUID()}/versions/${randomUUID()}/approuver`],
    ['POST', `campagnes/${randomUUID()}/reviewers`, { reviewerId }],
    ['POST', `campagnes/${randomUUID()}/export`],
    ['POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF' }],
    ['POST', `lots/${randomUUID()}/clos`],
    ['POST', `lots/${randomUUID()}/annuler`],
    ['POST', `lots/${randomUUID()}/items/${randomUUID()}/annuler`],
    ['POST', `lots/${randomUUID()}/items/${randomUUID()}/tentatives`, { resultat: 'inconnu', preuve: 'Preuve' }],
    ['POST', `lots/${randomUUID()}/items/${randomUUID()}/rapprochements`, { resultat: 'echoue', preuve: 'Preuve' }],
    ['POST', `lots/${randomUUID()}/items/${randomUUID()}/reglements`, { reference: 'R', preuve: 'Preuve' }],
    ['POST', `reglements/${randomUUID()}/corrections`, { montant: 1, motif: 'Motif', preuve: 'Preuve' }],
    ['POST', `avis/${randomUUID()}/traite`],
  ];
  for (const [methode, url, corps] of routesResponsable) {
    for (const p of [contrib, reviewer]) assert.equal((await appeler(p, methode, url, corps)).code, 403, `${p === contrib ? 'contributeur' : 'reviewer'} refusé sur ${methode} ${url}`);
    assert.equal((await appeler(aucun, methode, url, corps)).code, 401, `visiteur refusé sur ${methode} ${url}`);
  }

  // Routes réservées au contributeur.
  const routesContributeur: Array<[string, string, any?, Record<string, string>?]> = [
    ['POST', `campagnes/${randomUUID()}/accord`],
    ['DELETE', `campagnes/${randomUUID()}/accord`],
    ['PUT', `elements/${randomUUID()}?campagne=${randomUUID()}&tache=t1&dureeMs=1500&cretes=`, webm(), audio],
    ['PUT', `elements/${randomUUID()}/revisions/${randomUUID()}?dureeMs=1500&cretes=`, webm(), audio],
  ];
  for (const [methode, url, corps, entetes] of routesContributeur) {
    for (const p of [chef, reviewer]) assert.equal((await appeler(p, methode, url, corps, entetes)).code, 403, `rôle non contributeur refusé sur ${methode} ${url}`);
    assert.equal((await appeler(aucun, methode, url, corps, entetes)).code, 401, `visiteur refusé sur ${methode} ${url}`);
  }

  // Routes réservées au reviewer.
  assert.equal((await appeler(contrib, 'POST', `affectations/${randomUUID()}/recuser`, { motif: 'Conflit' })).code, 403);
  assert.equal((await appeler(chef, 'POST', `affectations/${randomUUID()}/recuser`, { motif: 'Conflit' })).code, 403);
  assert.equal((await appeler(aucun, 'POST', `affectations/${randomUUID()}/recuser`, { motif: 'Conflit' })).code, 401);
  for (const p of [contrib, chef]) assert.equal((await appeler(p, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 403);
  assert.equal((await appeler(aucun, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 401);

  // Écoute : un visiteur est refusé, un autre contributeur et un reviewer non affecté ne voient rien.
  assert.equal((await appeler(aucun, 'GET', `elements/${voix.id}/audio`)).code, 401);
  assert.equal((await appeler(ada, 'GET', `elements/${voix.id}/audio`)).code, 404);
  assert.equal((await appeler(autreReviewer, 'GET', `elements/${voix.id}/audio`)).code, 404);
  assert.equal((await appeler(contrib, 'GET', `elements/${voix.id}/audio`)).code, 200);
  assert.equal((await appeler(chef, 'GET', `elements/${voix.id}/audio`)).code, 200);

  // Affectation, décision du reviewer, puis refus des rôles non autorisés à annuler ou récuser.
  assert.equal((await affecter(camp, reviewerId)).code, 201);
  assert.equal((await appeler(reviewer, 'GET', `elements/${voix.id}/audio`)).code, 200);
  const decide = await appeler(reviewer, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '', revision: revisionId });
  assert.equal(decide.code, 200);
  assert.equal((await appeler(aucun, 'DELETE', `elements/${voix.id}/decision`)).code, 401);
  assert.equal((await appeler(contrib, 'DELETE', `elements/${voix.id}/decision`)).code, 403);
  assert.equal((await appeler(autreReviewer, 'DELETE', `elements/${voix.id}/decision`)).code, 403);
  const affectationReviewer = (await donnees(chef)).affectations.find((a: any) => a.reviewerId === reviewerId && a.elementId === voix.id);
  assert.equal((await appeler(contrib, 'POST', `affectations/${affectationReviewer.id}/recuser`, { motif: 'Conflit' })).code, 403);
  assert.equal((await appeler(chef, 'POST', `affectations/${affectationReviewer.id}/recuser`, { motif: 'Conflit' })).code, 403);
  assert.equal((await appeler(autreReviewer, 'POST', `affectations/${affectationReviewer.id}/recuser`, { motif: 'Conflit' })).code, 404);
  assert.equal((await appeler(chef, 'DELETE', `elements/${voix.id}/decision`)).code, 200, 'le responsable peut annuler une décision');

  // Routes ouvertes à toute session : seuls les visiteurs sans session sont refusés.
  assert.equal((await appeler(aucun, 'GET', 'moi')).code, 401);
  assert.equal((await appeler(aucun, 'GET', 'donnees')).code, 401);
  assert.equal((await appeler(aucun, 'PATCH', 'moi', { nom: 'x', courriel: 'x@x.test' })).code, 401);
  assert.equal((await appeler(aucun, 'POST', 'moi/mot-de-passe', { actuel: 'x', nouveau: 'y' })).code, 401);
  assert.equal((await appeler(aucun, 'POST', 'avis', { texte: 'Un avis', page: 'compte' })).code, 401);
  assert.equal((await appeler(aucun, 'GET', `elements/${voix.id}/audio`)).code, 401);
});

test('contrôles du son : mesurés sur le serveur, alertes montrées au reviewer, jamais de décision sur une voix lisible', async () => {
  const camp = await creerCampagne('Contrôles du son');
  await ouvrir(camp);
  const son = await inscrire(await inviter('contributeur'), 'son');
  assert.equal((await appeler(son, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const normal = await envoyer(son, 't1', randomUUID(), audioNormal, camp);
  const silence = await envoyer(son, 't2', randomUUID(), audioSilence, camp);
  const sature = await envoyer(son, 't3', randomUUID(), audioSature, camp);
  for (const envoi of [normal, silence, sature]) assert.equal(envoi.code, 201);
  const revisions = (await donnees(son)).elements.filter((e: any) => [normal.id, silence.id, sature.id].includes(e.id));
  const [rNormal, rSilence, rSature] = ['', '', ''].map((_, i) => revisions.find((e: any) => e.id === [normal.id, silence.id, sature.id][i]).revisionId);

  const [controleNormal] = await attendreControle(rNormal);
  assert.equal(controleNormal.statut, 'termine');
  assert.equal(controleNormal.version_controles, VERSION_CONTROLES);
  assert.ok(Math.abs(controleNormal.duree_ms - 1500) <= 120, `durée mesurée ${controleNormal.duree_ms}`);
  assert.ok(Number(controleNormal.volume_db) < -5 && Number(controleNormal.volume_db) > -40);
  assert.equal(controleNormal.sature, false);
  assert.deepEqual(controleNormal.alertes, []);

  const [controleSilence] = await attendreControle(rSilence);
  assert.equal(controleSilence.statut, 'termine');
  assert.ok(controleSilence.alertes.includes('silence'));
  assert.ok(controleSilence.alertes.includes('volume_faible'));
  assert.ok(controleSilence.silence_ms >= 1800);
  assert.equal(controleSilence.version_controles, VERSION_CONTROLES);

  const [controleSature] = await attendreControle(rSature);
  assert.equal(controleSature.statut, 'termine');
  assert.equal(controleSature.sature, true);
  assert.ok(controleSature.alertes.includes('saturation'));

  const apres = await donnees(son);
  assert.ok(apres.elements.filter((e: any) => [normal.id, silence.id, sature.id].includes(e.id)).every((e: any) => e.statut === 'envoye'),
    'un contrôle ne prend pas la décision d\'accepter ou rejeter une voix lisible');
  const eNormal = apres.elements.find((e: any) => e.id === normal.id);
  assert.equal(eNormal.controle.versionControles, VERSION_CONTROLES);
  assert.equal(eNormal.controle.dureeMs, controleNormal.duree_ms);
  assert.equal(apres.controles.filter((c: any) => c.revisionId === rNormal).length, 1);

  assert.equal((await affecter(camp, jugeId)).code, 201);
  const vu = await donnees(juge);
  const vuSilence = vu.elements.find((e: any) => e.id === silence.id);
  assert.ok(vuSilence.alertesControles.includes('silence'));
  assert.ok(vu.controles.some((c: any) => c.revisionId === rSilence && c.versionControles === VERSION_CONTROLES));
  assert.equal((await appeler(juge, 'POST', `elements/${normal.id}/decision`, { accepte: true, motif: '', revision: rNormal })).code, 200,
    'le reviewer peut accepter une voix lisible malgré les contrôles');
});

test('relancer les contrôles ajoute un résultat sans effacer l\'ancien', async () => {
  const camp = await creerCampagne('Relance des contrôles');
  await ouvrir(camp);
  const son = await inscrire(await inviter('contributeur'), 'son2');
  assert.equal((await appeler(son, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const voix = await envoyer(son, 't1', randomUUID(), audioNormal, camp);
  assert.equal(voix.code, 201);
  const revisionId = (await donnees(son)).elements.find((e: any) => e.id === voix.id).revisionId;
  const [premier] = await attendreControle(revisionId);
  assert.equal((await affecter(camp, jugeId)).code, 201);

  assert.equal((await appeler(son, 'POST', `elements/${voix.id}/controles`, { revision: revisionId })).code, 403);
  assert.equal((await appeler(chef, 'POST', `elements/${voix.id}/controles`, { revision: revisionId })).code, 200);
  const controles = await attendreControle(revisionId, 2);
  assert.equal(controles.length, 2);
  assert.notEqual(controles[0].id, controles[1].id);
  assert.ok(controles.some((c) => c.id === premier.id), 'l\'ancien résultat reste');
  assert.ok(controles.every((c) => c.version_controles === VERSION_CONTROLES));
  assert.ok(controles.every((c) => c.statut === 'termine'));
  assert.equal((await base.query('select count(*)::int as n from controles_audio where revision_id = $1', [revisionId])).rows[0].n, 2);

  // Un reviewer affecté peut aussi relancer ; la base refuse d'effacer ou modifier un résultat.
  assert.equal((await appeler(juge, 'POST', `elements/${voix.id}/controles`, {})).code, 200);
  await attendreControle(revisionId, 3);
  await assert.rejects(base.query('delete from controles_audio'), /ajout seul/);
  await assert.rejects(base.query("update controles_audio set motif = 'x'"), /ajout seul/);
});

test('un fichier illisible est refusé avec un motif compréhensible', async () => {
  const camp = await creerCampagne('Son illisible');
  await ouvrir(camp);
  const son = await inscrire(await inviter('contributeur'), 'son3');
  assert.equal((await appeler(son, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const illisible = await envoyer(son, 't1', randomUUID(), Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(200, 7)]), camp);
  assert.equal(illisible.code, 201);
  const revisionId = (await donnees(son)).elements.find((e: any) => e.id === illisible.id).revisionId;
  const [controle] = await attendreControle(revisionId);
  assert.equal(controle.statut, 'illisible');
  assert.match(controle.motif, /illisible/i);
  assert.equal(controle.version_controles, VERSION_CONTROLES);
  const { rows: [revision] } = await base.query('select statut, motif, decide_le from revisions where id = $1', [revisionId]);
  assert.equal(revision.statut, 'rejete');
  assert.match(revision.motif, /illisible/i);
  assert.ok(revision.decide_le);
  const element = (await donnees(son)).elements.find((e: any) => e.id === illisible.id);
  assert.equal(element.statut, 'rejete');
  assert.match(element.motif, /illisible/i);
  const { rows: [decision] } = await base.query('select auteur_id, resultat, motif from decisions where revision_id = $1 order by id desc limit 1', [revisionId]);
  assert.equal(decision.auteur_id, null);
  assert.equal(decision.resultat, 'rejete');
  assert.match(decision.motif, /illisible/i);
});

test('un travail de contrôle interrompu par un redémarrage est repris', async () => {
  const camp = await creerCampagne('Reprise des contrôles');
  await ouvrir(camp);
  const son = await inscrire(await inviter('contributeur'), 'son4');
  assert.equal((await appeler(son, 'POST', `campagnes/${camp}/accord`)).code, 201);
  await outils.controles.arreter();
  const voix = await envoyer(son, 't1', randomUUID(), audioNormal, camp);
  assert.equal(voix.code, 201);
  const revisionId = (await donnees(son)).elements.find((e: any) => e.id === voix.id).revisionId;
  // Le travail est mis en file par un producteur, puis le serveur s'arrête avant de le traiter.
  const producteur = creerControles({ base: outils.base, config: outils.config, voix: outils.voix, travailleur: false });
  await producteur.demarrer();
  assert.ok(await producteur.planifier(revisionId, null));
  await producteur.arreter();
  await new Promise((ok) => { setTimeout(ok, 300); });
  assert.equal((await base.query('select count(*)::int as n from controles_audio where revision_id = $1', [revisionId])).rows[0].n, 0);
  // Au redémarrage, la file PostgreSQL reprend la tâche restée en attente.
  await outils.controles.demarrer();
  const controles = await attendreControle(revisionId);
  assert.equal(controles.length, 1);
  assert.equal(controles[0].statut, 'termine');
  assert.equal(controles[0].version_controles, VERSION_CONTROLES);
});

test('espaces : plusieurs rôles par membre, et chaque adresse API reste dans son espace', async () => {
  const espaceA = (await appeler(chef, 'GET', 'moi')).corps.espaceId;
  const creeB = await appeler(chef, 'POST', 'espaces', { nom: 'Espace B #33' });
  assert.equal(creeB.code, 201, JSON.stringify(creeB.corps));
  const espaceB = creeB.corps.id;
  const dansB = (p: Personne, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
    appeler(p, method, url, corps, { 'x-espace': espaceB, ...headers });

  // Un compte de l'espace B, et un compte de A ajouté à B avec un autre rôle.
  const revB = await inscrire((await dansB(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 })).corps.code, 'rev33b');
  const revBId = (await appeler(revB, 'GET', 'moi')).corps.id;
  const a33 = await inscrire(await inviter('contributeur', 2), 'a33');
  const a33Id = (await appeler(a33, 'GET', 'moi')).corps.id;
  const ajout = await dansB(chef, 'POST', 'membres', { membreId: a33Id, role: 'reviewer' });
  assert.equal(ajout.code, 201, JSON.stringify(ajout.corps));
  const parleur = await inscrire((await dansB(chef, 'POST', 'invitations', { role: 'contributeur', places: 1 })).corps.code, 'par33b');

  const moiA = (await appeler(a33, 'GET', 'moi')).corps;
  const moiB = (await dansB(a33, 'GET', 'moi')).corps;
  assert.deepEqual({ role: moiA.role, espaceId: moiA.espaceId }, { role: 'contributeur', espaceId: espaceA });
  assert.deepEqual({ role: moiB.role, espaceId: moiB.espaceId }, { role: 'reviewer', espaceId: espaceB });
  assert.equal(moiA.espaces.length, 2);
  assert.equal((await dansB(a33, 'GET', 'moi', undefined, { 'x-espace': randomUUID() })).code, 403,
    'un espace demandé qui n\'est pas le sien est refusé');
  assert.equal((await appeler(chef, 'POST', 'espaces', { nom: '   ' })).code, 400);

  // Une campagne et une voix dans l'espace B.
  const corpsCampagne = { titre: 'Campagne B', description: 'B', langue: 'fon', prix: '100', phrases: 'Un\nDeux', textesRelus: false, accordTexte: ACCORD };
  const creeCampB = await dansB(chef, 'POST', 'campagnes', corpsCampagne);
  assert.equal(creeCampB.code, 201, JSON.stringify(creeCampB.corps));
  const campB = creeCampB.corps.id;
  assert.equal((await dansB(chef, 'POST', `campagnes/${campB}/etat`, { etat: 'configured' })).code, 200);
  assert.equal((await dansB(chef, 'POST', `campagnes/${campB}/etat`, { etat: 'open' })).code, 200);
  assert.equal((await dansB(parleur, 'POST', `campagnes/${campB}/accord`)).code, 201);
  const elemB = randomUUID();
  const envoiB = await dansB(parleur, 'PUT', `elements/${elemB}?campagne=${campB}&tache=t1&dureeMs=1500&cretes=0.1,0.5`, webm(), { 'content-type': 'audio/webm' });
  assert.equal(envoiB.code, 201, JSON.stringify(envoiB.corps));
  const revBId2 = (await donnees(parleur)).elements.find((e: any) => e.id === elemB).revisionId;
  assert.equal((await dansB(chef, 'POST', `campagnes/${campB}/reviewers`, { reviewerId: revBId })).code, 201);
  assert.equal((await dansB(revB, 'POST', `elements/${elemB}/decision`, { accepte: true, motif: '' })).code, 200);

  // Le responsable de A, même avec la session active, ne voit rien de B.
  const donneesA = await donnees(chef);
  assert.ok(!donneesA.campagnes.some((c: any) => c.id === campB));
  assert.ok(!donneesA.elements.some((e: any) => e.id === elemB));
  assert.ok(!donneesA.contributions.some((c: any) => c.campagneId === campB));
  const donneesB = await dansB(chef, 'GET', 'donnees');
  assert.ok(donneesB.corps.campagnes.some((c: any) => c.id === campB));
  // a33 est contributeur dans A et reviewer dans B : ses deux vues restent séparées.
  const vuA33 = await donnees(a33);
  assert.ok(!vuA33.campagnes.some((c: any) => c.id === campB));
  assert.ok(!vuA33.elements.some((e: any) => e.id === elemB));
  assert.ok(!(await donnees(revB)).campagnes.some((c: any) => c.id === campagne));

  // Chaque adresse de l'API qui vise B répond comme si la ressource n'existait pas.
  const dateFuture = new Date(Date.now() + 60_000).toISOString();
  const versionB = (await dansB(chef, 'GET', 'donnees')).corps.campagnes.find((c: any) => c.id === campB).versionId;
  const refus: Array<[string, string, any?]> = [
    ['PATCH', `campagnes/${campB}`, { ...corpsCampagne, titre: 'Volée' }],
    ['POST', `campagnes/${campB}/etat`, { etat: 'paused' }],
    ['POST', `campagnes/${campB}/versions`, { ...corpsCampagne, motif: 'Volée', dateEffet: dateFuture }],
    ['POST', `campagnes/${campB}/versions/${versionB}/approuver`],
    ['POST', `campagnes/${campB}/reviewers`, { reviewerId: revBId }],
    ['POST', `campagnes/${campB}/gestionnaires`, { membreId: revBId }],
    ['DELETE', `campagnes/${campB}/gestionnaires/${randomUUID()}`],
    ['POST', `campagnes/${campB}/commanditaires`, { nom: 'Sponsor volé' }],
    ['POST', `campagnes/${campB}/acces`, { beneficiaireType: 'membre', beneficiaireId: revBId, expireLe: dateFuture, motif: 'Vol' }],
    ['DELETE', `campagnes/${campB}/acces/${randomUUID()}`],
    ['POST', `campagnes/${campB}/export`],
    ['GET', `campagnes/${campB}/resultats`],
    ['GET', `elements/${elemB}/audio`],
    ['POST', `elements/${elemB}/decision`, { accepte: true, motif: '' }],
    ['DELETE', `elements/${elemB}/decision`],
    ['POST', `elements/${elemB}/controles`, {}],
    ['PATCH', `membres/${revBId}/role`, { role: 'contributeur' }],
    ['DELETE', `membres/${revBId}`],
    ['POST', `membres/${revBId}/mot-de-passe`],
  ];
  for (const [methode, url, corps] of refus) {
    const r = await appeler(chef, methode, url, corps);
    assert.ok([403, 404].includes(r.code), `${methode} ${url} depuis A : ${r.code} ${JSON.stringify(r.corps)}`);
  }
  for (const [methode, url, corps] of [
    ['POST', `campagnes/${campB}/accord`],
    ['DELETE', `campagnes/${campB}/accord`],
  ] as Array<[string, string, any?]>) {
    assert.ok([403, 404].includes((await appeler(a33, methode, url, corps)).code), `${methode} ${url}`);
  }
  const audio = { 'content-type': 'audio/webm' };
  assert.equal((await appeler(a33, 'PUT', `elements/${elemB}?campagne=${campB}&tache=t1&dureeMs=1500&cretes=`, webm(), audio)).code, 404,
    'un identifiant d\'élément d\'un autre espace reste introuvable');
  assert.equal((await appeler(a33, 'PUT', `elements/${elemB}/revisions/${revBId2}?dureeMs=1500&cretes=`, webm(), audio)).code, 404);
  // Un lien d'invitation de B n'est pas annulé depuis A.
  const codeInvB = (await dansB(chef, 'POST', 'invitations', { role: 'contributeur', places: 1 })).corps.code;
  assert.equal((await appeler(chef, 'DELETE', `invitations/${codeInvB}`)).code, 200);
  assert.equal((await appeler(null, 'POST', 'invitation', { code: codeInvB })).code, 200);
  // Le responsable de B, avec son espace actif, voit bien les résultats.
  assert.equal((await dansB(chef, 'GET', `campagnes/${campB}/resultats`)).code, 200);
  assert.equal((await dansB(revB, 'GET', `campagnes/${campB}/resultats`)).code, 403, 'un reviewer sans autorisation ne voit pas les résultats');
});

test('campagne : initiateur, gestionnaires mandatés, commanditaires et accès révocables', async () => {
  const creeC = await appeler(chef, 'POST', 'espaces', { nom: 'Espace C #33' });
  assert.equal(creeC.code, 201);
  const espaceC = creeC.corps.id;
  const dansC = (p: Personne, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
    appeler(p, method, url, corps, { 'x-espace': espaceC, ...headers });
  const mgr = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 })).corps.code, 'mgr33');
  const mgrId = (await appeler(mgr, 'GET', 'moi')).corps.id;
  const lect = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 })).corps.code, 'lect33');
  const lectId = (await appeler(lect, 'GET', 'moi')).corps.id;
  const parleur = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'contributeur', places: 1 })).corps.code, 'par33');
  const ext = await inscrire(await inviter('contributeur'), 'ext33');
  const extId = (await appeler(ext, 'GET', 'moi')).corps.id;

  const corpsCampagne = { description: 'C', langue: 'fon', prix: '100', phrases: 'Un\nDeux', textesRelus: false, accordTexte: ACCORD };
  // Initiateur : un membre de l'espace, ou l'espace lui-même ; jamais un membre d'un autre espace.
  const rCamp = await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Camp C', initiateurType: 'membre', initiateurId: mgrId });
  assert.equal(rCamp.code, 201, JSON.stringify(rCamp.corps));
  const campC = rCamp.corps.id;
  const cree = (await dansC(chef, 'GET', 'donnees')).corps.campagnes.find((c: any) => c.id === campC);
  assert.equal(cree.initiateurType, 'membre');
  assert.equal(cree.initiateurMembreId, mgrId);
  assert.equal((await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Initiateur externe', initiateurType: 'membre', initiateurId: extId })).code, 400);
  const rEspace = await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Camp C2', initiateurType: 'espace', initiateurId: espaceC });
  assert.equal(rEspace.code, 201);
  const cree2 = (await dansC(chef, 'GET', 'donnees')).corps.campagnes.find((c: any) => c.id === rEspace.corps.id);
  assert.equal(cree2.initiateurType, 'espace');
  assert.equal(cree2.initiateurEspaceId, espaceC);

  // Mandat explicite : sans mandat, un membre non responsable ne gère pas la campagne.
  const modif = { ...corpsCampagne, titre: 'Camp C modifiée' };
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, modif)).code, 403);
  const mandat = await dansC(chef, 'POST', `campagnes/${campC}/gestionnaires`,
    { membreId: mgrId, perimetre: 'Configuration', expireLe: new Date(Date.now() + 3600_000).toISOString() });
  assert.equal(mandat.code, 201, JSON.stringify(mandat.corps));
  const mandatId = mandat.corps.id;
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, modif)).code, 200);
  const vuMandat = (await dansC(chef, 'GET', 'donnees')).corps.gestionnaires.find((g: any) => g.id === mandatId);
  assert.equal(vuMandat.membreId, mgrId);
  assert.equal(vuMandat.perimetre, 'Configuration');
  assert.ok((await dansC(mgr, 'GET', 'donnees')).corps.gestionnaires.some((g: any) => g.id === mandatId));
  assert.equal((await dansC(chef, 'DELETE', `campagnes/${campC}/gestionnaires/${mandatId}`)).code, 200);
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, { ...modif, titre: 'Après révocation' })).code, 403);
  // Nouveau mandat, puis ouverture et expiration.
  const mandat2 = await dansC(chef, 'POST', `campagnes/${campC}/gestionnaires`, { membreId: mgrId });
  assert.equal(mandat2.code, 201);
  assert.equal((await dansC(mgr, 'POST', `campagnes/${campC}/etat`, { etat: 'configured' })).code, 200);
  assert.equal((await dansC(mgr, 'POST', `campagnes/${campC}/etat`, { etat: 'open' })).code, 200);

  // Commanditaire : ajouté par le gestionnaire mandaté, il finance mais n'obtient aucun accès.
  assert.equal((await dansC(parleur, 'POST', `campagnes/${campC}/accord`)).code, 201);
  const elemC = randomUUID();
  const envoiC = await dansC(parleur, 'PUT', `elements/${elemC}?campagne=${campC}&tache=t1&dureeMs=1500&cretes=0.1`, webm(), { 'content-type': 'audio/webm' });
  assert.equal(envoiC.code, 201, JSON.stringify(envoiC.corps));
  assert.equal((await dansC(chef, 'POST', `campagnes/${campC}/reviewers`, { reviewerId: lectId })).code, 201);
  assert.equal((await dansC(lect, 'POST', `elements/${elemC}/decision`, { accepte: true, motif: '' })).code, 200);
  const sponsor = await dansC(mgr, 'POST', `campagnes/${campC}/commanditaires`,
    { nom: 'Sponsor Externe', type: 'personne', role: 'financeur', montantEngage: 5000, devise: 'XOF', membreId: extId });
  assert.equal(sponsor.code, 201, JSON.stringify(sponsor.corps));
  const vuSponsor = (await dansC(chef, 'GET', 'donnees')).corps.commanditaires.find((c: any) => c.id === sponsor.corps.id);
  assert.equal(vuSponsor.membreId, extId);
  assert.equal(vuSponsor.role, 'financeur');
  assert.equal(vuSponsor.montantEngage, 5000);

  // Le mandat expiré ne permet plus de gérer à la demande suivante.
  await base.query(`update gestionnaires_campagne set mandat_le = now() - interval '2 hours', expire_le = now() - interval '1 hour' where id = $1`, [mandat2.corps.id]);
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, { ...modif, titre: 'Mandat expiré' })).code, 403);

  const sansAcces = async () => {
    for (const [methode, url, corps] of [
      ['GET', `campagnes/${campC}/resultats`],
      ['POST', `campagnes/${campC}/export`],
      ['GET', `elements/${elemC}/audio`],
    ] as Array<[string, string, any?]>) {
      const r = await appeler(ext, methode, url, corps);
      assert.ok([403, 404].includes(r.code), `sans accès ${methode} ${url} : ${r.code}`);
    }
    const d = await donnees(ext);
    assert.ok(!d.campagnes.some((c: any) => c.id === campC));
    assert.ok(!d.elements.some((e: any) => e.id === elemC));
  };
  await sansAcces();
  // Même membre de l'espace, un commanditaire ne peut pas être reviewer de sa campagne.
  const elem2 = randomUUID();
  assert.equal((await dansC(parleur, 'PUT', `elements/${elem2}?campagne=${campC}&tache=t2&dureeMs=1500&cretes=0.2`, webm(), { 'content-type': 'audio/webm' })).code, 201);
  assert.equal((await dansC(chef, 'POST', 'membres', { membreId: extId, role: 'reviewer' })).code, 201);
  const refusSponsor = await dansC(chef, 'POST', `campagnes/${campC}/reviewers`, { reviewerId: extId });
  assert.equal(refusSponsor.code, 403);
  assert.match(refusSponsor.corps.message, /commanditaire|gestionnaire/);
  await sansAcces();

  // Autorisation explicite : elle ouvre les résultats et l'export, jusqu'à sa révocation.
  const future = new Date(Date.now() + 3600_000).toISOString();
  const grant = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'membre', beneficiaireId: extId, permissions: ['resultats', 'exports'], expireLe: future, motif: 'Besoin explicite' });
  assert.equal(grant.code, 201, JSON.stringify(grant.corps));
  const resultats = await appeler(ext, 'GET', `campagnes/${campC}/resultats`);
  assert.equal(resultats.code, 200, JSON.stringify(resultats.corps));
  assert.ok(resultats.corps.elements.some((e: any) => e.id === elemC));
  assert.ok(!JSON.stringify(resultats.corps).includes('par33'));
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 200);
  assert.equal((await dansC(chef, 'DELETE', `campagnes/${campC}/acces/${grant.corps.id}`)).code, 200);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 403, 'un accès révoqué ne marche plus à la demande suivante');
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 403);
  const vues = (await dansC(chef, 'GET', 'donnees')).corps.autorisations;
  assert.ok(vues.some((a: any) => a.id === grant.corps.id && a.revoqueLe));

  // Autorisation limitée dans le temps : elle s'arrête à l'expiration.
  const grant2 = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'membre', beneficiaireId: extId, permissions: ['resultats'], expireLe: future, motif: 'Consultation' });
  assert.equal(grant2.code, 201);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 200);
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 403, 'une permission exports manquante refuse l\'export');
  await base.query(`update autorisations_acces set accorde_le = now() - interval '2 hours', expire_le = now() - interval '1 hour' where id = $1`, [grant2.corps.id]);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 403, 'un accès expiré ne marche plus à la demande suivante');

  // Autorisation au bénéfice d'un espace : ses membres en profitent, pas les autres.
  const espaceExt = (await appeler(ext, 'GET', 'moi')).corps.espaces.find((e: any) => e.role === 'contributeur').id;
  const grant3 = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'espace', beneficiaireId: espaceExt, permissions: ['resultats'], expireLe: future, motif: 'Espace partenaire' });
  assert.equal(grant3.code, 201, JSON.stringify(grant3.corps));
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 200);
  assert.equal((await appeler(mgr, 'GET', `campagnes/${campC}/resultats`)).code, 403);
});

test('finance : somme due, lot homogène, inconnu bloquant, règlement unique et correction en ajout seul', async () => {
  const camp = await creerCampagne('Finance');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'fin-ada');
  const contribId = await idDe('fin-ada');
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const [v1, v2] = [await envoyer(contrib, 't1', randomUUID(), webm(), camp), await envoyer(contrib, 't2', randomUUID(), webm(), camp)];
  assert.equal((await affecter(camp, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${v2.id}/decision`, { accepte: true, motif: '' })).code, 200);

  const d = await donnees(chef);
  const p1 = d.sommesDues.find((s: any) => s.elementId === v1.id);
  const p2 = d.sommesDues.find((s: any) => s.elementId === v2.id);
  for (const p of [p1, p2]) {
    const element = d.elements.find((e: any) => e.id === p.elementId);
    assert.equal(p.beneficiaireId, contribId);
    assert.equal(p.montant, 150);
    assert.equal(p.devise, 'XOF');
    assert.equal(p.revisionId, element.revisionId, 'la somme due garde la révision acceptée');
    assert.equal(p.versionId, element.versionId, 'la somme due garde la version du barème');
    assert.equal(p.statut, 'du');
  }

  // Deux demandes en même temps ne placent la somme due que dans un seul lot actif.
  const course = await Promise.all([1, 2].map(() => appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [p2.id] })));
  assert.deepEqual(course.map((r) => r.code).sort(), [201, 409]);
  const lotGagnant = course.find((r) => r.code === 201)!;
  assert.equal((await appeler(chef, 'POST', `lots/${lotGagnant.corps.id}/annuler`)).code, 200);
  assert.equal((await donnees(chef)).sommesDues.find((s: any) => s.id === p2.id).statut, 'du', 'annuler le lot libère la somme due');
  assert.equal((await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'USD', sommes: [p1.id] })).code, 409, 'un lot n\'accepte qu\'une devise');
  assert.equal((await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'USD' })).code, 409, 'aucune somme due dans cette devise');

  // Les autres rôles ne notent ni lots ni paiements.
  assert.equal((await appeler(contrib, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [p1.id] })).code, 403);
  assert.equal((await appeler(juge, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [p1.id] })).code, 403);
  assert.equal((await appeler(null, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [p1.id] })).code, 401);

  const lot = await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [p1.id] });
  assert.equal(lot.code, 201, JSON.stringify(lot.corps));
  const lotId = lot.corps.id;
  const itemId = (await donnees(chef)).lotsPaiementItems.find((i: any) => i.lotId === lotId).id;

  // Un résultat inconnu bloque toute nouvelle tentative, le règlement, la clôture et l'annulation.
  const inconnue = await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/tentatives`, { resultat: 'inconnu', reference: 'MM-1', preuve: 'Relevé en attente' });
  assert.equal(inconnue.code, 201, JSON.stringify(inconnue.corps));
  const bloquees = await Promise.all([
    appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/tentatives`, { resultat: 'reussi', reference: 'MM-2', preuve: 'Reçu' }),
    appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/reglements`, { reference: 'MM-1', preuve: 'Reçu' }),
    appeler(chef, 'POST', `lots/${lotId}/clos`),
    appeler(chef, 'POST', `lots/${lotId}/annuler`),
  ]);
  for (const r of bloquees) {
    assert.equal(r.code, 409);
    assert.match(r.corps.message, /inconnu/);
  }
  assert.equal((await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/rapprochements`, { resultat: 'echoue', reference: 'MM-1', preuve: 'Relevé : échec' })).code, 201);
  const reussi = await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/tentatives`, { resultat: 'reussi', reference: 'MM-2', preuve: 'Reçu signé' });
  assert.equal(reussi.code, 201, JSON.stringify(reussi.corps));
  assert.equal((await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/tentatives`, { resultat: 'echoue', reference: 'MM-3', preuve: 'Relevé' })).code, 409, 'une tentative réussie n\'est pas rejouée');

  const reglement = await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/reglements`, { reference: 'MM-2', preuve: 'Reçu signé' });
  assert.equal(reglement.code, 201, JSON.stringify(reglement.corps));
  const reglementId = reglement.corps.id;
  assert.equal((await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/reglements`, { reference: 'MM-4', preuve: 'Autre reçu' })).code, 409, 'jamais réglée deux fois');
  assert.equal((await appeler(chef, 'POST', `lots/${lotId}/items/${itemId}/tentatives`, { resultat: 'inconnu', preuve: 'Nouvelle' })).code, 409);

  // Une correction ajoute une écriture ; le règlement, la tentative et la somme restent intacts.
  assert.equal((await appeler(chef, 'POST', `reglements/${reglementId}/corrections`, { montant: 50, motif: 'Erreur de numéro', preuve: 'Note corrigée' })).code, 201);
  const trop = await appeler(chef, 'POST', `reglements/${reglementId}/corrections`, { montant: 101, motif: 'Trop', preuve: 'Note' });
  assert.equal(trop.code, 400);
  assert.match(trop.corps.message, /dépasse/);
  const { rows: [reg] } = await base.query('select montant_regle, frais, devise, reference_externe, preuve from reglements where id = $1', [reglementId]);
  assert.deepEqual(reg, { montant_regle: 150, frais: 0, devise: 'XOF', reference_externe: 'MM-2', preuve: 'Reçu signé' });
  assert.deepEqual((await base.query('select montant, motif, preuve from corrections_reglement where reglement_id = $1', [reglementId])).rows,
    [{ montant: 50, motif: 'Erreur de numéro', preuve: 'Note corrigée' }]);
  for (const requete of [
    "update reglements set preuve = 'x'", 'delete from reglements',
    "update tentatives_paiement set resultat = 'reussi'", 'delete from tentatives_paiement',
    'delete from rapprochements_paiement', "update corrections_reglement set montant = 10", 'delete from corrections_reglement',
  ]) await assert.rejects(base.query(requete), /ajout seul/);
  assert.equal((await appeler(chef, 'POST', `lots/${lotId}/clos`)).code, 200);
  assert.equal((await base.query('select statut from lots_paiement where id = $1', [lotId])).rows[0].statut, 'termine');

  // Le contributeur voit ce qui est dû et ce qui est payé ; le reviewer ne voit pas les sommes dues.
  const vu = await donnees(contrib);
  const maSomme = vu.sommesDues.find((s: any) => s.id === p1.id);
  const monReglement = vu.reglements.find((r: any) => r.id === reglementId);
  assert.equal(maSomme.statut, 'regle');
  assert.equal(monReglement.montantRegle, 150);
  assert.equal(monReglement.corrige, 50);
  assert.deepEqual((await donnees(juge)).sommesDues, []);

  // L'audit garde les opérations de paiement sans recopier les preuves.
  for (const action of ['somme.creee', 'lot.cree', 'tentative.enregistree', 'rapprochement.enregistre', 'reglement.enregistre', 'reglement.corrige', 'lot.annule', 'lot.clos']) {
    assert.ok((await traces(action)).length > 0, `trace ${action}`);
  }
  assert.deepEqual((await derniereTrace('reglement.corrige')).details, { montant: 50, devise: 'XOF' });
  const journal = JSON.stringify(await traces());
  for (const secret of ['Relevé en attente', 'Reçu signé', 'Relevé : échec', 'Note corrigée']) assert.ok(!journal.includes(secret), 'preuve absente de l\'audit');
});

test('finance : 100 paiements, 95 réussis et 5 échoués, sans double règlement', async () => {
  const phrases = Array.from({ length: 100 }, (_, i) => `Phrase ${i + 1}`).join('\n');
  const camp = await creerCampagne('Cent paiements', phrases);
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'cent-ada');
  const contribId = await idDe('cent-ada');
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const { rows: [accord] } = await base.query('select id from accords where campagne_id = $1 and contributeur_id = $2 and retire_le is null', [camp, contribId]);
  const { rows: [version] } = await base.query('select id from campagne_versions where campagne_id = $1 order by numero desc limit 1', [camp]);
  const contributionId = randomUUID();
  const elementIds = Array.from({ length: 100 }, () => randomUUID());
  const sha = 'b'.repeat(64);
  const client = await base.connect();
  try {
    await client.query('begin');
    await client.query(`insert into contributions (id, campagne_id, tache_id, contributeur_id, accord_id, version_id)
      values ($1, $2, 't1', $3, $4, $5)`, [contributionId, camp, contribId, accord.id, version.id]);
    for (let i = 0; i < 100; i += 1) {
      const elementId = elementIds[i];
      const revisionId = randomUUID();
      await client.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, statut,
          decide_le, mime, duree_ms, octets, sha256, cretes, fichier, contribution_id, revision_courante_id, version_id)
        values ($1, $2, $3, $4, $5, 150, 'XOF', 'accepte', now(), 'audio/webm', 1500, 300, $6, '[0.5]'::jsonb, $7, $8, $9, $10)`,
      [elementId, camp, `t${i + 1}`, contribId, accord.id, sha, `cent-${elementId}.webm`, contributionId, revisionId, version.id]);
      await client.query(`insert into revisions (id, element_id, numero, soumise_le, soumise_par, mime, duree_ms, octets, sha256,
          cretes, fichier, statut, decide_le, est_courante, version_id)
        values ($1, $2, 1, now(), $3, 'audio/webm', 1500, 300, $4, '[0.5]'::jsonb, $5, 'accepte', now(), true, $6)`,
      [revisionId, elementId, contribId, sha, `cent-${revisionId}.webm`, version.id]);
      await client.query(`insert into decisions (element_id, revision_id, auteur_id, resultat) values ($1, $2, $3, 'accepte')`,
        [elementId, revisionId, jugeId]);
      await client.query(`insert into sommes_dues (element_id, revision_id, beneficiaire_id, montant, devise, version_id)
        values ($1, $2, $3, 150, 'XOF', $4)`, [elementId, revisionId, contribId, version.id]);
    }
    await client.query('commit');
  } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }

  const sommes = (await base.query(`select id from sommes_dues where element_id = any($1::uuid[]) order by element_id`, [elementIds])).rows.map((r: any) => r.id);
  assert.equal(sommes.length, 100);
  const lot = await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes });
  assert.equal(lot.code, 201, JSON.stringify(lot.corps));
  assert.equal(lot.corps.elements, 100);
  const lotId = lot.corps.id;
  const items = (await base.query('select id from lots_paiement_items where lot_id = $1 order by id', [lotId])).rows.map((r: any) => r.id);
  assert.equal(items.length, 100);

  for (let i = 0; i < 100; i += 1) {
    const tentative = await appeler(chef, 'POST', `lots/${lotId}/items/${items[i]}/tentatives`, {
      resultat: i < 95 ? 'reussi' : 'echoue', reference: `OP-${i + 1}`, preuve: `Preuve ${i + 1}`,
    });
    assert.equal(tentative.code, 201, JSON.stringify(tentative.corps));
    if (i < 95) {
      const corps = { reference: `OP-${i + 1}`, preuve: `Reçu ${i + 1}` };
      if (i === 0) { // deux règlements en même temps : un seul passe
        const deux = await Promise.all([1, 2].map(() => appeler(chef, 'POST', `lots/${lotId}/items/${items[i]}/reglements`, corps)));
        assert.deepEqual(deux.map((r) => r.code).sort(), [201, 409]);
      } else {
        const reglement = await appeler(chef, 'POST', `lots/${lotId}/items/${items[i]}/reglements`, corps);
        assert.equal(reglement.code, 201, JSON.stringify(reglement.corps));
      }
    }
  }
  const bilan = (await base.query(`select count(*)::int as items,
      count(*) filter (where statut = 'regle')::int as regles,
      count(*) filter (where statut = 'en_attente')::int as attente
    from lots_paiement_items where lot_id = $1`, [lotId])).rows[0];
  assert.deepEqual(bilan, { items: 100, regles: 95, attente: 5 });
  assert.equal((await base.query(`select count(*)::int as n from reglements where somme_due_id = any($1::uuid[])`, [sommes])).rows[0].n, 95);
  const etat = (await base.query(`select statut, count(*)::int as n from sommes_dues where id = any($1::uuid[]) group by statut order by statut`, [sommes])).rows;
  assert.deepEqual(etat, [{ statut: 'en_lot', n: 5 }, { statut: 'regle', n: 95 }]);
  assert.equal((await base.query(`select count(*)::int as n from tentatives_paiement t join lots_paiement_items i on i.id = t.item_id where i.lot_id = $1`, [lotId])).rows[0].n, 100);

  const clos = await appeler(chef, 'POST', `lots/${lotId}/clos`);
  assert.equal(clos.code, 200, JSON.stringify(clos.corps));
  assert.equal(clos.corps.statut, 'partiellement_termine');
  const apres = (await base.query(`select statut, count(*)::int as n from lots_paiement_items where lot_id = $1 group by statut order by statut`, [lotId])).rows;
  assert.deepEqual(apres, [{ statut: 'echoue', n: 5 }, { statut: 'regle', n: 95 }]);
  const sommesApres = (await base.query(`select statut, count(*)::int as n from sommes_dues where id = any($1::uuid[]) group by statut order by statut`, [sommes])).rows;
  assert.deepEqual(sommesApres, [{ statut: 'du', n: 5 }, { statut: 'regle', n: 95 }]);
  assert.equal((await base.query(`select count(*)::int as n from reglements where somme_due_id = any($1::uuid[])`, [sommes])).rows[0].n, 95);

  // Les 5 sommes en échec peuvent repartir dans un nouveau lot ; les 95 réglées non.
  const enEchec = (await base.query(`select id from sommes_dues where id = any($1::uuid[]) and statut = 'du'`, [sommes])).rows.map((r: any) => r.id);
  assert.equal(enEchec.length, 5);
  assert.equal((await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [sommes[0], sommes[1]] })).code, 409);
  const nouveau = await appeler(chef, 'POST', 'lots', { moyen: 'Virement', devise: 'XOF', sommes: enEchec });
  assert.equal(nouveau.code, 201, JSON.stringify(nouveau.corps));
  assert.equal(nouveau.corps.elements, 5);
  const nouvelItem = (await base.query('select id from lots_paiement_items where lot_id = $1 order by id limit 1', [nouveau.corps.id])).rows[0].id;
  assert.equal((await appeler(chef, 'POST', `lots/${nouveau.corps.id}/items/${nouvelItem}/tentatives`, { resultat: 'echoue', reference: 'OP-101', preuve: 'Nouvel échec' })).code, 201);
});

test('double revue : deux avis indépendants, troisième avis en cas de désaccord, avis divergents conservés', async () => {
  const cree = await appeler(chef, 'POST', 'campagnes', {
    titre: 'Double revue', description: 'Deux lecteurs', langue: 'fon', prix: '150', phrases: 'Un\nDeux',
    textesRelus: false, accordTexte: ACCORD, reviewersRequis: 2, delaiRecoursJours: 14,
  });
  assert.equal(cree.code, 201, JSON.stringify(cree.corps));
  const camp = cree.corps.id;
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'double-c');
  const [r1, r2, r3] = await Promise.all([
    inscrire(await inviter('reviewer'), 'double-r1'),
    inscrire(await inviter('reviewer'), 'double-r2'),
    inscrire(await inviter('reviewer'), 'double-r3'),
  ]);
  const [r1Id, r2Id, r3Id] = [await idDe('double-r1'), await idDe('double-r2'), await idDe('double-r3')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  const v2 = await envoyer(contrib, 't2', randomUUID(), webm(), camp);
  for (const v of [v1, v2]) assert.equal(v.code, 201);
  const rev1 = (await donnees(chef)).elements.find((e: any) => e.id === v1.id).revisionId;
  const rev2 = (await donnees(chef)).elements.find((e: any) => e.id === v2.id).revisionId;

  // La politique de la campagne exige deux reviewers : deux tours distincts sont affectés.
  assert.equal((await affecter(camp, r1Id)).code, 201);
  assert.equal((await affecter(camp, r1Id)).code, 409, 'le même reviewer ne siège pas deux fois');
  assert.equal((await affecter(camp, r2Id)).code, 201);
  assert.equal((await affecter(camp, r3Id)).code, 409, 'aucune voix n\'attend un troisième avis');
  const affectations = (await donnees(chef)).affectations.filter((a: any) => a.campagneId === camp);
  assert.deepEqual(affectations.filter((a: any) => a.elementId === v1.id).map((a: any) => a.tour).sort(), ['initial', 'second_reviewer']);

  // Le premier avis ne tranche pas et reste invisible pour le second avant qu'il décide.
  const avis1 = await appeler(r1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 });
  assert.equal(avis1.code, 200, JSON.stringify(avis1.corps));
  assert.equal(avis1.corps.enAttente, true);
  const apresAvis1 = await donnees(chef);
  assert.equal(apresAvis1.elements.find((e: any) => e.id === v1.id).statut, 'envoye');
  assert.equal(apresAvis1.elements.find((e: any) => e.id === v1.id).decision, null);
  assert.ok(!apresAvis1.sommesDues.some((s: any) => s.elementId === v1.id), 'aucune somme avant la décision finale');
  const vuParR2 = await donnees(r2);
  assert.equal(vuParR2.elements.find((e: any) => e.id === v1.id).decision, null, 'r2 ne voit pas la décision de r1');
  assert.equal(vuParR2.decisions.filter((d: any) => d.revisionId === rev1).length, 0, 'les décisions des autres restent cachées avant décision');
  assert.equal((await appeler(r1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 })).code, 409, 'un reviewer ne vote pas deux fois');
  assert.equal((await appeler(r1, 'GET', `campagnes/${camp}/resultats`)).code, 403);

  // Désaccord : le troisième avis est requis et les avis restent enregistrés.
  const avis2 = await appeler(r2, 'POST', `elements/${v1.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond', revision: rev1 });
  assert.equal(avis2.code, 200, JSON.stringify(avis2.corps));
  assert.equal(avis2.corps.enAttente, true);
  const apresDesaccord = await donnees(chef);
  assert.equal(apresDesaccord.elements.find((e: any) => e.id === v1.id).statut, 'envoye');
  assert.equal(apresDesaccord.elements.find((e: any) => e.id === v1.id).tieBreakerRequis, true);
  assert.ok(!apresDesaccord.sommesDues.some((s: any) => s.elementId === v1.id));
  assert.equal((await appeler(chef, 'POST', `campagnes/${camp}/reviewers`, { reviewerId: r1Id, tour: 'tie_breaker', revisionId: rev1 })).code, 409, 'un reviewer déjà impliqué ne tranche pas');
  const tie = await appeler(chef, 'POST', `campagnes/${camp}/reviewers`, { reviewerId: r3Id, tour: 'tie_breaker', revisionId: rev1 });
  assert.equal(tie.code, 201, JSON.stringify(tie.corps));
  assert.equal((await donnees(r3)).decisions.filter((d: any) => d.revisionId === rev1).length, 2, 'le troisième avis voit les deux avis divergents');
  const avis3 = await appeler(r3, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 });
  assert.equal(avis3.code, 200, JSON.stringify(avis3.corps));
  assert.equal(avis3.corps.enAttente, false);
  const finale = await donnees(chef);
  assert.equal(finale.elements.find((e: any) => e.id === v1.id).statut, 'accepte');
  const somme1 = finale.sommesDues.find((s: any) => s.elementId === v1.id);
  assert.equal(somme1.montant, 150);
  assert.deepEqual((await base.query(`select tour, resultat, statut from decisions where revision_id = $1 order by id`, [rev1])).rows,
    [{ tour: 'initial', resultat: 'accepte', statut: 'effective' },
      { tour: 'second_reviewer', resultat: 'rejete', statut: 'effective' },
      { tour: 'tie_breaker', resultat: 'accepte', statut: 'effective' }]);
  assert.equal((await donnees(contrib)).decisions.filter((d: any) => d.revisionId === rev1).length, 3, 'tous les avis restent visibles');

  // Accord des deux premiers avis : la décision est acquise sans troisième avis.
  assert.equal((await appeler(r1, 'POST', `elements/${v2.id}/decision`, { accepte: true, motif: '', revision: rev2 })).corps.enAttente, true);
  assert.equal((await appeler(r2, 'POST', `elements/${v2.id}/decision`, { accepte: true, motif: '', revision: rev2 })).corps.enAttente, false);
  assert.equal((await donnees(chef)).elements.find((e: any) => e.id === v2.id).statut, 'accepte');
  assert.ok((await donnees(chef)).sommesDues.some((s: any) => s.elementId === v2.id && s.montant === 150));
});

test('recours : suspension, reviewer indépendant, décision initiale conservée et somme due mise à jour', async () => {
  const camp = await creerCampagne('Recours');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'app-c');
  const autre = await inscrire(await inviter('contributeur'), 'app-autre');
  const j1 = await inscrire(await inviter('reviewer'), 'app-j1');
  const j2 = await inscrire(await inviter('reviewer'), 'app-j2');
  const [j1Id, j2Id] = [await idDe('app-j1'), await idDe('app-j2')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  const v2 = await envoyer(contrib, 't2', randomUUID(), webm(), camp);
  const v3 = await envoyer(contrib, 't3', randomUUID(), webm(), camp);
  for (const v of [v1, v2, v3]) assert.equal(v.code, 201, JSON.stringify(v.corps));
  assert.equal((await affecter(camp, j1Id)).code, 201);
  for (const v of [v1, v2]) assert.equal((await appeler(j1, 'POST', `elements/${v.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await appeler(j1, 'POST', `elements/${v3.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);

  // Dépôt par le contributeur, une seule fois par décision.
  assert.equal((await appeler(autre, 'POST', `elements/${v1.id}/recours`, { motif: 'Pas à moi' })).code, 404);
  const dep = await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'La règle a été mal appliquée.', typeMotif: 'mauvaise_application_des_regles' });
  assert.equal(dep.code, 201, JSON.stringify(dep.corps));
  const recId = dep.corps.id;
  assert.equal((await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'Encore' })).code, 409, 'un seul recours par décision');
  const suspendu = await donnees(chef);
  const recours = suspendu.recours.find((r: any) => r.id === recId);
  assert.equal(recours.statut, 'soumis');
  assert.equal(suspendu.elements.find((e: any) => e.id === v1.id).suspendu, true);
  const somme1 = suspendu.sommesDues.find((s: any) => s.elementId === v1.id);
  assert.equal(somme1.statut, 'suspendu');
  const etatsSomme = (await base.query(`select precedent, statut from sommes_dues_etats where somme_due_id = $1 order by id`, [somme1.id])).rows;
  assert.deepEqual(etatsSomme, [{ precedent: null, statut: 'du' }, { precedent: 'du', statut: 'suspendu' }]);
  assert.equal((await base.query(`select delai_le > depose_le as futur from recours where id = $1`, [recId])).rows[0].futur, true);

  // Export et intégration suspendus pour l'item concerné ; le reste continue.
  const resultats = await appeler(chef, 'GET', `campagnes/${camp}/resultats`);
  assert.equal(resultats.code, 200);
  assert.ok(!resultats.corps.elements.some((e: any) => e.id === v1.id), 'l\'élément sous recours sort des résultats');
  assert.ok(resultats.corps.elements.some((e: any) => e.id === v2.id));
  const exportSuspendu = await appeler(chef, 'POST', `campagnes/${camp}/export`);
  assert.equal(exportSuspendu.code, 200);
  assert.equal(exportSuspendu.corps.enregistrements, 1, 'seule l\'autre voix acceptée est exportée');
  assert.equal((await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: [somme1.id] })).code, 409, 'une somme suspendue ne part pas en lot');

  // Le recours est confié à quelqu'un qui n'a pas pris la décision initiale.
  assert.equal((await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j1Id })).code, 403);
  assert.equal((await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: await idDe('app-c') })).code, 400);
  const affecte = await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j2Id });
  assert.equal(affecte.code, 201, JSON.stringify(affecte.corps));
  const vuJ2 = await donnees(j2);
  assert.ok(vuJ2.decisions.some((d: any) => d.id === recours.decisionId && d.statut === 'effective'), 'la décision initiale reste visible');
  assert.equal(vuJ2.recours.find((r: any) => r.id === recId).statut, 'en_examen');

  // Recours infirmé : la décision initiale est marquée remplacée, la somme due est annulée, l'historique reste.
  const decide = await appeler(j2, 'POST', `recours/${recId}/decision`, {
    decision: 'infirme', resultat: 'rejete', motif: 'La règle n\'a pas été appliquée.',
  });
  assert.equal(decide.code, 200, JSON.stringify(decide.corps));
  const apres = await donnees(chef);
  assert.equal(apres.elements.find((e: any) => e.id === v1.id).statut, 'rejete');
  assert.equal(apres.elements.find((e: any) => e.id === v1.id).suspendu, false);
  const sommeAnnulee = (await base.query(`select id, statut from sommes_dues where element_id = $1`, [v1.id])).rows[0];
  assert.equal(sommeAnnulee.statut, 'annule');
  assert.deepEqual((await base.query(`select precedent, statut from sommes_dues_etats where somme_due_id = $1 order by id`, [sommeAnnulee.id])).rows,
    [{ precedent: null, statut: 'du' }, { precedent: 'du', statut: 'suspendu' }, { precedent: 'suspendu', statut: 'annule' }]);
  const rev1 = apres.elements.find((e: any) => e.id === v1.id).revisionId;
  const decisionsV1 = (await base.query(`select resultat, tour, statut, decision_appel from decisions where revision_id = $1 order by id`, [rev1])).rows;
  assert.deepEqual(decisionsV1, [
    { resultat: 'accepte', tour: 'initial', statut: 'remplacee', decision_appel: null },
    { resultat: 'rejete', tour: 'appel', statut: 'effective', decision_appel: 'infirme' },
  ]);
  const recDecide = apres.recours.find((r: any) => r.id === recId);
  assert.equal(recDecide.statut, 'decide');
  assert.equal(recDecide.resultat, 'infirme');
  assert.equal(apres.decisions.find((d: any) => d.id === recours.decisionId).statut, 'remplacee');
  assert.equal((await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'Deuxième essai' })).code, 409, 'une décision d\'appel ne se conteste pas');

  // Recours accepté contre un rejet : une nouvelle somme due est créée, sans effacer la décision initiale.
  const rec3 = await appeler(contrib, 'POST', `elements/${v3.id}/recours`, { motif: 'Élément nouveau pertinent.', typeMotif: 'element_nouveau' });
  assert.equal(rec3.code, 201, JSON.stringify(rec3.corps));
  assert.equal((await appeler(chef, 'POST', `recours/${rec3.corps.id}/affecter`, { reviewerId: j2Id })).code, 201);
  const infirme3 = await appeler(j2, 'POST', `recours/${rec3.corps.id}/decision`, { decision: 'infirme', resultat: 'accepte', motif: 'La voix est claire.' });
  assert.equal(infirme3.code, 200, JSON.stringify(infirme3.corps));
  const v3Apres = await donnees(chef);
  assert.equal(v3Apres.elements.find((e: any) => e.id === v3.id).statut, 'accepte');
  const somme3 = v3Apres.sommesDues.find((s: any) => s.elementId === v3.id);
  assert.equal(somme3.montant, 150);
  assert.equal(somme3.statut, 'du');
  assert.deepEqual((await base.query(`select precedent, statut, motif from sommes_dues_etats where somme_due_id = $1 order by id`, [somme3.id])).rows,
    [{ precedent: null, statut: 'du', motif: 'Décision d\'appel' }]);

  // Recours confirmé : la suspension est levée et la somme due redevient payable.
  const rec2 = await appeler(contrib, 'POST', `elements/${v2.id}/recours`, { motif: 'Vérification demandée.', typeMotif: 'erreur_de_fait' });
  assert.equal(rec2.code, 201);
  assert.equal((await appeler(chef, 'POST', `recours/${rec2.corps.id}/affecter`, { reviewerId: j2Id })).code, 201);
  const confirme = await appeler(j2, 'POST', `recours/${rec2.corps.id}/decision`, { decision: 'confirme', motif: 'La décision est régulière.' });
  assert.equal(confirme.code, 200, JSON.stringify(confirme.corps));
  const vuConfirme = await donnees(chef);
  assert.equal(vuConfirme.elements.find((e: any) => e.id === v2.id).statut, 'accepte');
  assert.equal(vuConfirme.sommesDues.find((s: any) => s.elementId === v2.id).statut, 'du');
  assert.equal(vuConfirme.recours.find((r: any) => r.id === rec2.corps.id).statut, 'decide');
  assert.equal(vuConfirme.recours.find((r: any) => r.id === rec2.corps.id).resultat, 'confirme');
  assert.ok(vuConfirme.decisions.filter((d: any) => d.revisionId === recours.revisionId).every((d: any) => d.id > recours.decisionId || d.statut === 'remplacee'));
});


test('recours : délai de 14 jours, exceptions de découverte plafonnées à 60 jours et délai réglable', async () => {
  const camp = await creerCampagne('Délais de recours');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'delai-c');
  const rev = await inscrire(await inviter('reviewer'), 'delai-r');
  const revId = await idDe('delai-r');
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  const v2 = await envoyer(contrib, 't2', randomUUID(), webm(), camp);
  const v3 = await envoyer(contrib, 't3', randomUUID(), webm(), camp);
  for (const v of [v1, v2, v3]) assert.equal(v.code, 201);
  assert.equal((await affecter(camp, revId)).code, 201);
  for (const v of [v1, v2, v3]) {
    assert.equal((await appeler(rev, 'POST', `elements/${v.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);
  }
  const dec = async (elementId: string) => (await base.query(`select id from decisions where element_id = $1 order by id desc limit 1`, [elementId])).rows[0].id;
  const vieillir = async (elementId: string, jours: number) => {
    await base.query('alter table decisions disable trigger decisions_ajout_seul');
    try { await base.query(`update decisions set le = now() - ($2 || ' days')::interval where id = $1`, [await dec(elementId), String(jours)]); }
    finally { await base.query('alter table decisions enable trigger decisions_ajout_seul'); }
  };
  // Décision vieille de 15 jours : hors délai ordinaire de 14 jours.
  await vieillir(v1.id, 15);
  assert.equal((await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'Trop tard' })).code, 409);
  // Exception : un élément nouveau découvert maintenant ouvre un nouveau délai.
  const nouveau = await appeler(contrib, 'POST', `elements/${v2.id}/recours`, { motif: 'Preuve nouvelle', typeMotif: 'element_nouveau' });
  assert.equal(nouveau.code, 201, JSON.stringify(nouveau.corps));
  // Décision vieille de 70 jours : même une exception est plafonnée à 60 jours.
  await vieillir(v3.id, 70);
  const tropVieux = await appeler(contrib, 'POST', `elements/${v3.id}/recours`, { motif: 'Conflit découvert', typeMotif: 'conflit_interets' });
  assert.equal(tropVieux.code, 409);

  // Une politique à 30 jours est acceptée, au-delà de 30 elle est refusée.
  assert.equal((await appeler(chef, 'POST', 'campagnes', {
    titre: 'Délai 31', description: 'Refusé', langue: 'fon', prix: '150', phrases: 'Un', textesRelus: false,
    accordTexte: ACCORD, delaiRecoursJours: 31,
  })).code, 400);
  const cree30 = await appeler(chef, 'POST', 'campagnes', {
    titre: 'Délai 30', description: 'Trente jours', langue: 'fon', prix: '150', phrases: 'Un', textesRelus: false,
    accordTexte: ACCORD, delaiRecoursJours: 30,
  });
  assert.equal(cree30.code, 201, JSON.stringify(cree30.corps));
  const camp30 = cree30.corps.id;
  await ouvrir(camp30);
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp30}/accord`)).code, 201);
  const v30 = await envoyer(contrib, 't1', randomUUID(), webm(), camp30);
  assert.equal(v30.code, 201);
  assert.equal((await affecter(camp30, revId)).code, 201);
  assert.equal((await appeler(rev, 'POST', `elements/${v30.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);
  await vieillir(v30.id, 20);
  const dans30 = await appeler(contrib, 'POST', `elements/${v30.id}/recours`, { motif: 'Dans les trente jours.', typeMotif: 'erreur_de_fait' });
  assert.equal(dans30.code, 201, JSON.stringify(dans30.corps));
});

test('avis : chaque rôle envoie en moins d\'une minute, seul le responsable de l\'espace les lit et les marque traités', async () => {
  const texte1 = 'Le studio est clair, mais le bouton d\'envoi mérite un libellé plus long.';
  const texte2 = 'Le parcours d\'accord est simple. Le mot de passe oublié reste flou.';
  const texte3 = 'La page des sommes dues est utile pour suivre les règlements.';
  const envoi1 = await appeler(ada, 'POST', 'avis', { texte: `  ${texte1}  `, page: 'compte' }, { 'user-agent': 'NavigateurTest/1.0' });
  const envoi2 = await appeler(juge, 'POST', 'avis', { texte: texte2, page: 'avis' }, { 'user-agent': 'JugeTest/2.0' });
  const envoi3 = await appeler(chef, 'POST', 'avis', { texte: texte3, page: 'studio' }, { 'user-agent': 'ChefTest/3.0' });
  for (const r of [envoi1, envoi2, envoi3]) assert.equal(r.code, 201, JSON.stringify(r.corps));

  // Le texte est enregistré sans espaces superflus, avec la page, le rôle vérifié et le navigateur.
  const avisChef = (await donnees(chef)).avis as any[];
  const parId = new Map(avisChef.map((a) => [a.id, a]));
  assert.deepEqual({
    auteurId: parId.get(envoi1.corps.id).auteurId, auteurNom: parId.get(envoi1.corps.id).auteurNom,
    auteurRole: parId.get(envoi1.corps.id).auteurRole, texte: parId.get(envoi1.corps.id).texte,
    page: parId.get(envoi1.corps.id).page, navigateur: parId.get(envoi1.corps.id).navigateur,
    traiteLe: parId.get(envoi1.corps.id).traiteLe, traitePar: parId.get(envoi1.corps.id).traitePar,
  }, {
    auteurId: await idDe('ada'), auteurNom: 'ada', auteurRole: 'contributeur', texte: texte1,
    page: 'compte', navigateur: 'NavigateurTest/1.0', traiteLe: null, traitePar: null,
  });
  assert.equal(parId.get(envoi2.corps.id).auteurRole, 'reviewer');
  assert.equal(parId.get(envoi2.corps.id).page, 'avis');
  assert.equal(parId.get(envoi3.corps.id).auteurRole, 'responsable');
  assert.equal(parId.get(envoi3.corps.id).page, 'studio');
  for (let i = 1; i < avisChef.length; i += 1) {
    assert.ok(new Date(avisChef[i - 1].creeLe).getTime() >= new Date(avisChef[i].creeLe).getTime(), 'du plus récent au plus ancien');
  }

  // Seul le responsable de l'espace reçoit les avis ; les autres rôles n'y ont aucun accès.
  for (const p of [ada, juge]) {
    const d = await donnees(p);
    assert.equal('avis' in d, false, 'un non-responsable ne reçoit pas les avis');
    assert.ok(!JSON.stringify(d).includes(texte1) && !JSON.stringify(d).includes(texte2), 'aucun texte d\'avis n\'est envoyé aux autres rôles');
  }
  const autreResponsable = await inscrire(await inviter('responsable'), 'chef-avis');
  const autreEspace = await appeler(autreResponsable, 'POST', 'espaces', { nom: 'Autre espace avis' });
  assert.equal(autreEspace.code, 201, JSON.stringify(autreEspace.corps));
  const dansAutreEspace = { 'x-espace': autreEspace.corps.id };
  const avisAilleurs = await appeler(autreResponsable, 'GET', 'donnees', undefined, dansAutreEspace);
  assert.equal(avisAilleurs.code, 200);
  assert.deepEqual(avisAilleurs.corps.avis, [], 'un responsable ne lit que les avis de son espace');

  // Marquer traité : réservé au responsable de l'espace, refusé aux autres rôles et aux visiteurs.
  for (const p of [ada, juge]) assert.equal((await appeler(p, 'POST', `avis/${envoi1.corps.id}/traite`)).code, 403);
  assert.equal((await appeler(null, 'POST', `avis/${envoi1.corps.id}/traite`)).code, 401);
  assert.equal((await appeler(autreResponsable, 'POST', `avis/${envoi1.corps.id}/traite`, undefined, dansAutreEspace)).code, 404);
  assert.equal((await appeler(chef, 'POST', `avis/${randomUUID()}/traite`)).code, 404);
  assert.equal((await appeler(chef, 'POST', `avis/${envoi1.corps.id}/traite`)).code, 200);
  const traite = (await donnees(chef)).avis.find((a: any) => a.id === envoi1.corps.id);
  assert.equal(traite.traitePar, await idDe('chef'));
  assert.equal(traite.traiteParNom, 'chef');
  assert.ok(traite.traiteLe);
  assert.equal((await appeler(chef, 'POST', `avis/${envoi1.corps.id}/traite`)).code, 200, 'un avis déjà traité reste traité');

  // L'envoi laisse une trace sans recopier le texte de l'avis.
  const traceEnvoi = await derniereTrace('avis.envoye');
  assert.deepEqual(traceEnvoi.details, { page: 'studio', role: 'responsable' });
  assert.ok(!JSON.stringify(await traces('avis.envoye')).includes(texte3), 'le texte de l\'avis n\'est pas recopié dans la trace');
  assert.equal((await derniereTrace('avis.traite')).ressource, `avis:${envoi1.corps.id}`);

  // Un avis vide, trop long ou sur une page inconnue est refusé, comme un visiteur sans session.
  assert.equal((await appeler(ada, 'POST', 'avis', { texte: '   ', page: 'compte' })).code, 400);
  assert.equal((await appeler(ada, 'POST', 'avis', { texte: 'Un avis', page: 'inconnue' })).code, 400);
  assert.equal((await appeler(ada, 'POST', 'avis', { texte: 'x'.repeat(2001), page: 'compte' })).code, 400);
  assert.equal((await appeler(null, 'POST', 'avis', { texte: 'Un avis', page: 'compte' })).code, 401);

  // La base refuse de modifier le texte ou d'effacer un avis.
  await assert.rejects(base.query("update avis set texte = 'Autre texte' where id = $1", [envoi1.corps.id]), /ne se modifie pas/);
  await assert.rejects(base.query('delete from avis where id = $1', [envoi1.corps.id]), /ne s\'efface pas/);
  await assert.rejects(base.query('truncate avis'), /ajout seul/);
});

test('affectation automatique : dès l\'envoi, équilibrée, avec les mêmes exclusions qu\'à la main', async () => {
  const auto = await creerApi({ ...outils, config: { ...outils.config, affectationAuto: true } }, { limite: 1000 });
  try {
    // Un espace neuf : les reviewers des autres tests n'y sont pas.
    const espace = await appelerSur(auto, chef, 'POST', 'espaces', { nom: 'Espace automatique' });
    assert.equal(espace.code, 201, JSON.stringify(espace.corps));
    const dans = (p: Personne, methode: string, url: string, corps?: any, entetes: Record<string, string> = {}) =>
      appelerSur(auto, p, methode, url, corps, { 'x-espace': espace.corps.id, ...entetes });
    const rejoindre = async (nom: string, role: string) => {
      const { code } = (await dans(chef, 'POST', 'invitations', { role, places: 1 })).corps;
      const r = await appelerSur(auto, null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      return cookie(r);
    };
    const creer = async (titre: string, reviewersRequis: number) => {
      const r = await dans(chef, 'POST', 'campagnes', { titre, description: 'Essai', langue: 'fon', prix: '150', phrases: 'Un\nDeux\nTrois', textesRelus: false, accordTexte: ACCORD, reviewersRequis });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      for (const etat of ['configured', 'open']) assert.equal((await dans(chef, 'POST', `campagnes/${r.corps.id}/etat`, { etat })).code, 200);
      return r.corps.id;
    };
    const lire = async (camp: string, tache: string, p: Personne) => {
      const id = randomUUID();
      const r = await dans(p, 'PUT', `elements/${id}?campagne=${camp}&tache=${tache}&dureeMs=1500&cretes=0.1,0.5`, webm(), { 'content-type': 'audio/webm' });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      return id;
    };
    const file = async (p: Personne) => (await dans(p, 'GET', 'donnees')).corps.elements
      .filter((e: any) => e.statut === 'envoye' && e.affectationEtat !== 'completed').map((e: any) => e.id);
    const affectations = async () => (await dans(chef, 'GET', 'donnees')).corps.affectations;

    // Sans reviewer, la voix attend, puis va au premier qui arrive.
    const camp = await creer('Auto simple', 1);
    const voix1 = await rejoindre('auto-voix', 'contributeur');
    assert.equal((await dans(voix1, 'POST', `campagnes/${camp}/accord`)).code, 201);
    const un = await lire(camp, 't1', voix1);
    const r1 = await rejoindre('auto-r1', 'reviewer');
    assert.deepEqual(await file(r1), [un]);
    const r2 = await rejoindre('auto-r2', 'reviewer');
    const deux = await lire(camp, 't2', voix1);
    assert.deepEqual([await file(r1), await file(r2)], [[un], [deux]], 'la nouvelle voix va à la personne la moins chargée');
    assert.deepEqual((await affectations()).map((a: any) => [a.affecteePar, a.historique[0].auteurId]), [[null, null], [null, null]], 'une affectation automatique n\'a pas d\'auteur');
    assert.equal(await affecterAutomatiquement(base, espace.corps.id), 0, 'rejouer ne change rien');

    // Une récusation donne la voix à l'autre reviewer ; une personne récusée n'est jamais rappelée.
    const recuser = async (p: Personne) => {
      const active = (await affectations()).find((a: any) => a.elementId === deux && a.etat !== 'recused');
      assert.equal((await dans(p, 'POST', `affectations/${active.id}/recuser`, { motif: 'Je connais cette personne.' })).code, 200);
    };
    await recuser(r2);
    assert.deepEqual((await file(r1)).sort(), [un, deux].sort());
    await recuser(r1);
    assert.deepEqual([await file(r1), await file(r2)], [[un], []], 'sans autre reviewer, la voix attend');

    // La nouvelle prise d'une voix à corriger est affectée à son tour.
    assert.equal((await dans(r1, 'POST', `elements/${un}/decision`, { resultat: 'a_corriger', motif: 'Bruit autour' })).code, 200);
    assert.equal((await dans(voix1, 'PUT', `elements/${un}/revisions/${randomUUID()}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' })).code, 201);
    assert.equal([...await file(r1), ...await file(r2)].filter((id) => id === un).length, 1);

    // Double revue : deux personnes différentes. Un reviewer retiré de l'équipe libère ses voix.
    const double = await creer('Auto double', 2);
    assert.equal((await dans(voix1, 'POST', `campagnes/${double}/accord`)).code, 201);
    const trois = await lire(double, 't1', voix1);
    assert.ok((await file(r1)).includes(trois) && (await file(r2)).includes(trois));
    const r2Id = (await dans(chef, 'GET', 'donnees')).corps.membres.find((m: any) => m.nom === 'auto-r2').id;
    assert.equal((await dans(chef, 'DELETE', `membres/${r2Id}`)).code, 200);
    const r3 = await rejoindre('auto-r3', 'reviewer');
    const recues = await file(r3);
    assert.ok(recues.includes(trois) && recues.includes(deux));

    // Des envois simultanés ne créent ni doublon ni blocage.
    const autres = [await rejoindre('auto-v2', 'contributeur'), await rejoindre('auto-v3', 'contributeur')];
    for (const p of autres) assert.equal((await dans(p, 'POST', `campagnes/${camp}/accord`)).code, 201);
    await Promise.all(autres.flatMap((p) => ['t1', 't2', 't3'].map((t) => lire(camp, t, p))));
    await affecterAutomatiquement(base, espace.corps.id);
    const { rows } = await base.query(`select e.id, count(a.id)::int as nombre from elements e left join affectations_reviewers a
      on a.revision_id = e.revision_courante_id and a.etat <> 'recused' where e.campagne_id = $1 group by e.id`, [camp]);
    assert.deepEqual(rows.map((r: any) => r.nombre), Array(8).fill(1));
  } finally { await auto.close(); }
});
