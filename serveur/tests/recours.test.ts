import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { peutContesterDecision } from '../../interface/js/domaine.js';
import { terminerRevues } from '../src/revue-courte.ts';
import {
  ACCORD, ada, affecter, appeler, base, chef, confierRecours, contester, corriger, creerCampagne, donnees, dossier, envoyer, etatsSommes,
  idDe, inscrire, inviter, outils, ouvrir, refuser, reussir, scene, webm, type Personne,
} from './aide.ts';

test('recours : suspension, reviewer indépendant, décision initiale conservée et somme due mise à jour', async () => {
  const camp = await creerCampagne('Recours');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'appel-c');
  const autre = await inscrire(await inviter('contributeur'), 'appel-autre');
  const j1 = await inscrire(await inviter('reviewer'), 'appel-j1');
  const j2 = await inscrire(await inviter('reviewer'), 'appel-j2');
  const [j1Id, j2Id] = [await idDe('appel-j1'), await idDe('appel-j2')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  const v2 = await envoyer(contrib, 't2', randomUUID(), webm(), camp);
  const v3 = await envoyer(contrib, 't3', randomUUID(), webm(), camp);
  for (const v of [v1, v2, v3]) assert.equal(v.code, 201, JSON.stringify(v.corps));
  assert.equal((await affecter(camp, j1Id)).code, 201);
  for (const v of [v1, v2]) assert.equal((await appeler(j1, 'POST', `elements/${v.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await appeler(j1, 'POST', `elements/${v3.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);

  const dep = await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'La règle a été mal appliquée.', typeMotif: 'mauvaise_application_des_regles' });
  assert.equal(dep.code, 201, JSON.stringify(dep.corps));
  const recId = dep.corps.id;
  const suspendu = await donnees(chef);
  const recours = suspendu.recours.find((r: any) => r.id === recId);
  assert.equal(recours.statut, 'soumis');
  const somme1 = suspendu.sommesDues.find((s: any) => s.elementId === v1.id);
  assert.equal(somme1.statut, 'suspendu');

  assert.equal((await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j1Id })).code, 403);
  const affecte = await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j2Id });
  assert.equal(affecte.code, 201, JSON.stringify(affecte.corps));

  const decide = await appeler(j2, 'POST', `recours/${recId}/decision`, {
    decision: 'infirme', resultat: 'rejete', motif: 'La règle n\'a pas été appliquée.',
  });
  assert.equal(decide.code, 200, JSON.stringify(decide.corps));
  const apres = await donnees(chef);
  assert.equal(apres.elements.find((e: any) => e.id === v1.id).statut, 'rejete');
  const sommeAnnulee = (await base.query(`select id, statut from sommes_dues where element_id = $1`, [v1.id])).rows[0];
  assert.equal(sommeAnnulee.statut, 'annule');

  const rec3 = await appeler(contrib, 'POST', `elements/${v3.id}/recours`, { motif: 'Élément nouveau pertinent.', typeMotif: 'element_nouveau' });
  assert.equal(rec3.code, 201, JSON.stringify(rec3.corps));
  assert.equal((await appeler(chef, 'POST', `recours/${rec3.corps.id}/affecter`, { reviewerId: j2Id })).code, 201);
  const infirme3 = await appeler(j2, 'POST', `recours/${rec3.corps.id}/decision`, { decision: 'infirme', resultat: 'accepte', motif: 'La voix est claire.' });
  assert.equal(infirme3.code, 200, JSON.stringify(infirme3.corps));
  const v3Apres = await donnees(chef);
  assert.equal(v3Apres.elements.find((e: any) => e.id === v3.id).statut, 'accepte');

  const rec2 = await appeler(contrib, 'POST', `elements/${v2.id}/recours`, { motif: 'Vérification demandée.', typeMotif: 'erreur_de_fait' });
  assert.equal(rec2.code, 201);
  assert.equal((await appeler(chef, 'POST', `recours/${rec2.corps.id}/affecter`, { reviewerId: j2Id })).code, 201);
  const confirme = await appeler(j2, 'POST', `recours/${rec2.corps.id}/decision`, { decision: 'confirme', motif: 'La décision est régulière.' });
  assert.equal(confirme.code, 200, JSON.stringify(confirme.corps));
  const vuConfirme = await donnees(chef);
  assert.equal(vuConfirme.elements.find((e: any) => e.id === v2.id).statut, 'accepte');
  assert.equal(vuConfirme.sommesDues.find((s: any) => s.elementId === v2.id).statut, 'du');
});

