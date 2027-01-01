// Épic « Paiements justes » : une voix acceptée se paie une fois, jamais deux.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  appeler, base, chef, confierRecours, contester, corriger, decider, donnees, etatsSommes, mettreEnLot, payer, refuser, reussir, scene,
  sommeActive, trancher,
} from './aide.ts';

test('P1 : un paiement réussi se règle, il ne s\'annule plus', async () => {
  const s = await scene();
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const lot = await mettreEnLot(voix);
  await reussir(lot.tenter('reussi'));
  for (const annulation of [lot.annuler, lot.annulerItem, lot.clore]) await refuser(annulation(), /déjà réussi/);
  await assert.rejects(base.query("update lots_paiement_items set statut = 'annule', actif = false where id = $1", [lot.item]), /ne s'annule pas/);
  assert.deepEqual(await etatsSommes(voix), ['en_lot']);
  await reussir(lot.regler());
  await reussir(lot.clore());
  assert.deepEqual(await etatsSommes(voix), ['regle']);
});

test('P1 : un paiement échoué rend la somme à un autre lot', async () => {
  const s = await scene();
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const lot = await mettreEnLot(voix);
  await reussir(lot.tenter('inconnu'));
  await assert.rejects(base.query("update lots_paiement_items set statut = 'annule', actif = false where id = $1", [lot.item]), /ne s'annule pas/);
  await refuser(lot.annuler(), /rapproché/);
  await reussir(lot.rapprocher('echoue'));
  await reussir(lot.annuler());
  assert.deepEqual(await etatsSommes(voix), ['du']);
  await payer(voix);
});

test('P2 : retirer puis redonner son accord ne fait pas payer deux fois la même phrase', async () => {
  const s = await scene();
  const premiere = await s.envoyerVoix();
  await s.juger(premiere, 'accepte');
  await s.retirerAccord();
  await s.donnerAccord();
  const seconde = await s.envoyerVoix();
  await s.juger(seconde, 'accepte');
  assert.deepEqual([await etatsSommes(premiere), await etatsSommes(seconde)], [['du'], []]);
  const autrePhrase = await s.envoyerVoix('t2');
  await s.juger(autrePhrase, 'accepte');
  assert.deepEqual(await etatsSommes(autrePhrase), ['du'], 'une autre phrase reste due');
});

test('P3 : un recours ne touche pas à l\'argent déjà parti', async () => {
  const s = await scene({ reviewers: 2 });
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  await payer(voix);
  const recours = await contester(s.contributeur, voix);
  await confierRecours(recours, s.juges[1]);
  await reussir(trancher(s.juges[1], recours, 'a_corriger'));
  assert.deepEqual(await etatsSommes(voix), ['regle'], 'le règlement reste');
  await reussir(corriger(s.contributeur, voix, randomUUID()));
  await s.juger(voix, 'accepte');
  assert.deepEqual(await etatsSommes(voix), ['regle'], 'la nouvelle prise est déjà payée');
});

test('P3 : un paiement en cours pendant un recours se termine, puis la somme suit la décision', async () => {
  const s = await scene({ reviewers: 2 });
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const lot = await mettreEnLot(voix);
  await reussir(lot.tenter('inconnu'));
  const recours = await contester(s.contributeur, voix);
  await confierRecours(recours, s.juges[1]);
  await reussir(trancher(s.juges[1], recours, 'rejete'));
  assert.deepEqual(await etatsSommes(voix), ['en_lot'], 'l\'argent est peut-être parti');
  await reussir(lot.rapprocher('echoue'));
  assert.deepEqual(await etatsSommes(voix), ['annule'], 'rien n\'est parti et la voix est rejetée');
});

test('P4 : un règlement entièrement corrigé se paie de nouveau, une correction partielle non', async () => {
  const s = await scene();
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const reglement = await payer(voix);
  const corrigerDe = (montant: number) => reussir(appeler(chef, 'POST', `reglements/${reglement}/corrections`, { montant, motif: 'Argent revenu', preuve: 'Relevé' }));
  await corrigerDe(100);
  assert.deepEqual(await etatsSommes(voix), ['regle']);
  await corrigerDe(50);
  assert.deepEqual(await etatsSommes(voix), ['annule', 'du']);
  await payer(voix);
  assert.deepEqual(await etatsSommes(voix), ['annule', 'regle']);
});

test('S1 : chaque changement d\'état d\'une somme laisse une trace', async () => {
  const s = await scene();
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const somme = await sommeActive(voix);
  await payer(voix);
  const { rows } = await base.query('select precedent, statut, auteur_id from sommes_dues_etats where somme_due_id = $1 order by id', [somme]);
  assert.deepEqual(rows.map((r) => [r.precedent, r.statut]), [[null, 'du'], ['du', 'en_lot'], ['en_lot', 'regle']]);
  assert.ok(rows.every((r) => r.auteur_id));
  assert.equal((await donnees(chef)).sommesDues.find((x: any) => x.id === somme).statut, 'regle');
});

test('annuler une décision annule la somme, sauf si elle est déjà engagée', async () => {
  const s = await scene();
  const voix = await s.envoyerVoix();
  await s.juger(voix, 'accepte');
  const annulerDecision = () => appeler(s.juges[0], 'DELETE', `elements/${voix}/decision`);
  const lot = await mettreEnLot(voix);
  await refuser(annulerDecision(), /engagée/);
  await reussir(lot.annuler());
  await reussir(annulerDecision());
  assert.deepEqual(await etatsSommes(voix), ['annule']);
  await reussir(decider(s.juges[0], voix, 'accepte'));
  assert.deepEqual(await etatsSommes(voix), ['annule', 'du']);
});
