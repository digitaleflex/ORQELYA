// Épic « Paiements justes » : une voix acceptée se paie une fois, jamais deux.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import {
  affecter, appeler, base, chef, confierRecours, contester, corriger, creerCampagne, decider, derniereTrace, donnees, envoyer, etatsSommes,
  idDe, inscrire, inviter, juge, jugeId, mettreEnLot, ouvrir, payer, refuser, reussir, scene, sommeActive, traces, trancher, webm,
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
  const reglees = (await base.query(`select id from sommes_dues where id = any($1::uuid[]) and statut = 'regle' limit 2`, [sommes])).rows.map((r: any) => r.id);
  assert.equal((await appeler(chef, 'POST', 'lots', { moyen: 'Mobile Money', devise: 'XOF', sommes: reglees })).code, 409);
  const nouveau = await appeler(chef, 'POST', 'lots', { moyen: 'Virement', devise: 'XOF', sommes: enEchec });
  assert.equal(nouveau.code, 201, JSON.stringify(nouveau.corps));
  assert.equal(nouveau.corps.elements, 5);
  const nouvelItem = (await base.query('select id from lots_paiement_items where lot_id = $1 order by id limit 1', [nouveau.corps.id])).rows[0].id;
  assert.equal((await appeler(chef, 'POST', `lots/${nouveau.corps.id}/items/${nouvelItem}/tentatives`, { resultat: 'echoue', reference: 'OP-101', preuve: 'Nouvel échec' })).code, 201);
});
