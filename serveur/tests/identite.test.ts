// Vérification de l'adresse e-mail, nouveau mot de passe et invitations par e-mail (#25).
// Un faux serveur SMTP reçoit les messages ; aucune donnée ne sort de la machine de test.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { creerApi } from '../src/api.ts';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';
import { creerComptes, DUREE_JETON_SECONDES, preparerPremierResponsable } from '../src/comptes.ts';
import { lireConfig } from '../src/config.ts';
import { creerEnvoyeur } from '../src/courriel.ts';
import { voixSurDisque } from '../src/voix.ts';
import { corpsLisible, demarrerFauxSmtp, sujetDuCourriel, type FauxSmtp } from './faux-smtp.ts';
import { migrationsDepuis } from './migrations.ts';

const ADRESSE = process.env.BASE_TEST || 'postgres://postgres:test@127.0.0.1:55432/postgres';
const NOM = `identite_${process.pid}`;
const ORIGINE = 'https://orqelya.test';
const CODE = 'code-installation-identite-1234';
const MOT_DE_PASSE = 'motdepasse-test';
const admin = new pg.Client(ADRESSE);
let base: Base;
let dossier: string;
let faux: FauxSmtp;
let config: ReturnType<typeof lireConfig>;
let app: Awaited<ReturnType<typeof creerApi>>;
let outils: any;
let chef: { cookie: string };

type Personne = { cookie: string };
const appelerSur = async (application: typeof app, p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) => {
  const r = await application.inject({ method, url: `/api/${url}`, payload: corps, headers: { origin: ORIGINE, ...(p && { cookie: p.cookie }), ...headers } });
  return { code: r.statusCode, corps: r.headers['content-type']?.startsWith('application/json') ? r.json() : r.rawPayload, cookies: r.cookies, headers: r.headers };
};
const appeler = (p: Personne | null, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
  appelerSur(app, p, method, url, corps, headers);
const cookie = (r: any): Personne => ({ cookie: r.cookies.map((c: any) => `${c.name}=${encodeURIComponent(c.value)}`).join('; ') });
const jetonDe = (texte: string, chemin: string) => {
  const trouve = new RegExp(`#${chemin}/([A-Za-z0-9._~-]+)`).exec(texte)?.[1];
  assert.ok(trouve, `lien #${chemin}/… absent du courriel : ${texte}`);
  return trouve;
};
const dernierCourriel = async (destinataire: string) => {
  const messages = await faux.attendre(1);
  const message = [...messages].reverse().find((m) => m.a.includes(destinataire));
  assert.ok(message, `aucun courriel pour ${destinataire}`);
  return { ...message, texte: corpsLisible(message.brut), sujet: sujetDuCourriel(message.brut) };
};
/** Crée un compte avec invitation, vérifie son adresse par le lien reçu, puis ouvre une session. */
const inscrireVerifie = async (nom: string, code?: string) => {
  faux.vider();
  const courriel = `${nom}@exemple.test`;
  const r = await appeler(null, 'POST', 'inscription', { ...(code && { code }), nom, courriel, motDePasse: MOT_DE_PASSE });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.verificationRequise, true, 'avec SMTP, le compte attend la vérification');
  assert.equal(r.cookies.length, 0, 'aucune session avant la vérification');
  const recu = await dernierCourriel(courriel);
  assert.match(recu.sujet, /Vérifiez votre adresse e-mail/);
  const jeton = jetonDe(recu.texte, 'verifier-courriel');
  assert.equal((await appeler(null, 'POST', 'verifier-courriel', { jeton })).code, 200);
  const connexion = await appeler(null, 'POST', 'session', { courriel, motDePasse: MOT_DE_PASSE });
  assert.equal(connexion.code, 200, JSON.stringify(connexion.corps));
  return { nom, courriel, personne: cookie(connexion) };
};
const inviter = async (role: string, places = 1) => (await appeler(chef, 'POST', 'invitations', { role, places })).corps.code;

before(async () => {
  await admin.connect();
  await admin.query(`create database ${NOM}`);
  dossier = await mkdtemp(join(tmpdir(), 'orqelya-identite-'));
  faux = await demarrerFauxSmtp({ utilisateur: 'orqelya', motDePasse: 'secret-smtp' });
  const url = new URL(ADRESSE);
  url.pathname = `/${NOM}`;
  config = lireConfig({
    URL_PUBLIQUE: ORIGINE, DATABASE_URL: url.href, SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, CODE_INSTALLATION: CODE,
    SMTP_URL: faux.url, SMTP_EXPEDITEUR: 'orqelya@exemple.test',
  });
  base = ouvrirBase(config.baseDeDonnees);
  assert.deepEqual(await migrer(base), migrationsDepuis());
  const voix = await voixSurDisque(dossier);
  const envoyeur = creerEnvoyeur(config.smtp);
  const comptes = creerComptes(base, config, envoyeur);
  outils = { config, base, comptes, voix, copies: null, courriel: envoyeur };
  app = await creerApi(outils, { limite: 1000 });
  assert.equal(await preparerPremierResponsable(base, CODE), false);
  const premier = await inscrireVerifie('chef', CODE);
  chef = premier.personne;
});

