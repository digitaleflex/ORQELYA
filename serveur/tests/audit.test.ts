import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  ACCORD, affecter, appeler, base, chef, cookie, creerCampagne, derniereTrace, donnees, envoyer, idDe, inscrire, inviter,
  ouvrir, traces, webm,
} from './aide.ts';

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
