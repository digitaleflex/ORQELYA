import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { affecterAutomatiquement } from '../src/affectation.ts';
import { creerApi } from '../src/api.ts';
import {
  ACCORD, affecter, appeler, appelerSur, base, chef, cookie, corriger, creerCampagne, donnees, envoyer, idDe, inscrire,
  inviter, outils, ouvrir, webm, type Personne,
} from './aide.ts';

test('affectations : un reviewer ne voit que ses voix affectées, jamais le gestionnaire', async () => {
  const r1 = await inscrire(await inviter('reviewer'), 'r1');
  const r2 = await inscrire(await inviter('reviewer'), 'r2');
  const contributeur = await inscrire(await inviter('contributeur'), 'c22');
  const [r1Id, r2Id, contributeurId] = [await idDe('r1'), await idDe('r2'), await idDe('c22')];
  const a = await creerCampagne('Affectations A');
  const b = await creerCampagne('Affectations B');
  await ouvrir(a); await ouvrir(b);
  for (const camp of [a, b]) assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const va1 = await envoyer(contributeur, 't1', randomUUID(), webm(), a);
  const va2 = await envoyer(contributeur, 't2', randomUUID(), webm(), a);
  const vb1 = await envoyer(contributeur, 't1', randomUUID(), webm(), b);
  for (const r of [va1, va2, vb1]) assert.equal(r.code, 201);

  // Seul le responsable affecte, et seulement à un reviewer de l'espace.
  assert.equal((await affecter(a, r1Id, r1)).code, 403);
  assert.equal((await affecter(a, r1Id, contributeur)).code, 403);
  assert.equal((await affecter(a, contributeurId)).code, 400);

  // Sans affectation, un reviewer ne voit rien, n'écoute rien et ne décide rien.
  const avant = await donnees(r1);
  assert.ok(!avant.campagnes.some((c: any) => c.id === a || c.id === b));
  assert.equal(avant.elements.length + avant.revisions.length + avant.contributions.length, 0);
  assert.equal((await appeler(r1, 'GET', `elements/${va1.id}/audio`)).code, 404);
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // Les droits du responsable (consultation, audio) et du contributeur restent intacts.
  assert.ok((await donnees(contributeur)).elements.some((e: any) => e.id === va1.id));
  assert.equal((await appeler(contributeur, 'GET', `elements/${va1.id}/audio`)).code, 200);
  assert.ok((await donnees(chef)).elements.some((e: any) => e.id === vb1.id));
  assert.equal((await appeler(chef, 'GET', `elements/${va1.id}/audio`)).code, 200);

  const creees = await affecter(a, r1Id);
  assert.equal(creees.code, 201);
  assert.equal(creees.corps.affectations.length, 2, 'une affectation par révision en attente');
  const vu = await donnees(r1);
  assert.deepEqual(vu.campagnes.map((c: any) => c.id), [a], 'seule la campagne affectée est visible');
  assert.deepEqual(vu.elements.map((e: any) => e.id).sort(), [va1.id, va2.id].sort());
  assert.ok(vu.elements.every((e: any) => e.affectationId && e.affectationEtat === 'assigned'));
  assert.ok(vu.revisions.every((r: any) => [va1.id, va2.id].includes(r.elementId)));
  assert.ok(vu.contributions.every((c: any) => c.campagneId === a));
  assert.ok(!vu.elements.some((e: any) => e.contributeurNom === 'c22'), 'le pseudonyme du contributeur n\'est pas transmis');
  assert.equal((await appeler(r1, 'GET', `elements/${vb1.id}/audio`)).code, 404);
  assert.equal((await appeler(r1, 'POST', `elements/${vb1.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // Un autre reviewer non affecté est refusé, et le gestionnaire ne décide jamais.
  assert.equal((await appeler(r2, 'GET', `elements/${va1.id}/audio`)).code, 404);
  assert.equal((await appeler(r2, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 403);
  const refusGestionnaire = await appeler(chef, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusGestionnaire.code, 403);
  assert.match(refusGestionnaire.corps.message, /gestionnaire/);
  assert.equal((await affecter(a, r2Id)).code, 409, 'les voix déjà affectées ne sont pas prises');

  // État et historique : assigned -> in_progress -> completed -> in_progress -> completed.
  const affVa1 = async () => (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r1Id && x.elementId === va1.id);
  assert.equal((await affVa1()).etat, 'assigned');
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned']);
  assert.equal((await appeler(r1, 'GET', `elements/${va1.id}/audio`)).code, 200);
  assert.equal((await affVa1()).etat, 'in_progress');
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 200);
  assert.equal((await affVa1()).etat, 'completed');
  assert.ok((await affVa1()).termineeLe);
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned', 'in_progress', 'completed']);
  assert.equal((await appeler(r1, 'DELETE', `elements/${va1.id}/decision`)).code, 200);
  assert.equal((await affVa1()).etat, 'in_progress');
  assert.equal((await affVa1()).termineeLe, null);
  assert.deepEqual((await affVa1()).historique.map((h: any) => h.etat), ['assigned', 'in_progress', 'completed', 'in_progress']);
  assert.equal((await appeler(r1, 'POST', `elements/${va1.id}/decision`, { accepte: true, motif: '' })).code, 200);

  // Récusation : motif obligatoire, la voix est libérée, l'affectation reste dans l'historique.
  const affVa2 = (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r1Id && x.elementId === va2.id);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: '   ' })).code, 400);
  assert.equal((await appeler(r2, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Conflit' })).code, 404);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Lien familial avec le contributeur' })).code, 200);
  const recusee = (await donnees(chef)).affectations.find((x: any) => x.id === affVa2.id);
  assert.equal(recusee.etat, 'recused');
  assert.equal(recusee.motifRecusation, 'Lien familial avec le contributeur');
  assert.ok(recusee.recuseeLe);
  assert.deepEqual(recusee.historique.map((h: any) => [h.etat, h.motif]), [['assigned', null], ['recused', 'Lien familial avec le contributeur']]);
  const vuRecuse = await donnees(r1);
  assert.ok(!vuRecuse.elements.some((e: any) => e.id === va2.id));
  assert.ok(vuRecuse.affectations.some((x: any) => x.id === affVa2.id && x.etat === 'recused'));
  assert.equal((await appeler(r1, 'GET', `elements/${va2.id}/audio`)).code, 404);
  const refusRecuse = await appeler(r1, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusRecuse.code, 403);
  assert.match(refusRecuse.corps.message, /récusé/);
  assert.equal((await appeler(r1, 'POST', `affectations/${affVa2.id}/recuser`, { motif: 'Encore' })).code, 409);
  assert.equal((await appeler(r2, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' })).code, 403);

  // La voix récusée est libre pour r2 ; l'affectation récusée reste présente.
  const reaffecte = await affecter(a, r2Id);
  assert.equal(reaffecte.code, 201);
  assert.equal(reaffecte.corps.affectations.length, 1);
  assert.deepEqual((await donnees(r2)).elements.map((e: any) => e.id), [va2.id]);
  assert.equal((await appeler(r2, 'GET', `elements/${va2.id}/audio`)).code, 200);
  assert.equal((await appeler(r2, 'POST', `elements/${va2.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const finales = (await donnees(chef)).affectations;
  assert.ok(finales.some((x: any) => x.id === affVa2.id && x.etat === 'recused'));
  assert.ok(finales.some((x: any) => x.reviewerId === r2Id && x.elementId === va2.id && x.etat === 'completed'));
  // Le responsable garde son droit d'annuler une décision, ce qui rouvre l'affectation.
  assert.equal((await appeler(chef, 'DELETE', `elements/${va2.id}/decision`)).code, 200);
  const rouverte = (await donnees(chef)).affectations.find((x: any) => x.reviewerId === r2Id && x.elementId === va2.id);
  assert.equal(rouverte.etat, 'in_progress');
  assert.deepEqual(rouverte.historique.at(-1).motif, 'Décision annulée');
  await assert.rejects(base.query("update affectations_reviewers_etats set motif = 'x'"), /ajout seul/);
  await assert.rejects(base.query('delete from affectations_reviewers'), /ajout seul/);
});

test('affectation précise : le gestionnaire actif et une révision remplacée sont refusés', async () => {
  const mgr = await inscrire(await inviter('reviewer'), 'mgr');
  const contributeur = await inscrire(await inviter('contributeur'), 'c22b');
  const mgrId = await idDe('mgr');
  const chefId = await idDe('chef');
  const camp = await creerCampagne('Gestionnaire reviewer');
  await ouvrir(camp);
  assert.equal((await appeler(contributeur, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const voix = await envoyer(contributeur, 't1', randomUUID(), webm(), camp);
  assert.equal(voix.code, 201);

  // Un reviewer qui est aussi gestionnaire actif ne peut pas être affecté...
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, mgrId]);
  const refusAffectation = await affecter(camp, mgrId);
  assert.equal(refusAffectation.code, 403);
  assert.match(refusAffectation.corps.message, /gestionnaire/);

  // ... ni décider même avec une affectation déjà créée.
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, chefId]);
  assert.equal((await affecter(camp, mgrId)).code, 201);
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, mgrId]);
  const refusDecision = await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' });
  assert.equal(refusDecision.code, 403);
  assert.match(refusDecision.corps.message, /gestionnaire/);

  // Une affectation à la révision 1 ne permet pas de décider la révision 2.
  await base.query('update campagnes set cree_par = $2 where id = $1', [camp, chefId]);
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond' })).code, 200);
  const r2 = randomUUID();
  assert.equal((await corriger(contributeur, voix.id, r2)).code, 201);
  assert.ok(!(await donnees(mgr)).elements.some((e: any) => e.id === voix.id));
  assert.equal((await appeler(mgr, 'GET', `elements/${voix.id}/audio`)).code, 404);
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '', revision: r2 })).code, 403);
  const ancienne = (await donnees(chef)).affectations.find((x: any) => x.elementId === voix.id && x.reviewerId === mgrId);
  assert.equal(ancienne.etat, 'completed');
  assert.notEqual(ancienne.revisionId, r2);
  assert.equal((await affecter(camp, mgrId)).code, 201);
  const nouvelle = (await donnees(mgr)).elements.find((e: any) => e.id === voix.id);
  assert.equal(nouvelle.revisionId, r2);
  assert.equal(nouvelle.affectationEtat, 'assigned');
  assert.equal((await appeler(mgr, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '', revision: r2 })).code, 200);
});

