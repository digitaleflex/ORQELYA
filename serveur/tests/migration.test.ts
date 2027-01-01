// Demande un PostgreSQL vide de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';
import { migrationsDepuis, migrerAvant } from './migrations.ts';

const ADRESSE = process.env.BASE_TEST || 'postgres://postgres:test@127.0.0.1:55432/postgres';

test('la migration 018 est idempotente', async () => surBaseNeuve(async (base) => {
  await migrerAvant(base, '018');
  assert.deepEqual(await migrer(base), migrationsDepuis('018'));
  assert.deepEqual(await migrer(base), []);
}));
const NOM = `migration_${process.pid}`;

/** Une base neuve pour ce test, supprimée à la fin même après un échec. */
async function surBaseNeuve(action: (base: Base) => Promise<void>) {
  const admin = new pg.Client(ADRESSE);
  await admin.connect();
  let base: Base | null = null;
  try {
    await admin.query(`create database ${NOM}`);
    const url = new URL(ADRESSE);
    url.pathname = `/${NOM}`;
    base = ouvrirBase(url.href);
    await action(base);
  } finally {
    await base?.end();
    await admin.query(`drop database if exists ${NOM} with (force)`);
    await admin.end();
  }
}

test('la migration 006 des révisions conserve les voix, décisions et retraits existants', () => surBaseNeuve(async (base) => {
  // L'état d'avant l'issue #19 : toutes les migrations antérieures à 006, puis des données réelles.
  await migrerAvant(base, '006');
  await base.query(`insert into auth_user (id, name, email, "emailVerified") values
    ('u1', 'Ada', 'ada@exemple.test', true), ('u2', 'Juge', 'juge@exemple.test', true)`);
  await base.query("insert into membres (id, nom) values ('u1', 'Ada'), ('u2', 'Juge')");
  const { rows: [{ id: espace }] } = await base.query('select id from espaces order by cree_le limit 1');
  await base.query(`insert into appartenances (membre_id, espace_id, role) values
    ('u1', $1, 'contributeur'), ('u2', $1, 'reviewer')`, [espace]);
  const campagne = '11111111-1111-4111-8111-111111111111';
  const accord = '22222222-2222-4222-8222-222222222222';
  const texteAccord = 'Un texte d\'accord assez long pour respecter la contrainte de la base.';
  await base.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par)
    values ($1, $2, 'Ancienne', 'fon', 100, 'XOF', false, '[{"id":"t1","texte":"Un","traduction":""}]'::jsonb, $3, 'u1')`,
  [campagne, espace, texteAccord]);
  await base.query(`insert into accords (id, campagne_id, contributeur_id, version, texte) values ($1, $2, 'u1', '1', $3)`,
    [accord, campagne, texteAccord]);

  const sha = 'a'.repeat(64);
  const ajouterElement = (i: number, statut: string, motif: string | null, decide: string | null, retire: string | null) =>
    base.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, statut, motif, decide_le,
        mime, duree_ms, octets, sha256, cretes, fichier, cree_le, retire_le, fichier_efface_le, copie_le)
      values ($1, $2, 't1', 'u1', $3, 100, 'XOF', $4, $5, ${decide}, 'audio/webm', 1500, 300, $6, '[0.5]'::jsonb, $7,
        now() - interval '3 days', ${retire}, ${retire ? 'now() - interval \'2 hours\'' : 'null'}, now() - interval '4 hours')`,
    [`00000000-0000-4000-8000-00000000000${i}`, campagne, accord, statut, motif, sha, `f${i}.webm`]);
  const e1 = '00000000-0000-4000-8000-000000000001';
  const e2 = '00000000-0000-4000-8000-000000000002';
  const e3 = '00000000-0000-4000-8000-000000000003';
  await ajouterElement(1, 'accepte', null, "now() - interval '2 days'", null);
  await ajouterElement(2, 'rejete', 'Bruit de fond', "now() - interval '1 day'", null);
  await ajouterElement(3, 'envoye', null, null, "now() - interval '3 hours'");
  await base.query(`insert into decisions (element_id, auteur_id, resultat, motif) values
    ($1, 'u2', 'accepte', null), ($2, 'u2', 'rejete', 'Bruit de fond')`, [e1, e2]);

  assert.deepEqual(await migrer(base), migrationsDepuis('006'));
  assert.deepEqual(await migrer(base), [], 'une migration ne se joue qu\'une fois');

  assert.deepEqual((await base.query('select count(*)::int as n from contributions')).rows[0], { n: 3 });
  assert.deepEqual((await base.query('select count(*)::int as n from revisions')).rows[0], { n: 3 });
  const versions = (await base.query('select id, campagne_id, numero, prix, accord_texte, auteur_id, statut from campagne_versions')).rows;
  assert.deepEqual(versions.map((v) => ({ campagneId: v.campagne_id, numero: v.numero, prix: v.prix, texte: v.accord_texte, auteur: v.auteur_id, statut: v.statut })),
    [{ campagneId: campagne, numero: 1, prix: 100, texte: texteAccord, auteur: 'u1', statut: 'draft' }],
    'chaque campagne existante reçoit sa version initiale');
  assert.deepEqual((await base.query('select initiateur_type, initiateur_membre_id, initiateur_espace_id from campagnes')).rows,
    [{ initiateur_type: 'plateforme', initiateur_membre_id: null, initiateur_espace_id: null }],
    'une campagne existante est initiée par la plateforme par défaut');
  assert.deepEqual((await base.query('select count(*)::int as n from gestionnaires_campagne')).rows[0], { n: 0 },
    'les mandats et accès sont explicites : la migration n\'en invente pas');
  const versionId = versions[0].id;
  for (const table of ['contributions', 'elements', 'revisions', 'accords']) {
    const resultat: { rows: Array<{ n: number }> } = await base.query(`select count(*)::int as n from ${table} where version_id is distinct from $1`, [versionId]);
    assert.equal(resultat.rows[0].n, 0, `${table} rattachée à la version initiale`);
  }
  assert.deepEqual((await base.query(`select s.element_id, s.revision_id, s.montant, s.devise, s.version_id, s.statut
    from sommes_dues s order by s.element_id`)).rows, [
    { element_id: e1, revision_id: (await base.query(`select id from revisions where element_id = $1 and statut = 'accepte'`, [e1])).rows[0].id,
      montant: 100, devise: 'XOF', version_id: versionId, statut: 'du' },
  ], 'chaque élément déjà accepté reçoit sa somme due, avec son barème');
  assert.deepEqual((await base.query('select reviewers_requis, delai_recours_jours from campagne_versions')).rows,
    [{ reviewers_requis: 1, delai_recours_jours: 14 }], 'la politique de revue par défaut est une revue simple à 14 jours');
  assert.deepEqual((await base.query('select precedent, statut from sommes_dues_etats order by id')).rows,
    [{ precedent: null, statut: 'du' }], 'l\'état initial des sommes dues existantes est conservé');
  assert.deepEqual((await base.query('select count(*)::int as n from recours')).rows[0], { n: 0 },
    'aucun recours n\'est inventé par la migration');
  assert.deepEqual((await base.query('select count(*)::int as n from affectations_reviewers')).rows[0], { n: 0 },
    'les affectations sont explicites : la migration n\'en invente pas');
  assert.deepEqual((await base.query(`select count(*)::int as n from elements
    where contribution_id is null or revision_courante_id is null`)).rows[0], { n: 0 });
  assert.deepEqual((await base.query(`select count(distinct contribution_id)::int as n from elements`)).rows[0], { n: 3 },
    'un ancien enregistrement devient un élément de sa propre contribution');

  const etat = (id: string) => base.query(`select e.retire_le is not null as retire, r.numero, r.statut, r.motif,
      r.decide_le is not null as decide, r.fichier_efface_le is not null as efface, r.copie_le is not null as copie,
      r.fichier, r.sha256, c.campagne_id as "campagneId", c.tache_id as "tacheId", c.contributeur_id as "contributeurId",
      c.accord_id as "accordId", c.soumise_le = e.cree_le as "memeDate"
    from elements e join revisions r on r.id = e.revision_courante_id join contributions c on c.id = e.contribution_id
    where e.id = $1`, [id]).then((r) => r.rows[0]);
  assert.deepEqual(await etat(e1), {
    retire: false, numero: 1, statut: 'accepte', motif: null, decide: true, efface: false, copie: true,
    fichier: 'f1.webm', sha256: sha, campagneId: campagne, tacheId: 't1', contributeurId: 'u1', accordId: accord, memeDate: true,
  });
  assert.deepEqual(await etat(e2), {
    retire: false, numero: 1, statut: 'rejete', motif: 'Bruit de fond', decide: true, efface: false, copie: true,
    fichier: 'f2.webm', sha256: sha, campagneId: campagne, tacheId: 't1', contributeurId: 'u1', accordId: accord, memeDate: true,
  });
  assert.deepEqual(await etat(e3), {
    retire: true, numero: 1, statut: 'envoye', motif: null, decide: false, efface: true, copie: true,
    fichier: 'f3.webm', sha256: sha, campagneId: campagne, tacheId: 't1', contributeurId: 'u1', accordId: accord, memeDate: true,
  });

  assert.deepEqual((await base.query(`select d.element_id, d.resultat, d.revision_id = r.id as lie
    from decisions d join revisions r on r.element_id = d.element_id order by d.id`)).rows, [
    { element_id: e1, resultat: 'accepte', lie: true },
    { element_id: e2, resultat: 'rejete', lie: true },
  ]);
  assert.deepEqual((await base.query('select id, statut, fichier from elements order by id')).rows, [
    { id: e1, statut: 'accepte', fichier: 'f1.webm' },
    { id: e2, statut: 'rejete', fichier: 'f2.webm' },
    { id: e3, statut: 'envoye', fichier: 'f3.webm' },
  ], 'les anciennes colonnes restent le miroir de la révision courante');

  await assert.rejects(base.query("update decisions set motif = 'x'"), /ajout seul/, 'le déclencheur est réactivé');
  await assert.rejects(base.query(`insert into decisions (element_id, auteur_id, resultat) values ($1, 'u2', 'accepte')`, [e1]),
    /revision_id/, 'toute nouvelle décision désigne sa révision');
  await assert.rejects(base.query(`insert into revisions (id, element_id, numero, soumise_par, mime, duree_ms, octets, sha256,
      cretes, fichier, statut, decide_le, est_courante, version_id)
    values (gen_random_uuid(), $1, 2, 'u1', 'audio/webm', 1500, 300, $2, '[0.5]'::jsonb, 'bis.webm', 'accepte', now(), false, $3)`, [e1, sha, versionId]),
  /revisions_un_accepte/, 'un élément ne peut pas avoir deux révisions acceptées');
}));