test('recours : un retrait de l\'accord ferme le recours ouvert et remet la somme due', async () => {
  const camp = await creerCampagne('Retrait recours');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'ret-c');
  const j1 = await inscrire(await inviter('reviewer'), 'ret-j1');
  const j2 = await inscrire(await inviter('reviewer'), 'ret-j2');
  const [j1Id, j2Id] = [await idDe('ret-j1'), await idDe('ret-j2')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  assert.equal(v1.code, 201);
  assert.equal((await affecter(camp, j1Id)).code, 201);
  assert.equal((await appeler(j1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const rec = await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'À revoir', typeMotif: 'mauvaise_application_des_regles' });
  assert.equal(rec.code, 201);
  const recId = rec.corps.id;
  assert.equal((await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j2Id })).code, 201);
  assert.equal((await appeler(contrib, 'DELETE', `campagnes/${camp}/accord`)).code, 200);
  const apres = await donnees(chef);
  assert.equal(apres.recours.find((r: any) => r.id === recId).statut, 'irrecevable');
  const somme = (await base.query(`select statut from sommes_dues where element_id = $1`, [v1.id])).rows[0];
  assert.equal(somme.statut, 'du');
});

test('recours : un recours fermé ne peut plus être affecté ni décidé', async () => {
  const camp = await creerCampagne('Recours fermé');
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'ferme-c');
  const j1 = await inscrire(await inviter('reviewer'), 'ferme-j1');
  const j2 = await inscrire(await inviter('reviewer'), 'ferme-j2');
  const [j1Id, j2Id] = [await idDe('ferme-j1'), await idDe('ferme-j2')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  assert.equal(v1.code, 201);
  assert.equal((await affecter(camp, j1Id)).code, 201);
  assert.equal((await appeler(j1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const rec = await appeler(contrib, 'POST', `elements/${v1.id}/recours`, { motif: 'À revoir', typeMotif: 'mauvaise_application_des_regles' });
  assert.equal(rec.code, 201);
  const recId = rec.corps.id;
  assert.equal((await appeler(contrib, 'DELETE', `campagnes/${camp}/accord`)).code, 200);
  assert.equal((await appeler(chef, 'POST', `recours/${recId}/affecter`, { reviewerId: j2Id })).code, 409);
  assert.match((await appeler(j2, 'POST', `recours/${recId}/decision`, { decision: 'confirme', motif: 'x' })).corps.message, /fermé/i);
});

const recourir = (p: Personne, id: string) => appeler(p, 'POST', `elements/${id}/recours`, { motif: 'Décision à revoir' });
const ecouter = (p: Personne, id: string) => appeler(p, 'GET', `elements/${id}/audio`);
const vieillirDecision = (id: string) => base.query("update revisions set decide_le = now() - interval '2 hours' where element_id = $1", [id]);
const REFUS_PRISE = /Attendez sa décision avant de la réenregistrer/;

test('recours : le son reste écoutable après le délai normal, puis il est effacé une fois le recours décidé', async () => {
  const { contributeur, juges: [j1, j2], envoyerVoix, juger } = await scene({ reviewers: 2 });
  const id = await envoyerVoix();
  await juger(id, 'rejete', j1);
  const recours = await contester(contributeur, id);
  await confierRecours(recours, j2);
  await vieillirDecision(id);
  await terminerRevues(outils);
  await reussir(ecouter(j2, id));
  await reussir(appeler(j2, 'POST', `recours/${recours}/decision`, { decision: 'confirme', motif: 'Après écoute' }));
  await vieillirDecision(id);
  await terminerRevues(outils);
  assert.equal((await ecouter(chef, id)).code, 404);
});

test('recours : refusé sur une voix effacée, retirée ou remplacée par une autre', async () => {
  const { camp, contributeur, envoyerVoix, juger, retirerAccord } = await scene();
  const [effacee, remplacee] = [await envoyerVoix('t1'), await envoyerVoix('t2')];
  for (const id of [effacee, remplacee]) await juger(id, 'rejete');
  await vieillirDecision(effacee);
  await terminerRevues(outils);
  await refuser(recourir(contributeur, effacee), /son de cette voix est effacé/);
  assert.equal((await envoyer(contributeur, 't2', undefined, undefined, camp)).code, 201);
  await refuser(recourir(contributeur, remplacee), /Une autre voix de cette phrase/);
  await refuser(recourir(ada, remplacee), /n'existe pas/, 404);
  await retirerAccord();
  await refuser(recourir(contributeur, remplacee), /Cette voix est retirée/);
});

test('recours : aucune nouvelle prise tant qu\'il est ouvert, puis la voix peut être refaite', async () => {
  const { camp, contributeur, juges: [j1, j2], envoyerVoix, juger } = await scene({ reviewers: 2 });
  const id = await envoyerVoix();
  await juger(id, 'rejete', j1);
  const recours = await contester(contributeur, id);
  const vu = await donnees(contributeur);
  assert.equal(peutContesterDecision(vu.elements.find((e: any) => e.id === id), vu.recours), false, 'le bouton « Contester » disparaît');
  const fichiers = (await readdir(dossier)).sort();
  await refuser(corriger(contributeur, id, randomUUID()), REFUS_PRISE);
  await refuser(envoyer(contributeur, 't1', undefined, undefined, camp), REFUS_PRISE);
  assert.deepEqual((await readdir(dossier)).sort(), fichiers, 'aucun fichier gardé');
  assert.equal((await envoyer(contributeur, 't2', undefined, undefined, camp)).code, 201, 'les autres phrases restent ouvertes');
  await confierRecours(recours, j2);
  await reussir(appeler(j2, 'POST', `recours/${recours}/decision`, { decision: 'confirme', motif: 'Après écoute' }));
  assert.equal((await corriger(contributeur, id, randomUUID())).code, 201);
});

test('recours et nouvelle prise au même moment : un seul réussit, par les deux routes', async () => {
  const { camp, contributeur, envoyerVoix, juger } = await scene();
  const prises: Record<string, (id: string) => ReturnType<typeof appeler>> = {
    t1: (id) => corriger(contributeur, id, randomUUID()),
    t2: () => envoyer(contributeur, 't2', undefined, undefined, camp),
  };
  for (const [tache, reprendre] of Object.entries(prises)) {
    const id = await envoyerVoix(tache);
    await juger(id, 'rejete');
    const [recours, prise] = await Promise.all([recourir(contributeur, id), reprendre(id)]);
    assert.deepEqual([recours.code, prise.code].sort(), [201, 409], `${JSON.stringify(recours.corps)} ${JSON.stringify(prise.corps)}`);
    const { rows: [etat] } = await base.query(`select
        (select count(*)::int from recours where element_id = $1 and statut = 'soumis') as recours,
        (select count(*)::int from revisions r join elements e on e.id = r.element_id where e.campagne_id = $2 and e.tache_id = $3) as prises`, [id, camp, tache]);
    assert.deepEqual(etat, recours.code === 201 ? { recours: 1, prises: 1 } : { recours: 0, prises: 2 });
  }
});

test('recours : un fichier perdu ferme le recours et la somme suit la décision en vigueur', async () => {
  const { contributeur, envoyerVoix, juger } = await scene();
  const id = await envoyerVoix();
  await juger(id, 'accepte');
  const recours = await contester(contributeur, id);
  assert.deepEqual(await etatsSommes(id), ['suspendu']);
  await rm(join(dossier, (await base.query('select fichier from revisions where element_id = $1', [id])).rows[0].fichier));
  await terminerRevues(outils);
  const { rows: [ferme] } = await base.query('select statut, motif_decision from recours where id = $1', [recours]);
  assert.deepEqual(ferme, { statut: 'irrecevable', motif_decision: 'Le son n\'est plus disponible' });
  assert.deepEqual(await etatsSommes(id), ['du']);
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