test('double revue : deux avis indépendants, troisième avis en cas de désaccord, avis divergents conservés', async () => {
  const cree = await appeler(chef, 'POST', 'campagnes', {
    titre: 'Double revue', description: 'Deux lecteurs', langue: 'fon', prix: '150', phrases: 'Un\nDeux',
    textesRelus: false, accordTexte: ACCORD, reviewersRequis: 2, delaiRecoursJours: 14,
  });
  assert.equal(cree.code, 201, JSON.stringify(cree.corps));
  const camp = cree.corps.id;
  await ouvrir(camp);
  const contrib = await inscrire(await inviter('contributeur'), 'double-c');
  const [r1, r2, r3] = await Promise.all([
    inscrire(await inviter('reviewer'), 'double-r1'),
    inscrire(await inviter('reviewer'), 'double-r2'),
    inscrire(await inviter('reviewer'), 'double-r3'),
  ]);
  const [r1Id, r2Id, r3Id] = [await idDe('double-r1'), await idDe('double-r2'), await idDe('double-r3')];
  assert.equal((await appeler(contrib, 'POST', `campagnes/${camp}/accord`)).code, 201);
  const v1 = await envoyer(contrib, 't1', randomUUID(), webm(), camp);
  const v2 = await envoyer(contrib, 't2', randomUUID(), webm(), camp);
  for (const v of [v1, v2]) assert.equal(v.code, 201);
  const rev1 = (await donnees(chef)).elements.find((e: any) => e.id === v1.id).revisionId;
  const rev2 = (await donnees(chef)).elements.find((e: any) => e.id === v2.id).revisionId;

  // La politique de la campagne exige deux reviewers : deux tours distincts sont affectés.
  assert.equal((await affecter(camp, r1Id)).code, 201);
  assert.equal((await affecter(camp, r1Id)).code, 409, 'le même reviewer ne siège pas deux fois');
  assert.equal((await affecter(camp, r2Id)).code, 201);
  assert.equal((await affecter(camp, r3Id)).code, 409, 'aucune voix n\'attend un troisième avis');
  const affectations = (await donnees(chef)).affectations.filter((a: any) => a.campagneId === camp);
  assert.deepEqual(affectations.filter((a: any) => a.elementId === v1.id).map((a: any) => a.tour).sort(), ['initial', 'second_reviewer']);

  // Le premier avis ne tranche pas et reste invisible pour le second avant qu'il décide.
  const avis1 = await appeler(r1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 });
  assert.equal(avis1.code, 200, JSON.stringify(avis1.corps));
  assert.equal(avis1.corps.enAttente, true);
  const apresAvis1 = await donnees(chef);
  assert.equal(apresAvis1.elements.find((e: any) => e.id === v1.id).statut, 'envoye');
  assert.equal(apresAvis1.elements.find((e: any) => e.id === v1.id).decision, null);
  assert.ok(!apresAvis1.sommesDues.some((s: any) => s.elementId === v1.id), 'aucune somme avant la décision finale');
  const vuParR2 = await donnees(r2);
  assert.equal(vuParR2.elements.find((e: any) => e.id === v1.id).decision, null, 'r2 ne voit pas la décision de r1');
  assert.equal(vuParR2.decisions.filter((d: any) => d.revisionId === rev1).length, 0, 'les décisions des autres restent cachées avant décision');
  assert.equal((await appeler(r1, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 })).code, 409, 'un reviewer ne vote pas deux fois');
  assert.equal((await appeler(r1, 'GET', `campagnes/${camp}/resultats`)).code, 403);

  // Désaccord : le troisième avis est requis et les avis restent enregistrés.
  const avis2 = await appeler(r2, 'POST', `elements/${v1.id}/decision`, { resultat: 'rejete', motif: 'Bruit de fond', revision: rev1 });
  assert.equal(avis2.code, 200, JSON.stringify(avis2.corps));
  assert.equal(avis2.corps.enAttente, true);
  const apresDesaccord = await donnees(chef);
  assert.equal(apresDesaccord.elements.find((e: any) => e.id === v1.id).statut, 'envoye');
  assert.equal(apresDesaccord.elements.find((e: any) => e.id === v1.id).tieBreakerRequis, true);
  assert.ok(!apresDesaccord.sommesDues.some((s: any) => s.elementId === v1.id));
  assert.equal((await appeler(chef, 'POST', `campagnes/${camp}/reviewers`, { reviewerId: r1Id, tour: 'tie_breaker', revisionId: rev1 })).code, 409, 'un reviewer déjà impliqué ne tranche pas');
  const tie = await appeler(chef, 'POST', `campagnes/${camp}/reviewers`, { reviewerId: r3Id, tour: 'tie_breaker', revisionId: rev1 });
  assert.equal(tie.code, 201, JSON.stringify(tie.corps));
  assert.equal((await donnees(r3)).decisions.filter((d: any) => d.revisionId === rev1).length, 2, 'le troisième avis voit les deux avis divergents');
  const avis3 = await appeler(r3, 'POST', `elements/${v1.id}/decision`, { accepte: true, motif: '', revision: rev1 });
  assert.equal(avis3.code, 200, JSON.stringify(avis3.corps));
  assert.equal(avis3.corps.enAttente, false);
  const finale = await donnees(chef);
  assert.equal(finale.elements.find((e: any) => e.id === v1.id).statut, 'accepte');
  const somme1 = finale.sommesDues.find((s: any) => s.elementId === v1.id);
  assert.equal(somme1.montant, 150);
  assert.deepEqual((await base.query(`select tour, resultat, statut from decisions where revision_id = $1 order by id`, [rev1])).rows,
    [{ tour: 'initial', resultat: 'accepte', statut: 'effective' },
      { tour: 'second_reviewer', resultat: 'rejete', statut: 'effective' },
      { tour: 'tie_breaker', resultat: 'accepte', statut: 'effective' }]);
  assert.equal((await donnees(contrib)).decisions.filter((d: any) => d.revisionId === rev1).length, 3, 'tous les avis restent visibles');

  // Accord des deux premiers avis : la décision est acquise sans troisième avis.
  assert.equal((await appeler(r1, 'POST', `elements/${v2.id}/decision`, { accepte: true, motif: '', revision: rev2 })).corps.enAttente, true);
  assert.equal((await appeler(r2, 'POST', `elements/${v2.id}/decision`, { accepte: true, motif: '', revision: rev2 })).corps.enAttente, false);
  assert.equal((await donnees(chef)).elements.find((e: any) => e.id === v2.id).statut, 'accepte');
  assert.ok((await donnees(chef)).sommesDues.some((s: any) => s.elementId === v2.id && s.montant === 150));
});