test('la migration 017 garde une seule somme active par personne et par phrase sans changer les sommes existantes', () => surBaseNeuve(async (base) => {
  await migrerAvant(base, '017');
  for (const id of ['ada', 'juge']) {
    await base.query(`insert into auth_user (id, name, email, "emailVerified") values ($1, $1, $1 || '@exemple.test', true)`, [id]);
    await base.query('insert into membres (id, nom) values ($1, $1)', [id]);
  }
  const { rows: [{ id: espace }] } = await base.query('select id from espaces limit 1');
  await base.query(`insert into appartenances (membre_id, espace_id, role) values ('ada', $1, 'contributeur'), ('juge', $1, 'reviewer')`, [espace]);
  const accordTexte = 'Un texte d\'accord assez long pour respecter la contrainte de la base.';
  const taches = JSON.stringify(Array.from({ length: 3 }, (_, i) => ({ id: `t${i + 1}`, texte: `Phrase ${i + 1}`, traduction: '' })));
  const campagne = randomUUID();
  const version = randomUUID();
  const accord = randomUUID();
  await base.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par)
    values ($1, $2, 'Essai', 'fon', 100, 'XOF', false, $3, $4, 'juge')`, [campagne, espace, taches, accordTexte]);
  await base.query(`insert into campagne_versions (id, campagne_id, numero, titre, langue, prix, devise, textes_relus, taches, accord_texte,
      auteur_id, motif, date_effet) values ($1, $2, 1, 'Essai', 'fon', 100, 'XOF', false, $3, $4, 'juge', 'Version initiale', now() + interval '1 day')`,
  [version, campagne, taches, accordTexte]);
  await base.query(`insert into accords (id, campagne_id, contributeur_id, version, texte, version_id) values ($1, $2, 'ada', '1', $3, $4)`,
    [accord, campagne, accordTexte, version]);

  const element = async (tache: string, retiree = false) => {
    const [contribution, id, revision] = [randomUUID(), randomUUID(), randomUUID()];
    const fichier = `${revision}.webm`;
    const c = await base.connect(); // l'élément et sa révision se désignent l'un l'autre : même transaction
    try {
      await c.query('begin');
      await c.query(`insert into contributions (id, campagne_id, tache_id, contributeur_id, accord_id, version_id)
        values ($1, $2, $3, 'ada', $4, $5)`, [contribution, campagne, tache, accord, version]);
      await c.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, contribution_id,
          revision_courante_id, version_id, statut, decide_le, retire_le, mime, duree_ms, octets, fichier, sha256)
        values ($1, $2, $3, 'ada', $4, 100, 'XOF', $5, $6, $7, 'accepte', now(), $10, 'audio/webm', 1500, 300, $8, $9)`,
      [id, campagne, tache, accord, contribution, revision, version, fichier, 'a'.repeat(64), retiree ? new Date() : null]);
      await c.query(`insert into revisions (id, element_id, numero, soumise_par, version_id, statut, decide_le, mime, duree_ms, octets, fichier, sha256)
        values ($1, $2, 1, 'ada', $3, 'accepte', now(), 'audio/webm', 1500, 300, $4, $5)`,
      [revision, id, version, fichier, 'a'.repeat(64)]);
      await c.query('commit');
      return { element: id, revision };
    } finally { c.release(); }
  };
  const somme = async (v: { element: string; revision: string }, statut: string, montant: number, jours: number) => {
    const id = randomUUID();
    await base.query(`insert into sommes_dues (id, element_id, revision_id, beneficiaire_id, montant, devise, version_id, statut, cree_le)
      values ($1, $2, $3, 'ada', $4, 'XOF', $5, $6, now() - make_interval(days => $7))`,
    [id, v.element, v.revision, montant, version, statut, jours]);
    return id;
  };
  const e1 = await element('t1', true); // ancienne prise retirée, dont la somme active est restée
  const e2 = await element('t1'); // nouvelle prise acceptée de la même phrase
  const e3 = await element('t2');
  const active = await somme(e1, 'du', 100, 3);
  const doublon = await somme(e2, 'du', 250, 2);
  const autrePhrase = await somme(e3, 'regle', 150, 1);
  const annulee = await somme(e1, 'annule', 300, 0);

  const colonnes = 'id, element_id, revision_id, beneficiaire_id, montant, devise, version_id, statut, cree_le';
  const avant = (await base.query(`select ${colonnes} from sommes_dues order by id`)).rows;
  assert.deepEqual(await migrer(base), migrationsDepuis('017'));
  assert.deepEqual((await base.query(`select ${colonnes} from sommes_dues order by id`)).rows, avant,
    'la migration passe sur une base déjà remplie sans changer aucune somme existante');

  const phrases = Object.fromEntries((await base.query('select id, phrase from sommes_dues')).rows.map((r) => [r.id, r.phrase]));
  assert.deepEqual(phrases, {
    [active]: `${campagne}:t1`, [annulee]: `${campagne}:t1`, [autrePhrase]: `${campagne}:t2`, [doublon]: null,
  }, 'un doublon déjà enregistré garde une phrase vide, une autre phrase reste payable');
  await assert.rejects(base.query('update sommes_dues set phrase = $1 where id = $2', [`${campagne}:t1`, doublon]),
    /sommes_dues_une_par_phrase/, 'une seconde somme active pour la même personne et la même phrase est refusée');
}));