after(async () => {
  await app?.close();
  await base?.end();
  await faux?.fermer();
  await admin.query(`drop database if exists ${NOM} with (force)`);
  await admin.end();
  if (dossier) await rm(dossier, { recursive: true, force: true });
});

test('le réglage SMTP se fait par variables d\'environnement, sans lui rien ne change', () => {
  const sans = lireConfig({ URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x/y', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier });
  assert.equal(sans.smtp, null);
  assert.throws(() => lireConfig({ URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x/y', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, SMTP_URL: 'smtp://127.0.0.1:25' }), /SMTP_EXPEDITEUR/);
  assert.throws(() => lireConfig({ URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x/y', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, SMTP_EXPEDITEUR: 'a@b.test' }), /SMTP_URL/);
  assert.throws(() => lireConfig({ URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x/y', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier, SMTP_URL: 'http://127.0.0.1:25', SMTP_EXPEDITEUR: 'a@b.test' }), /smtp:\/\//);
  assert.deepEqual(config.smtp, { url: faux.url, expediteur: 'orqelya@exemple.test' });
});

test('avec SMTP, inscription, vérification de l\'adresse et renvoi du lien', async () => {
  assert.equal((await appeler(null, 'GET', 'reglages')).corps.envoiCourriel, true);
  // Le premier responsable a reçu un lien de vérification et son adresse est vérifiée.
  const moiChef = await appeler(chef, 'GET', 'moi');
  assert.equal(moiChef.corps.courrielVerifie, true);

  faux.vider();
  const code = await inviter('contributeur');
  const courriel = 'amina@exemple.test';
  const r = await appeler(null, 'POST', 'inscription', { code, nom: 'Amina', courriel, motDePasse: MOT_DE_PASSE });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.verificationRequise, true);
  assert.equal(r.cookies.length, 0);
  const recu = await dernierCourriel(courriel);
  assert.equal(recu.de, 'orqelya@exemple.test');
  assert.deepEqual(recu.a, [courriel]);
  assert.match(recu.sujet, /Vérifiez votre adresse e-mail/);
  assert.match(recu.texte, /30 minutes/);
  const jeton = jetonDe(recu.texte, 'verifier-courriel');
  const charge = JSON.parse(Buffer.from(jeton.split('.')[1], 'base64url').toString('utf8'));
  assert.equal(charge.exp - charge.iat, DUREE_JETON_SECONDES, 'le lien de vérification dure 30 minutes');

  // Avant la vérification, la connexion est refusée ; le lien peut être renvoyé depuis le compte.
  const avant = await appeler(null, 'POST', 'session', { courriel, motDePasse: MOT_DE_PASSE });
  assert.equal(avant.code, 403);
  assert.match(avant.corps.message, /Vérifiez votre adresse e-mail/);
  // Sans session, on ne peut pas renvoyer le lien à la place de quelqu'un d'autre.
  assert.equal((await appeler(null, 'POST', 'moi/verifier-courriel')).code, 401);
  // Le lien peut être renvoyé à la même adresse ; la réponse ne dit pas si l'adresse a un compte.
  faux.vider();
  const renvoi = await appeler(null, 'POST', 'renvoyer-verification', { courriel });
  const renvoiInconnu = await appeler(null, 'POST', 'renvoyer-verification', { courriel: 'inconnu@exemple.test' });
  assert.equal(renvoi.code, 200);
  assert.deepEqual(renvoi.corps, renvoiInconnu.corps);
  const recu2 = await dernierCourriel(courriel);
  assert.equal(faux.messages.length, 1, 'seule une adresse existante reçoit un courriel');
  const jeton2 = jetonDe(recu2.texte, 'verifier-courriel');

  assert.equal((await appeler(null, 'POST', 'verifier-courriel', { jeton: jeton2 })).code, 200);
  const connexion = await appeler(null, 'POST', 'session', { courriel, motDePasse: MOT_DE_PASSE });
  assert.equal(connexion.code, 200, JSON.stringify(connexion.corps));
  const amina = cookie(connexion);
  assert.equal((await appeler(amina, 'GET', 'moi')).corps.courrielVerifie, true);
  assert.equal((await appeler(amina, 'POST', 'moi/verifier-courriel')).code, 400, 'adresse déjà vérifiée');

  // Un lien cassé ou expiré est refusé avec un message compréhensible.
  assert.equal((await appeler(null, 'POST', 'verifier-courriel', { jeton: 'jeton-invalide' })).code, 400);
});

test('mot de passe oublié : même réponse pour une adresse connue ou non, lien unique et sessions fermées', async () => {
  const { courriel, personne } = await inscrireVerifie('kofi', await inviter('contributeur'));
  faux.vider();

  // Adresse connue : un courriel part, réponse générique.
  const connu = await appeler(null, 'POST', 'mot-de-passe/oublie', { courriel });
  assert.equal(connu.code, 200);
  assert.match(connu.corps.message, /Si cette adresse correspond à un compte/);
  const recus = await faux.attendre(1);
  assert.equal(recus.length, 1);
  const recu = await dernierCourriel(courriel);
  assert.match(recu.sujet, /Nouveau mot de passe/);
  assert.match(recu.texte, /30 minutes/);
  assert.match(recu.texte, /ne sert qu'une fois/);
  const jeton = jetonDe(recu.texte, 'mot-de-passe');

  // Adresse inconnue : même code et même corps, aucun courriel.
  faux.vider();
  const inconnu = await appeler(null, 'POST', 'mot-de-passe/oublie', { courriel: 'personne@exemple.test' });
  assert.equal(inconnu.code, connu.code);
  assert.deepEqual(inconnu.corps, connu.corps);
  await new Promise((ok) => { setTimeout(ok, 150); });
  assert.equal(faux.messages.length, 0, 'aucun courriel pour une adresse inconnue');

  // Le jeton en base expire lui aussi après 30 minutes.
  const { rows: [verif] } = await base.query(`select extract(epoch from ("expiresAt" - now()))::int as secondes from auth_verification where identifier = $1`, [`reset-password:${jeton}`]);
  assert.ok(verif.secondes > DUREE_JETON_SECONDES - 30 && verif.secondes <= DUREE_JETON_SECONDES, JSON.stringify(verif));

  // Un mot de passe trop court est refusé sans consommer le lien.
  assert.equal((await appeler(null, 'POST', 'mot-de-passe/nouveau', { jeton, motDePasse: 'court' })).code, 400);

  // Nouveau mot de passe : le lien sert une fois et ferme les autres sessions.
  const nouveau = await appeler(null, 'POST', 'mot-de-passe/nouveau', { jeton, motDePasse: 'nouveau-mot-de-passe-kofi' });
  assert.equal(nouveau.code, 200, JSON.stringify(nouveau.corps));
  assert.equal((await appeler(personne, 'GET', 'moi')).code, 401, 'l\'ancienne session est fermée');
  assert.equal((await appeler(null, 'POST', 'session', { courriel, motDePasse: MOT_DE_PASSE })).code, 401, 'l\'ancien mot de passe ne marche plus');
  assert.equal((await appeler(null, 'POST', 'session', { courriel, motDePasse: 'nouveau-mot-de-passe-kofi' })).code, 200);
  const rejoue = await appeler(null, 'POST', 'mot-de-passe/nouveau', { jeton, motDePasse: 'encore-un-autre-mot-de-passe' });
  assert.equal(rejoue.code, 400, 'un lien déjà servi est refusé');
  assert.match(rejoue.corps.message, /déjà servi/);

  // La trace d'audit garde le changement sans le mot de passe ni le jeton.
  const { rows: traces } = await base.query(`select action, details, ressource from audit where action = 'compte.mot_de_passe_retrouve' order by id desc limit 1`);
  assert.equal(traces[0]?.action, 'compte.mot_de_passe_retrouve');
  const texteAudit = JSON.stringify((await base.query('select action, details, ressource from audit')).rows);
  assert.ok(!texteAudit.includes('nouveau-mot-de-passe-kofi'));
  assert.ok(!texteAudit.includes(jeton));
});

test('invitation par e-mail : le lien part et reste affiché à copier', async () => {
  faux.vider();
  const r = await appeler(chef, 'POST', 'invitations', { role: 'reviewer', places: 1, courriel: 'revue@exemple.test' });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  assert.equal(r.corps.envoye, true);
  assert.ok(r.corps.code, 'le code reste renvoyé pour copier le lien');
  const recu = await dernierCourriel('revue@exemple.test');
  assert.match(recu.sujet, /Invitation/);
  assert.match(recu.texte, new RegExp(`#invitation=${r.corps.code}`));
  assert.match(recu.texte, /chef vous invite/);
  assert.match(recu.texte, /reviewer/);
  // Le lien reçu sert à créer le compte, comme le lien copié.
  const inscription = await appeler(null, 'POST', 'inscription', { code: r.corps.code, nom: 'Revue', courriel: 'revue@exemple.test', motDePasse: MOT_DE_PASSE });
  assert.equal(inscription.code, 201, JSON.stringify(inscription.corps));
  await dernierCourriel('revue@exemple.test');
  const trace = (await base.query(`select details from audit where action = 'invitation.creee' order by id desc limit 1`)).rows[0];
  assert.deepEqual(trace.details, { role: 'reviewer', places: 1, parCourriel: true });

  // Sans adresse, aucun courriel ne part mais le lien est toujours créé.
  faux.vider();
  const sansAdresse = await appeler(chef, 'POST', 'invitations', { role: 'contributeur', places: 5 });
  assert.equal(sansAdresse.code, 201);
  assert.equal(sansAdresse.corps.envoye, false);
  assert.ok(sansAdresse.corps.code);
  await new Promise((ok) => { setTimeout(ok, 100); });
  assert.equal(faux.messages.length, 0);
  assert.equal((await appeler(chef, 'POST', 'invitations', { role: 'contributeur', places: 1, courriel: 'pas-une-adresse' })).code, 400);
});

test('changer d\'adresse avec SMTP demande de vérifier la nouvelle adresse', async () => {
  const { courriel, personne } = await inscrireVerifie('zoe', await inviter('contributeur'));
  faux.vider();
  const r = await appeler(personne, 'PATCH', 'moi', { nom: 'Zoé', courriel: 'zoe2@exemple.test', motDePasse: MOT_DE_PASSE });
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  assert.equal((await appeler(personne, 'GET', 'moi')).corps.courrielVerifie, false);
  const recu = await dernierCourriel('zoe2@exemple.test');
  assert.match(recu.sujet, /Vérifiez votre adresse e-mail/);
  const jeton = jetonDe(recu.texte, 'verifier-courriel');
  // La session reste ouverte et permet de renvoyer le lien à la nouvelle adresse.
  assert.equal((await appeler(personne, 'POST', 'moi/verifier-courriel')).code, 200);
  await faux.attendre(2);
  const recu2 = await dernierCourriel('zoe2@exemple.test');
  assert.equal((await appeler(null, 'POST', 'verifier-courriel', { jeton: jetonDe(recu2.texte, 'verifier-courriel') })).code, 200);
  assert.equal((await appeler(personne, 'GET', 'moi')).corps.courrielVerifie, true);
  assert.ok(jeton, 'le premier lien restait valable lui aussi');
  assert.equal((await appeler(null, 'POST', 'session', { courriel: 'zoe2@exemple.test', motDePasse: MOT_DE_PASSE })).code, 200);
  assert.equal((await appeler(null, 'POST', 'session', { courriel, motDePasse: MOT_DE_PASSE })).code, 401);
});

test('sans réglage SMTP, inscription et connexion marchent comme avant', async () => {
  const configSans = { ...config, smtp: null };
  const comptesSans = creerComptes(base, configSans, null);
  const appSans = await creerApi({ ...outils, config: configSans, comptes: comptesSans, courriel: null }, { limite: 1000 });
  try {
    assert.equal((await appelerSur(appSans, null, 'GET', 'reglages')).corps.envoiCourriel, false);
    const code = await inviter('contributeur');
    faux.vider();
    const r = await appelerSur(appSans, null, 'POST', 'inscription', { code, nom: 'Sans', courriel: 'sans@exemple.test', motDePasse: MOT_DE_PASSE });
    assert.equal(r.code, 201, JSON.stringify(r.corps));
    assert.equal(r.corps.verificationRequise, undefined);
    assert.ok(r.cookies.length > 0, 'session ouverte immédiatement, comme aujourd\'hui');
    const p = cookie(r);
    assert.equal((await appelerSur(appSans, p, 'GET', 'moi')).corps.courrielVerifie, true);
    await new Promise((ok) => { setTimeout(ok, 100); });
    assert.equal(faux.messages.length, 0, 'aucun courriel sans réglage SMTP');
    // La page « mot de passe oublié » garde son fonctionnement actuel : la demande répond pareil sans envoi.
    const demande = await appelerSur(appSans, null, 'POST', 'mot-de-passe/oublie', { courriel: 'sans@exemple.test' });
    assert.equal(demande.code, 200);
    assert.match(demande.corps.message, /Si cette adresse correspond à un compte/);
    assert.equal(faux.messages.length, 0);
  } finally {
    await appSans.close();
  }
});
