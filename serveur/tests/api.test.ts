// Demande un PostgreSQL vide de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { creerApi } from '../src/api.ts';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';
import { creerComptes, preparerPremierResponsable } from '../src/comptes.ts';
import { lireConfig } from '../src/config.ts';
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
let app: Awaited<ReturnType<typeof creerApi>>;
let outils: any;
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
const appeler = async (p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) => {
  const r = await app.inject({ method, url: `/api/${url}`, payload: corps, headers: { origin: ORIGINE, ...(p && { cookie: p.cookie }), ...headers } });
  return { code: r.statusCode, corps: r.headers['content-type']?.startsWith('application/json') ? r.json() : r.rawPayload, cookies: r.cookies };
};
const cookie = (r: any): Personne => ({ cookie: r.cookies.map((c: any) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ') });
const inscrire = async (code: string, nom: string) => {
  const r = await appeler(null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return cookie(r);
};
const inviter = async (role: string, places = 1) => (await appeler(chef, 'POST', 'invitations', { role, places })).corps.code;
const webm = (n = 1) => Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(200, n)]);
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

let chef: Personne; let juge: Personne; let ada: Personne; let kofi: Personne; let campagne: string;

before(async () => {
  await admin.connect();
  await admin.query(`create database ${NOM}`);
  await new Promise<void>((ok) => { s3.listen(0, '127.0.0.1', ok); });
  dossier = await mkdtemp(join(tmpdir(), 'orqelya-voix-'));
  const url = new URL(ADRESSE);
  url.pathname = `/${NOM}`;
  const config = lireConfig({
    URL_PUBLIQUE: ORIGINE, DATABASE_URL: url.href, SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, CODE_INSTALLATION: CODE,
    COPIE_S3_URL: `http://127.0.0.1:${(s3.address() as any).port}/seau`, COPIE_S3_CLE_ID: 'id', COPIE_S3_CLE_SECRETE: 'secret', COPIE_MOT_DE_CHIFFREMENT: 'c'.repeat(40),
  });
  base = ouvrirBase(config.baseDeDonnees);
  assert.equal((await migrer(base)).length, 7);
  assert.equal((await migrer(base)).length, 0, 'une migration ne se joue qu\'une fois');
  outils = { config, base, comptes: creerComptes(base, config), voix: await voixSurDisque(dossier), copies: creerCopies(config) };
  app = await creerApi(outils, { limite: 1000 });
  assert.equal(await preparerPremierResponsable(base, config.codeInstallation), false);
  chef = await inscrire(CODE, 'chef');
  juge = await inscrire(await inviter('reviewer'), 'juge');
  const lien = await inviter('contributeur', 2);
  ada = await inscrire(lien, 'ada');
  kofi = await inscrire(lien, 'kofi');
  campagne = await creerCampagne('Essai');
  await ouvrir(campagne);
});
after(async () => {
  await app?.close(); await base?.end(); s3.close();
  await admin.query(`drop database if exists ${NOM} with (force)`); await admin.end();
  if (dossier) await rm(dossier, { recursive: true });
});

test('la page est servie avec sa protection, et le reste du dépôt n\'est pas exposé', async () => {
  const page = await app.inject('/');
  assert.match(page.body, /js\/app\.js/);
  assert.match(String(page.headers['content-security-policy']), /default-src 'self'/);
  for (const f of ['/tests/parcours.cjs', '/package.json', '/js/../serve.js', '/.env']) assert.equal((await app.inject(f)).statusCode, 404, f);
  assert.equal((await app.inject('/api/sante')).statusCode, 200);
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
  const vuParJuge = await donnees(juge);
  assert.match(vuParJuge.elements[0].contributeurNom, /^Contributeur /);
  assert.ok(!JSON.stringify(vuParJuge).includes('ada'));
  assert.deepEqual((await appeler(juge, 'GET', `elements/${un.id}/audio`)).corps, webm());

  // Deux décisions en même temps : une seule passe.
  const deux = await Promise.all([1, 2].map(() => appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })));
  assert.deepEqual(deux.map((r) => r.code).sort(), [200, 400]);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: false, motif: '' })).code, 400, 'un rejet a un motif');
  assert.equal((await appeler(chef, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 403, 'un reviewer n\'annule pas la décision d\'un autre');
  assert.deepEqual((await base.query('select resultat from decisions order by id')).rows.map((l) => l.resultat), ['accepte', 'annule', 'accepte']);
  await assert.rejects(base.query('delete from decisions'), /ajout seul/);
  await assert.rejects(base.query("update decisions set resultat = 'rejete'"), /ajout seul/);

  const { revision } = await donnees(chef);
  assert.equal((await appeler(chef, 'GET', `donnees?depuis=${revision}`)).code, 204);
});

test('personne ne juge sa propre voix, même après un changement de rôle', async () => {
  const deux = await envoyer(ada, 't2');
  await base.query("update appartenances set role = 'reviewer' where membre_id = (select id from membres where nom = 'ada')");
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
  assert.equal(d.elements.filter((e: any) => e.statut === 'accepte').length, 1);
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
  assert.equal((await appeler(chef, 'POST', `elements/${deux.id}/decision`, { accepte: true, motif: '' })).code, 200);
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
    assert.deepEqual(await migrer(pool), ['005_etats_campagnes.sql', '006_revisions.sql', '007_versions_regles.sql']);
    const { rows: [camp] } = await pool.query(`select etat from campagnes where id = '00000000-0000-0000-0000-000000000001'`);
    assert.equal(camp.etat, 'open');
    const { rows: [version] } = await pool.query(`select numero, statut, prix, accord_texte from campagne_versions
      where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(version, { numero: 1, statut: 'active', prix: 100, accord_texte: ACCORD });
    const { rows: hist } = await pool.query(`select precedent, etat, auteur_id from campagne_etats where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(hist, [{ precedent: null, etat: 'open', auteur_id: null }]);
    const { rows: [tables] } = await pool.query(`select
      (select count(*)::int from contributions) as contributions,
      (select count(*)::int from revisions) as revisions`);
    assert.deepEqual(tables, { contributions: 0, revisions: 0 }, 'la migration des révisions suit celle des campagnes');
  } finally {
    await pool.end();
    await admin.query(`drop database if exists ${nom} with (force)`);
  }
});
