import assert from 'node:assert/strict';
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { creerApi } from '../src/api.ts';
import { copierVoix, effacerVoixRetirees, retrouverVoix } from '../src/copies.ts';
import { terminerRevues } from '../src/revue-courte.ts';
import {
  ACCORD, ada, affecter, app, appeler, appelerSur, attendreControle, base, campagne, chef, coffre, corriger, creerCampagne, donnees, dossier,
  envoyer, idDe, inscrire, inviter, juge, jugeId, kofi, outils, ouvrir, webm,
} from './aide.ts';

test('parcours : accord, envoi, revue, somme due, historique', async () => {
  assert.equal((await envoyer(ada, 't1')).code, 403, 'pas d\'envoi sans accord');
  assert.deepEqual(await readdir(dossier), [], 'un envoi refusé ne laisse pas de fichier');
  assert.equal((await appeler(ada, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  assert.equal((await donnees(ada)).accords[0].texte, ACCORD);

  const un = await envoyer(ada, 't1');
  assert.equal(un.code, 201);
  assert.equal((await envoyer(ada, 't1', un.id)).code, 200, 'un renvoi ne crée pas de doublon');
  assert.equal((await envoyer(ada, 't1')).code, 409, 'une phrase ne peut pas être payée deux fois');
  assert.equal((await envoyer(ada, 't9')).code, 400);
  assert.equal((await envoyer(ada, 't2', randomUUID(), Buffer.alloc(300, 65))).code, 415);
  assert.equal((await envoyer(ada, 't2', randomUUID(), Buffer.concat([webm(), Buffer.alloc(2_000_000)]))).code, 413);

  // Chacun ne voit que ce qui le concerne.
  assert.equal((await donnees(kofi)).elements.length, 0);
  assert.equal((await appeler(kofi, 'GET', `elements/${un.id}/audio`)).code, 404);
  // Un reviewer sans affectation ne voit rien, n'écoute rien et ne décide rien.
  assert.equal((await donnees(juge)).elements.length, 0);
  assert.ok(!(await donnees(juge)).campagnes.some((c: any) => c.id === campagne));
  assert.equal((await appeler(juge, 'GET', `elements/${un.id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 403);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const vuParJuge = await donnees(juge);
  assert.equal(vuParJuge.elements.length, 1);
  assert.match(vuParJuge.elements[0].contributeurNom, /^Contributeur /);
  assert.ok(!vuParJuge.elements.some((e: any) => String(e.contributeurNom || '').includes('ada')));
  assert.ok(!vuParJuge.elements.some((e: any) => e.contributeurNom === 'ada'), 'le pseudonyme du contributeur n\'est pas transmis');
  assert.deepEqual((await appeler(juge, 'GET', `elements/${un.id}/audio`)).corps, webm());

  // Deux décisions en même temps : une seule passe.
  const deux = await Promise.all([1, 2].map(() => appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })));
  assert.deepEqual(deux.map((r) => r.code).sort(), [200, 400]);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: false, motif: '' })).code, 400, 'un rejet a un motif');
  const refusGestionnaire = await appeler(chef, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusGestionnaire.code, 403, 'le gestionnaire de la campagne ne décide pas');
  assert.match(refusGestionnaire.corps.message, /gestionnaire/);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.deepEqual((await base.query('select resultat from decisions order by id')).rows.map((l) => l.resultat), ['accepte', 'annule', 'accepte']);
  await assert.rejects(base.query('delete from decisions'), /ajout seul/);
  await assert.rejects(base.query("update decisions set resultat = 'rejete'"), /ajout seul/);

  await attendreControle((await donnees(chef)).elements[0].revisionId); // le contrôle du son change aussi les données
  const { revision } = await donnees(chef);
  assert.equal((await appeler(chef, 'GET', `donnees?depuis=${revision}`)).code, 204);
});

test('personne ne juge sa propre voix, même après un changement de rôle', async () => {
  const deux = await envoyer(ada, 't2');
  const adaId = await idDe('ada');
  await base.query("update appartenances set role = 'reviewer' where membre_id = (select id from membres where nom = 'ada')");
  assert.equal((await affecter(campagne, adaId)).code, 409, 'un contributeur n\'est pas affecté à sa propre voix');
  assert.equal((await appeler(ada, 'POST', `elements/${deux.id}/decision`, { accepte: true, motif: '' })).code, 403);
  await base.query("update appartenances set role = 'contributeur' where membre_id = (select id from membres where nom = 'ada')");
});

test('copie de secours chiffrée, puis remise en place d\'un fichier perdu', async () => {
  assert.equal(await copierVoix(outils), 2);
  assert.equal(await copierVoix(outils), 0);
  assert.equal(coffre.size, 2);
  for (const o of coffre.values()) assert.ok(!o.includes(Buffer.alloc(50, 1)), 'le contenu est illisible sans la clé');
  const [fichier] = await readdir(dossier);
  await rm(join(dossier, fichier));
  assert.deepEqual(await retrouverVoix(outils), { retrouvees: 1, perdues: 0 });
  assert.deepEqual(await readFile(join(dossier, fichier)), webm());
});

test('retrait : fichiers et copies effacés, somme acceptée toujours due, nouvel accord possible', async () => {
  const [{ id }] = (await donnees(ada)).elements;
  assert.equal((await appeler(ada, 'DELETE', `campagnes/${campagne}/accord`)).code, 200);
  assert.deepEqual(await readdir(dossier), []);
  assert.equal(coffre.size, 0);
  assert.equal((await appeler(chef, 'GET', `elements/${id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'DELETE', `elements/${id}/decision`)).code, 404, 'la somme due ne peut plus être annulée');
  const d = await donnees(chef);
  assert.ok(d.accords[0].retireLe && d.elements.every((e: any) => e.retireLe));
  assert.ok(d.elements.every((e: any) => e.retireLe), 'les enregistrements retirés restent visibles avec leur statut');
  assert.equal((await envoyer(ada, 't3')).code, 403);
  assert.equal((await appeler(ada, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  assert.equal((await envoyer(ada, 't3')).code, 201);
  assert.equal(await effacerVoixRetirees(outils), 0);
});

test('sans conservation : la voix part après la revue, la décision et la somme restent', async () => {
  const lea = await inscrire(await inviter('contributeur'), 'lea');
  await appeler(lea, 'POST', `campagnes/${campagne}/accord`);
  const [un, deux, trois] = [await envoyer(lea, 't1'), await envoyer(lea, 't2'), await envoyer(lea, 't3')];
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' });
  assert.deepEqual(await terminerRevues(outils), { effacees: 0, expirees: 0 }, 'une heure pour corriger');
  await base.query("update revisions set decide_le = now() - interval '2 hours' where element_id = $1", [un.id]);
  await base.query("update revisions set soumise_le = now() - interval '8 days' where element_id = $1", [deux.id]);
  const { rows: [{ fichier }] } = await base.query('select fichier from revisions where element_id = $1', [trois.id]);
  await rm(join(dossier, fichier)); // comme une mise à jour sans volume
  assert.deepEqual(await terminerRevues(outils), { effacees: 1, expirees: 2 });
  assert.equal((await appeler(juge, 'GET', `elements/${un.id}/audio`)).code, 404);
  assert.equal((await appeler(juge, 'DELETE', `elements/${un.id}/decision`)).code, 409);
  const { elements } = await donnees(lea);
  assert.deepEqual(elements.map((e: any) => [e.statut, Boolean(e.effaceLe)]).sort(), [['accepte', true], ['rejete', true], ['rejete', true]]);
  assert.equal((await envoyer(lea, 't2')).code, 201, 'une phrase expirée peut être relue');
  assert.deepEqual(await terminerRevues(outils), { effacees: 0, expirees: 0 });
});

test('révisions : demander une correction, enregistrer une nouvelle prise, une seule somme due', async () => {
  const nina = await inscrire(await inviter('contributeur'), 'mila');
  assert.equal((await appeler(nina, 'POST', `campagnes/${campagne}/accord`)).code, 201);
  const un = await envoyer(nina, 't1');
  const deux = await envoyer(nina, 't2');
  assert.equal(un.code, 201);
  assert.equal(deux.code, 201);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const d0 = await donnees(nina);
  assert.equal(d0.contributions.length, 2);
  assert.ok(d0.contributions.every((c: any) => c.etat === 'en_verification'));
  const e1 = d0.elements.find((e: any) => e.id === un.id);
  assert.equal(e1.revisionNumero, 1);
  assert.equal(e1.nombreRevisions, 1);
  const r1 = e1.revisionId;

  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'a_corriger', motif: '' })).code, 400, 'une correction a un motif');
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond', revision: r1 })).code, 200);
  const d1 = await donnees(nina);
  const apres1 = d1.elements.find((e: any) => e.id === un.id);
  assert.equal(apres1.statut, 'a_corriger');
  assert.equal(apres1.motif, 'Bruit de fond');
  assert.equal(apres1.decision.resultat, 'a_corriger');
  assert.equal(apres1.decision.revisionId, r1);
  assert.equal(d1.contributions.find((c: any) => c.id === apres1.contributionId).etat, 'a_corriger');

  // Seule la personne concernée corrige, avec l'identifiant de sa nouvelle révision.
  const r2 = randomUUID();
  assert.equal((await corriger(juge, un.id, r2)).code, 403);
  assert.equal((await corriger(ada, un.id, r2)).code, 404);
  assert.equal((await corriger(nina, un.id, r2)).code, 201);
  assert.equal((await corriger(nina, un.id, r2)).code, 200, 'une coupure pendant l\'envoi ne crée pas de doublon');
  assert.equal((await affecter(campagne, jugeId)).code, 201, 'la nouvelle révision doit être affectée');
  const d2 = await donnees(nina);
  const apres2 = d2.elements.find((e: any) => e.id === un.id);
  assert.equal(apres2.statut, 'envoye');
  assert.equal(apres2.motif, null);
  assert.equal(apres2.revisionId, r2);
  assert.equal(apres2.revisionNumero, 2);
  assert.equal(apres2.nombreRevisions, 2);
  assert.equal(apres2.decision, null);
  assert.deepEqual(d2.revisions.filter((r: any) => r.elementId === un.id).map((r: any) => [r.numero, r.statut, r.motif]),
    [[1, 'a_corriger', 'Bruit de fond'], [2, 'envoye', null]]);
  assert.equal(d2.contributions.find((c: any) => c.id === apres2.contributionId).etat, 'en_verification');
  assert.deepEqual((await appeler(juge, 'GET', `elements/${un.id}/audio`)).corps, webm(2));

  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'accepte', motif: '', revision: r1 })).code, 409, 'une décision vise la révision courante');
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { resultat: 'accepte', motif: '', revision: r2 })).code, 200);
  const d3 = await donnees(nina);
  const accepte = d3.elements.find((e: any) => e.id === un.id);
  assert.equal(accepte.statut, 'accepte');
  assert.equal(accepte.decision.revisionId, r2);
  assert.equal(d3.contributions.find((c: any) => c.id === accepte.contributionId).etat, 'acceptee');

  // Un rejet aussi peut être suivi d'une nouvelle prise, sur le même élément.
  const revDeux = (await donnees(nina)).elements.find((e: any) => e.id === deux.id).revisionId;
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { resultat: 'rejete', motif: 'Phrase incomplète', revision: revDeux })).code, 200);
  const r3 = randomUUID();
  assert.equal((await corriger(nina, deux.id, r3)).code, 201);
  assert.equal((await affecter(campagne, jugeId)).code, 201);
  const d4 = await donnees(nina);
  const e2 = d4.elements.find((e: any) => e.id === deux.id);
  assert.equal(e2.revisionNumero, 2);
  assert.equal(e2.statut, 'envoye');
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { resultat: 'accepte', motif: '', revision: e2.revisionId })).code, 200);

  const final = await donnees(nina);
  const ninaId = final.elements.find((e: any) => e.id === un.id).contributeurId;
  const acceptes = final.elements.filter((e: any) => e.contributeurId === ninaId && e.statut === 'accepte');
  assert.equal(acceptes.length, 2);
  assert.deepEqual(await base.query(`select count(*)::int as nombre, sum(prix)::int as total from (
      select distinct on (e.id) e.id, e.prix from elements e where e.contributeur_id = $1 and e.statut = 'accepte') s`, [ninaId]).then((r) => r.rows[0]),
  { nombre: 2, total: 300 });

  // La base refuse une seconde révision acceptée pour le même élément.
  await assert.rejects(base.query(`insert into revisions (id, element_id, numero, soumise_par, mime, duree_ms, octets, sha256, cretes, fichier, statut, decide_le, est_courante, version_id)
    select gen_random_uuid(), element_id, numero + 10, soumise_par, mime, duree_ms, octets, sha256, cretes, gen_random_uuid()::text, 'accepte', now(), false, version_id
    from revisions where element_id = $1 and statut = 'accepte' limit 1`, [un.id]), /revisions_un_accepte/);
});

