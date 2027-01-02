import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerApi } from '../src/api.ts';
import { preparerPremierResponsable } from '../src/comptes.ts';
import { CODE, ORIGINE, appeler, base, cookie, inscrire, inviter, juge, outils } from './aide.ts';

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

test('chacun change son mot de passe, et les autres sessions se ferment', async () => {
  const entrer = (motDePasse: string) => appeler(null, 'POST', 'session', { courriel: 'juge@exemple.test', motDePasse });
  const telephone = cookie(await entrer('motdepasse-test'));
  const changer = (actuel: string, nouveau: string) => appeler(juge, 'POST', 'moi/mot-de-passe', { actuel, nouveau });
  assert.equal((await changer('faux-mot-de-passe', 'nouveau-mot-de-passe')).code, 400);
  assert.equal((await changer('motdepasse-test', 'court')).code, 400);
  const r = await changer('motdepasse-test', 'nouveau-mot-de-passe');
  assert.equal(r.code, 200);
  Object.assign(juge, cookie(r));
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

test('la dernière place d\'un lien ne sert qu\'à une personne', async () => {
  const code = await inviter('contributeur', 1);
  const r = await Promise.all(['p1', 'p2'].map((nom) => appeler(null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' })));
  assert.deepEqual(r.map((x) => x.code).sort(), [201, 404]);
  assert.equal((await base.query("select 1 from auth_user where email like 'p_@exemple.test'")).rowCount, 1, 'le compte refusé est effacé');
});
