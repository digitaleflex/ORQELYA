import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import pg from 'pg';
import { creerApi } from '../src/api.ts';
import { peutContesterDecision } from '../../interface/js/domaine.js';
import { migrer, ouvrirBase } from '../src/base.ts';
import { preparerPremierResponsable } from '../src/comptes.ts';
import { lireConfig } from '../src/config.ts';
import { terminerRevues } from '../src/revue-courte.ts';
import {
  ACCORD, ADRESSE, CODE, NOM, ORIGINE, ada, admin, affecter, app, appeler, appelerSur, audioNormal, audioSature,
  audioSilence, base, campagne, changerEtat, chef, coffre, cookie, corriger, creerCampagne, derniereTrace, donnees, dossier,
  envoyer, idDe, inscrire, inviter, juge, jugeId, kofi, outils, ouvrir, traces, webm, type Personne,
  confierRecours, contester, etatsSommes, refuser, reussir, scene,
} from './aide.ts';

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
