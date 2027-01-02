import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  ACCORD, ada, appeler, base, campagne, chef, cookie, derniereTrace, donnees, idDe, inscrire, inviter, juge, kofi, traces, webm,
  type Personne,
} from './aide.ts';

test('équipe : lien annulé, nouveau mot de passe, compte désactivé', async () => {
  const code = await inviter('contributeur', 5);
  await appeler(chef, 'DELETE', `invitations/${code}`);
  assert.equal((await appeler(null, 'POST', 'inscription', { code, nom: 'z', courriel: 'z@exemple.test', motDePasse: 'motdepasse-test' })).code, 404);
  const { membres } = await donnees(chef);
  const id = (nom: string) => membres.find((m: any) => m.nom === nom).id;
  const { motDePasse } = (await appeler(chef, 'POST', `membres/${id('kofi')}/mot-de-passe`)).corps;
  assert.equal((await appeler(kofi, 'GET', 'moi')).code, 401, 'l\'ancienne session est fermée');
  const connexion = { courriel: 'kofi@exemple.test', motDePasse };
  Object.assign(kofi, cookie(await appeler(null, 'POST', 'session', connexion)));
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
