// Un réseau qui coupe renvoie la même demande plusieurs fois, parfois en même temps : une seule voix est gardée.
// Les aides partagées (aide.ts) demandent un PostgreSQL de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { transaction } from '../src/base.ts';
import { base, corriger, creerCampagne, dossier, envoyer, kofi, scene } from './aide.ts';

const fichiersAttendus = async () => (await base.query(
  'select fichier from revisions where fichier_efface_le is null order by fichier')).rows.map((l) => l.fichier);
const fichiersSurDisque = async () => (await readdir(dossier)).sort();

test('dix envois simultanés de la même voix : dix réponses positives, un seul exemplaire gardé', async () => {
  const { camp, contributeur } = await scene();
  const avant = await fichiersSurDisque();
  const id = randomUUID();
  const reponses = await Promise.all(Array.from({ length: 10 }, () => envoyer(contributeur, 't1', id, undefined, camp)));
  const codes = reponses.map((r) => r.code);
  assert.deepEqual(codes.filter((c) => c !== 200 && c !== 201), [], `aucune erreur attendue : ${codes}`);
  assert.equal(codes.filter((c) => c === 201).length, 1, 'un seul envoi crée la voix');
  assert.equal(codes.filter((c) => c === 200).length, 9, 'les neuf autres répondent comme un renvoi');
  const { rows: [{ elements, revisions, contributions }] } = await base.query(`select
      (select count(*)::int from elements where id = $1) as elements,
      (select count(*)::int from revisions where element_id = $1) as revisions,
      (select count(*)::int from contributions c join elements e on e.contribution_id = c.id where e.id = $1) as contributions`, [id]);
  assert.deepEqual({ elements, revisions, contributions }, { elements: 1, revisions: 1, contributions: 1 });
  assert.deepEqual(await fichiersSurDisque(), await fichiersAttendus(), 'un seul fichier, celui de la voix gardée');
  assert.equal((await fichiersSurDisque()).length, avant.length + 1, 'un seul fichier ajouté sur le disque');
});

test('le même identifiant envoyé par une autre personne répond 409, sans rien révéler de la voix', async () => {
  const { camp, envoyerVoix } = await scene();
  const id = await envoyerVoix('t1');
  const r = await envoyer(kofi, 't1', id, undefined, camp);
  assert.equal(r.code, 409);
  assert.equal(r.corps.message, 'Cet enregistrement existe déjà.');
  assert.deepEqual(await fichiersSurDisque(), await fichiersAttendus(), 'le fichier de la demande refusée est effacé');
});

test('une vraie seconde voix pour la même phrase répond 409 avec son message', async () => {
  const { camp, contributeur, envoyerVoix } = await scene();
  await envoyerVoix('t1');
  const avant = await fichiersSurDisque();
  const r = await envoyer(contributeur, 't1', randomUUID(), undefined, camp);
  assert.equal(r.code, 409);
  assert.equal(r.corps.message, 'Cette phrase a déjà un enregistrement en cours.');
  assert.deepEqual(await fichiersSurDisque(), avant, 'le fichier de la demande refusée est effacé');
});

test('dix corrections simultanées de la même voix : dix réponses positives, une seule révision', async () => {
  const { contributeur, envoyerVoix, juger } = await scene();
  const id = await envoyerVoix('t1');
  await juger(id, 'a_corriger');
  const avant = await fichiersSurDisque();

  const revisionId = randomUUID();
  const reponses = await Promise.all(Array.from({ length: 10 }, () => corriger(contributeur, id, revisionId)));
  const codes = reponses.map((r) => r.code);
  assert.deepEqual(codes.filter((c) => c !== 200 && c !== 201), [], `aucune erreur attendue : ${codes}`);
  assert.equal(codes.filter((c) => c === 201).length, 1, 'une seule correction crée la révision');
  assert.equal(codes.filter((c) => c === 200).length, 9, 'les neuf autres répondent comme un renvoi');

  const { rows: revisions } = await base.query('select id, numero, est_courante from revisions where element_id = $1 order by numero', [id]);
  assert.deepEqual(revisions.map((r) => [r.numero, r.est_courante]), [[1, false], [2, true]]);
  assert.equal(revisions[1].id, revisionId);
  const { rows: [e] } = await base.query('select revision_courante_id, statut from elements where id = $1', [id]);
  assert.deepEqual(e, { revision_courante_id: revisionId, statut: 'envoye' });
  const { rows: [{ contributions }] } = await base.query(
    'select count(*)::int as contributions from contributions c join elements e on e.contribution_id = c.id where e.id = $1', [id]);
  assert.equal(contributions, 1, 'une correction ne crée pas de nouvelle contribution');
  assert.deepEqual(await fichiersSurDisque(), await fichiersAttendus(), 'un seul fichier par révision, les doublons sont effacés');
  assert.equal((await fichiersSurDisque()).length, avant.length + 1, 'un seul fichier ajouté pour la correction');

  // Le même identifiant de révision envoyé par une autre personne répond 409.
  const autre = await corriger(kofi, id, revisionId);
  assert.equal(autre.code, 409);
  assert.equal(autre.corps.message, 'Cette révision existe déjà.');
});

test('transaction : deux transactions bloquées l\'une sur l\'autre se terminent toutes les deux', async () => {
  const ligneA = await creerCampagne('Verrou A');
  const ligneB = await creerCampagne('Verrou B');
  let prets = 0;
  let debloquer!: () => void;
  const attente = new Promise<void>((ok) => { debloquer = ok; });
  const rendezVous = async () => { prets += 1; if (prets === 2) debloquer(); await attente; };
  const croiser = (premier: string, second: string) => {
    let essai = 0;
    return transaction(base, async (c) => {
      essai += 1;
      await c.query('select 1 from campagnes where id = $1 for update', [premier]);
      if (essai === 1) await rendezVous(); // les deux transactions tiennent chacune une ligne et attendent l'autre
      await c.query('select 1 from campagnes where id = $1 for update', [second]);
      return premier;
    });
  };
  const delai = new Promise<never>((_, ko) => { setTimeout(() => ko(new Error('transaction bloquée sans fin')), 30_000); });
  const resultats = await Promise.race([
    Promise.all([croiser(ligneA, ligneB), croiser(ligneB, ligneA)]),
    delai,
  ]);
  assert.deepEqual(resultats, [ligneA, ligneB]);
});

test('transaction : une autre erreur n\'est pas rejouée, et un interblocage a trois essais au plus', async () => {
  let essais = 0;
  await assert.rejects(transaction(base, async (c) => {
    essais += 1;
    await c.query('select 1 / 0');
  }), (e: any) => e.code === '22012', 'la division par zéro remonte telle quelle');
  assert.equal(essais, 1, 'une erreur qui n\'est pas un interblocage n\'est pas rejouée');

  let rejeux = 0;
  const resultat = await transaction(base, async (c) => {
    rejeux += 1;
    if (rejeux < 3) throw Object.assign(new Error('interblocage simulé'), { code: '40P01' });
    return (await c.query('select 42 as valeur')).rows[0].valeur;
  });
  assert.equal(resultat, 42, 'le troisième essai passe');
  assert.equal(rejeux, 3);

  let abandons = 0;
  await assert.rejects(transaction(base, async () => {
    abandons += 1;
    throw Object.assign(new Error('interblocage sans fin'), { code: '40P01' });
  }), /interblocage sans fin/);
  assert.equal(abandons, 3, 'trois essais au plus');
});
