import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { creerApi } from '../src/api.ts';
import { lireConfig } from '../src/config.ts';
import { preparerDossier } from '../src/voix.ts';
import {
  ACCORD, ORIGINE, ada, affecter, app, appeler, appelerSur, campagne, chef, creerCampagne, donnees, dossier, envoyer, idDe, inscrire,
  inviter, juge, outils, ouvrir, webm, type Personne,
} from './aide.ts';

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

test('le serveur refuse un dossier qui ne survivrait pas à une mise à jour', async () => {
  const racine = (await import('node:fs')).statSync('/').dev;
  if ((await import('node:fs')).statSync(dossier).dev === racine) await assert.rejects(preparerDossier(dossier, true), /volume persistant/);
  assert.throws(() => lireConfig({}), /SECRET_SESSION/);
  assert.throws(() => lireConfig({
    URL_PUBLIQUE: ORIGINE, DATABASE_URL: 'postgres://x', SECRET_SESSION: 's'.repeat(40), DOSSIER_VOIX: dossier,
    ESPACE_DISQUE_MIN_MO: 'beaucoup',
  }), /ESPACE_DISQUE_MIN_MO/);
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
