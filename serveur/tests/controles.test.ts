import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { creerControles, VERSION_CONTROLES } from '../src/controles.ts';
import {
  affecter, appeler, attendreControle, audioNormal, audioSature, audioSilence, base, chef, creerCampagne, donnees, envoyer, inscrire,
  inviter, juge, jugeId, outils, ouvrir,
} from './aide.ts';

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