test('affectation automatique : dès l\'envoi, équilibrée, avec les mêmes exclusions qu\'à la main', async () => {
  const auto = await creerApi({ ...outils, config: { ...outils.config, affectationAuto: true } }, { limite: 1000 });
  try {
    // Un espace neuf : les reviewers des autres tests n'y sont pas.
    const espace = await appelerSur(auto, chef, 'POST', 'espaces', { nom: 'Espace automatique' });
    assert.equal(espace.code, 201, JSON.stringify(espace.corps));
    const dans = (p: Personne, methode: string, url: string, corps?: any, entetes: Record<string, string> = {}) =>
      appelerSur(auto, p, methode, url, corps, { 'x-espace': espace.corps.id, ...entetes });
    const rejoindre = async (nom: string, role: string) => {
      const { code } = (await dans(chef, 'POST', 'invitations', { role, places: 1 })).corps;
      const r = await appelerSur(auto, null, 'POST', 'inscription', { code, nom, courriel: `${nom}@exemple.test`, motDePasse: 'motdepasse-test' });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      return cookie(r);
    };
    const creer = async (titre: string, reviewersRequis: number) => {
      const r = await dans(chef, 'POST', 'campagnes', { titre, description: 'Essai', langue: 'fon', prix: '150', phrases: 'Un\nDeux\nTrois', textesRelus: false, accordTexte: ACCORD, reviewersRequis });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      for (const etat of ['configured', 'open']) assert.equal((await dans(chef, 'POST', `campagnes/${r.corps.id}/etat`, { etat })).code, 200);
      return r.corps.id;
    };
    const lire = async (camp: string, tache: string, p: Personne) => {
      const id = randomUUID();
      const r = await dans(p, 'PUT', `elements/${id}?campagne=${camp}&tache=${tache}&dureeMs=1500&cretes=0.1,0.5`, webm(), { 'content-type': 'audio/webm' });
      assert.equal(r.code, 201, JSON.stringify(r.corps));
      return id;
    };
    const file = async (p: Personne) => (await dans(p, 'GET', 'donnees')).corps.elements
      .filter((e: any) => e.statut === 'envoye' && e.affectationEtat !== 'completed').map((e: any) => e.id);
    const affectations = async () => (await dans(chef, 'GET', 'donnees')).corps.affectations;

    // Sans reviewer, la voix attend, puis va au premier qui arrive.
    const camp = await creer('Auto simple', 1);
    const voix1 = await rejoindre('auto-voix', 'contributeur');
    assert.equal((await dans(voix1, 'POST', `campagnes/${camp}/accord`)).code, 201);
    const un = await lire(camp, 't1', voix1);
    const r1 = await rejoindre('auto-r1', 'reviewer');
    assert.deepEqual(await file(r1), [un]);
    const r2 = await rejoindre('auto-r2', 'reviewer');
    const deux = await lire(camp, 't2', voix1);
    assert.deepEqual([await file(r1), await file(r2)], [[un], [deux]], 'la nouvelle voix va à la personne la moins chargée');
    assert.deepEqual((await affectations()).map((a: any) => [a.affecteePar, a.historique[0].auteurId]), [[null, null], [null, null]], 'une affectation automatique n\'a pas d\'auteur');
    assert.equal(await affecterAutomatiquement(base, espace.corps.id), 0, 'rejouer ne change rien');

    // Une récusation donne la voix à l'autre reviewer ; une personne récusée n'est jamais rappelée.
    const recuser = async (p: Personne) => {
      const active = (await affectations()).find((a: any) => a.elementId === deux && a.etat !== 'recused');
      assert.equal((await dans(p, 'POST', `affectations/${active.id}/recuser`, { motif: 'Je connais cette personne.' })).code, 200);
    };
    await recuser(r2);
    assert.deepEqual((await file(r1)).sort(), [un, deux].sort());
    await recuser(r1);
    assert.deepEqual([await file(r1), await file(r2)], [[un], []], 'sans autre reviewer, la voix attend');

    // La nouvelle prise d'une voix à corriger est affectée à son tour.
    assert.equal((await dans(r1, 'POST', `elements/${un}/decision`, { resultat: 'a_corriger', motif: 'Bruit autour' })).code, 200);
    assert.equal((await dans(voix1, 'PUT', `elements/${un}/revisions/${randomUUID()}?dureeMs=1600&cretes=0.2`, webm(2), { 'content-type': 'audio/webm' })).code, 201);
    assert.equal([...await file(r1), ...await file(r2)].filter((id) => id === un).length, 1);

    // Double revue : deux personnes différentes. Un reviewer retiré de l'équipe libère ses voix.
    const double = await creer('Auto double', 2);
    assert.equal((await dans(voix1, 'POST', `campagnes/${double}/accord`)).code, 201);
    const trois = await lire(double, 't1', voix1);
    assert.ok((await file(r1)).includes(trois) && (await file(r2)).includes(trois));
    const r2Id = (await dans(chef, 'GET', 'donnees')).corps.membres.find((m: any) => m.nom === 'auto-r2').id;
    assert.equal((await dans(chef, 'DELETE', `membres/${r2Id}`)).code, 200);
    const r3 = await rejoindre('auto-r3', 'reviewer');
    const recues = await file(r3);
    assert.ok(recues.includes(trois) && recues.includes(deux));

    // Des envois simultanés ne créent ni doublon ni blocage.
    const autres = [await rejoindre('auto-v2', 'contributeur'), await rejoindre('auto-v3', 'contributeur')];
    for (const p of autres) assert.equal((await dans(p, 'POST', `campagnes/${camp}/accord`)).code, 201);
    await Promise.all(autres.flatMap((p) => ['t1', 't2', 't3'].map((t) => lire(camp, t, p))));
    await affecterAutomatiquement(base, espace.corps.id);
    const { rows } = await base.query(`select e.id, count(a.id)::int as nombre from elements e left join affectations_reviewers a
      on a.revision_id = e.revision_courante_id and a.etat <> 'recused' where e.campagne_id = $1 group by e.id`, [camp]);
    assert.deepEqual(rows.map((r: any) => r.nombre), Array(8).fill(1));
  } finally { await auto.close(); }
});