test('la migration 018 referme ce qui restait ouvert, avec son historique', () => surBaseNeuve(async (base) => {
  await migrerAvant(base, '018');
  const noms = ['ada', 'juge', 'parti', 'appel'];
  for (const id of noms) {
    await base.query(`insert into auth_user (id, name, email, "emailVerified") values ($1, $1, $1 || '@exemple.test', true)`, [id]);
    await base.query('insert into membres (id, nom) values ($1, $1)', [id]);
  }
  const { rows: [{ id: espace }] } = await base.query('select id from espaces limit 1');
  await base.query(`insert into appartenances (membre_id, espace_id, role) values
    ('ada', $1, 'contributeur'), ('juge', $1, 'reviewer'), ('appel', $1, 'reviewer')`, [espace]); // « parti » a quitté l'espace
  const accordTexte = 'Un texte d\'accord assez long pour respecter la contrainte de la base.';
  const phrases = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ id: `t${i + 1}`, texte: `Phrase ${i + 1}`, traduction: '' })));
  const campagne = randomUUID();
  const version = randomUUID();
  const accord = randomUUID();
  await base.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par)
    values ($1, $2, 'Essai', 'fon', 100, 'XOF', false, $3, $4, 'juge')`, [campagne, espace, phrases, accordTexte]);
  await base.query(`insert into campagne_versions (id, campagne_id, numero, titre, langue, prix, devise, textes_relus, taches, accord_texte,
      auteur_id, motif, date_effet) values ($1, $2, 1, 'Essai', 'fon', 100, 'XOF', false, $3, $4, 'juge', 'Version initiale', now() + interval '1 day')`,
  [version, campagne, phrases, accordTexte]);
  await base.query(`insert into accords (id, campagne_id, contributeur_id, version, texte, version_id) values ($1, $2, 'ada', '1', $3, $4)`,
    [accord, campagne, accordTexte, version]);

  let tache = 0;
  const voix = async (statut: 'envoye' | 'accepte' | 'rejete', retiree = false) => {
    tache += 1;
    const [element, revision, contribution] = [randomUUID(), randomUUID(), randomUUID()];
    const decideLe = statut === 'envoye' ? null : new Date();
    const fichier = [`${revision}.webm`, 'a'.repeat(64)];
    const c = await base.connect(); // l'élément et sa révision se désignent l'un l'autre : même transaction
    try {
      await c.query('begin');
      await c.query(`insert into contributions (id, campagne_id, tache_id, contributeur_id, accord_id, version_id)
        values ($1, $2, $3, 'ada', $4, $5)`, [contribution, campagne, `t${tache}`, accord, version]);
      await c.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, contribution_id,
          revision_courante_id, version_id, statut, decide_le, retire_le, mime, duree_ms, octets, fichier, sha256)
        values ($1, $2, $3, 'ada', $4, 100, 'XOF', $5, $6, $7, $8, $9, $10, 'audio/webm', 1500, 300, $11, $12)`,
      [element, campagne, `t${tache}`, accord, contribution, revision, version, statut, decideLe, retiree ? new Date() : null, ...fichier]);
      await c.query(`insert into revisions (id, element_id, numero, soumise_par, version_id, statut, decide_le, mime, duree_ms, octets, fichier, sha256)
        values ($1, $2, 1, 'ada', $3, $4, $5, 'audio/webm', 1500, 300, $6, $7)`, [revision, element, version, statut, decideLe, ...fichier]);
      await c.query('commit');
    } finally { c.release(); }
    return { element, revision };
  };
  type Voix = Awaited<ReturnType<typeof voix>>;
  const decision = async (v: Voix, auteur: string, resultat: string) => (await base.query(
    'insert into decisions (element_id, revision_id, auteur_id, resultat) values ($1, $2, $3, $4) returning id', [v.element, v.revision, auteur, resultat])).rows[0].id;
  const affectation = async (v: Voix, reviewer: string, etat: string, tour = 'initial') => {
    const id = randomUUID();
    await base.query(`insert into affectations_reviewers (id, campagne_id, revision_id, reviewer_id, etat, tour, version_id) values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, campagne, v.revision, reviewer, etat, tour, version]);
    return id;
  };
  const recours = async (v: Voix, decisionId: string, affectationId: string | null) => (await base.query(
    `insert into recours (decision_id, element_id, revision_id, appelant_id, motif, delai_le, statut, affectation_id)
     values ($1, $2, $3, 'ada', 'À revoir', now() + interval '14 days', $4, $5) returning id`,
    [decisionId, v.element, v.revision, affectationId ? 'en_examen' : 'soumis', affectationId])).rows[0].id;
  const somme = async (v: Voix) => (await base.query(`insert into sommes_dues (element_id, revision_id, beneficiaire_id, montant, devise, version_id, statut)
    values ($1, $2, 'ada', 100, 'XOF', $3, 'suspendu') returning id`, [v.element, v.revision, version])).rows[0].id;

  const annulee = await voix('envoye');
  const premier = await decision(annulee, 'juge', 'accepte');
  const second = await decision(annulee, 'appel', 'rejete');
  const annulation = await decision(annulee, 'appel', 'annule');
  const normale = await affectation(annulee, 'juge', 'in_progress');

  const retiree = await voix('envoye', true);
  const surRetiree = await affectation(retiree, 'juge', 'in_progress');

  const sansJuge = await voix('rejete');
  const affectationParti = await affectation(sansJuge, 'parti', 'assigned', 'appel');
  const recoursSansJuge = await recours(sansJuge, await decision(sansJuge, 'juge', 'rejete'), affectationParti);

  const contestee = await voix('accepte', true);
  const affectationContestee = await affectation(contestee, 'appel', 'in_progress', 'appel');
  const recoursExamine = await recours(contestee, await decision(contestee, 'juge', 'accepte'), affectationContestee);
  const sommeSuspendue = await somme(contestee);

  const enCours = await voix('rejete');
  const affectationEnCours = await affectation(enCours, 'appel', 'in_progress', 'appel');
  const recoursEnCours = await recours(enCours, await decision(enCours, 'juge', 'rejete'), affectationEnCours);

  assert.deepEqual(await migrer(base), migrationsDepuis('018'));

  const lignes = async (sql: string, valeurs: unknown[]) => (await base.query(sql, valeurs)).rows;
  assert.deepEqual(await lignes('select id, statut, remplacee_par_id as par from decisions where element_id = $1 order by id', [annulee.element]), [
    { id: premier, statut: 'effective', par: null },
    { id: second, statut: 'remplacee', par: annulation },
    { id: annulation, statut: 'effective', par: null },
  ], 'seul l\'avis annulé ne compte plus');

  const etatAffectation = async (id: string) => (await lignes('select etat from affectations_reviewers where id = $1', [id]))[0].etat;
  const suiviAffectation = (id: string) => lignes('select precedent, etat, motif from affectations_reviewers_etats where affectation_id = $1 order by id', [id]);
  for (const [id, precedent] of [[surRetiree, 'in_progress'], [affectationParti, 'assigned'], [affectationContestee, 'in_progress']]) {
    assert.equal(await etatAffectation(id), 'recused');
    assert.deepEqual(await suiviAffectation(id), [{ precedent, etat: 'recused', motif: 'Affectation sans objet' }]);
  }
  for (const id of [normale, affectationEnCours]) {
    assert.equal(await etatAffectation(id), 'in_progress', 'une affectation encore utile ne change pas');
    assert.deepEqual(await suiviAffectation(id), []);
  }

  const etatRecours = async (id: string) => (await lignes('select statut, affectation_id as affectation from recours where id = $1', [id]))[0];
  const suiviRecours = (id: string) => lignes('select precedent, statut, motif from recours_etats where recours_id = $1 order by id', [id]);
  const rendu = { precedent: 'en_examen', statut: 'soumis', motif: 'Reviewer libéré' };
  assert.deepEqual(await etatRecours(recoursSansJuge), { statut: 'soumis', affectation: null }, 'le recours attend un autre reviewer');
  assert.deepEqual(await suiviRecours(recoursSansJuge), [rendu]);
  assert.deepEqual(await etatRecours(recoursExamine), { statut: 'irrecevable', affectation: null }, 'le retrait ferme le recours');
  assert.deepEqual(await suiviRecours(recoursExamine), [rendu, { precedent: 'soumis', statut: 'irrecevable', motif: 'Voix retirée' }]);
  assert.deepEqual(await etatRecours(recoursEnCours), { statut: 'en_examen', affectation: affectationEnCours });
  assert.deepEqual(await suiviRecours(recoursEnCours), []);

  assert.deepEqual(await lignes('select statut from sommes_dues where id = $1', [sommeSuspendue]), [{ statut: 'du' }]);
  assert.deepEqual(await lignes('select precedent, statut, motif, recours_id as recours from sommes_dues_etats where somme_due_id = $1 order by id', [sommeSuspendue]),
    [{ precedent: 'suspendu', statut: 'du', motif: 'Voix retirée', recours: recoursExamine }]);
}));
