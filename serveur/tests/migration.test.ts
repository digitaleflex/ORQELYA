// Demande un PostgreSQL vide de test : BASE_TEST=postgres://postgres:test@127.0.0.1:55432/postgres
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import pg from 'pg';
import { migrer, ouvrirBase, type Base } from '../src/base.ts';

const ADRESSE = process.env.BASE_TEST || 'postgres://postgres:test@127.0.0.1:55432/postgres';
const NOM = `migration_${process.pid}`;
const DOSSIER = new URL('../migrations/', import.meta.url);
const lireMigration = (nom: string) => readFile(new URL(nom, DOSSIER), 'utf8');

test('la migration 006 des révisions conserve les voix, décisions et retraits existants', async () => {
  const admin = new pg.Client(ADRESSE);
  await admin.connect();
  let base: Base | null = null;
  try {
    await admin.query(`create database ${NOM}`);
    const url = new URL(ADRESSE);
    url.pathname = `/${NOM}`;
    base = ouvrirBase(url.href);

    // L'état d'avant l'issue #19 : toutes les migrations antérieures à 006, puis des données réelles.
    await base.query('create table migrations (nom text primary key, jouee_le timestamptz not null default now())');
    const anterieures = (await readdir(DOSSIER)).filter((f) => /^\d{3}_.+\.sql$/.test(f) && f < '006_revisions.sql').sort();
    for (const fichier of anterieures) {
      await base.query(await lireMigration(fichier));
      await base.query('insert into migrations (nom) values ($1)', [fichier]);
    }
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
      base!.query(`insert into elements (id, campagne_id, tache_id, contributeur_id, accord_id, prix, devise, statut, motif, decide_le,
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

    assert.deepEqual(await migrer(base), ['006_revisions.sql', '007_versions_regles.sql', '008_affectations_reviewers.sql', '009_audit.sql', '010_controles_audio.sql', '011_workspaces.sql', '012_finance.sql', '013_double_revue.sql', '014_feedback.sql', '015_identite.sql', '016_affectation_automatique.sql', '017_paiements_justes.sql']);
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

    const etat = (id: string) => base!.query(`select e.retire_le is not null as retire, r.numero, r.statut, r.motif,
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
  } finally {
    if (base) await base.end();
    await admin.query(`drop database if exists ${NOM} with (force)`);
    await admin.end();
  }
});