test('seuil d\'espace disque : l\'envoi s\'arrête proprement sans perdre la prise', async () => {
  const contributeur = await inscrire(await inviter('contributeur'), 'disque');
  const camp = await creerCampagne('Disque plein', 'Un\nDeux');
  await ouvrir(camp);
  assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const pleine = await creerApi({ ...outils, config: { ...outils.config, espaceDisqueMinOctets: Number.MAX_SAFE_INTEGER } }, { limite: 1000 });
  const envoiSur = (application: typeof app, id: string = randomUUID()) => appelerSur(application, contributeur, 'PUT',
    `elements/${id}?campagne=${camp}&tache=t1&dureeMs=1500&cretes=0.1`, webm(), { 'content-type': 'audio/webm' });

  const avant = (await readdir(dossier)).length;
  const refus = await envoiSur(pleine);
  assert.equal(refus.code, 507);
  assert.match(refus.corps.message, /assez d'espace/);
  assert.match(refus.corps.message, /gardé sur ce téléphone/);
  assert.equal((await readdir(dossier)).length, avant, 'aucun fichier écrit quand le disque est sous le seuil');

  // Le même envoi passe dès que le seuil est respecté, puis une correction est aussi bloquée si le disque manque.
  const voixId = randomUUID();
  const voix = await envoiSur(app, voixId);
  assert.equal(voix.code, 201);
  assert.equal((await affecter(camp, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${voixId}/decision`, { resultat: 'rejete', motif: 'Bruit de fond' })).code, 200);
  const avantCorrection = (await readdir(dossier)).length;
  const revisionId = randomUUID();
  const correctionRefusee = await appelerSur(pleine, contributeur, 'PUT',
    `elements/${voixId}/revisions/${revisionId}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' });
  assert.equal(correctionRefusee.code, 507);
  assert.match(correctionRefusee.corps.message, /gardé sur ce téléphone/);
  assert.equal((await readdir(dossier)).length, avantCorrection);
  assert.equal((await appelerSur(app, contributeur, 'PUT',
    `elements/${voixId}/revisions/${revisionId}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' })).code, 201);
  await pleine.close();
});
