import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { migrer, ouvrirBase } from '../src/base.ts';
import {
  ACCORD, ADRESSE, NOM, ada, admin, affecter, appeler, base, changerEtat, chef, corriger, creerCampagne, donnees, dossier,
  envoyer, inscrire, inviter, juge, jugeId, ouvrir, webm, type Personne,
} from './aide.ts';
import { migrationsDepuis, migrerAvant } from './migrations.ts';

test('versions des règles : proposition, approbation distincte, non-rétroactivité, accord et immutabilité', async () => {
  const second = await inscrire(await inviter('responsable'), 'chef2');
  const vera = await inscrire(await inviter('contributeur'), 'vera');
  const id = await creerCampagne('Campagne versionnée', 'Un\nDeux\nTrois');
  await ouvrir(id);
  assert.equal((await appeler(vera, 'POST', `campagnes/${id}/accord`)).code, 201);
  const un = await envoyer(vera, 't1', randomUUID(), webm(), id);
  assert.equal(un.code, 201);
  let d = await donnees(chef);
  const e1 = d.elements.find((e: any) => e.id === un.id);
  assert.equal(e1.versionNumero, 1);
  assert.ok(e1.versionId);
  assert.equal(e1.prix, 150);
  const v1Id = e1.versionId;
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${un.id}/decision`, { accepte: true, motif: '' })).code, 200);

  const accord2 = `${ACCORD} Version deux du texte pour les nouveaux envois.`;
  const champs2 = { titre: 'Campagne versionnée', description: 'V2', langue: 'fon', prix: '300', phrases: 'Un\nDeux\nTrois', textesRelus: false, accordTexte: accord2, motif: 'Nouveau tarif et nouvel accord' };
  assert.equal((await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() - 60000).toISOString() })).code, 400, 'date passée refusée');
  assert.equal((await appeler(juge, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() + 2500).toISOString() })).code, 403, 'seul un responsable propose');
  const proposition = await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs2, dateEffet: new Date(Date.now() + 2500).toISOString() });
  assert.equal(proposition.code, 201, JSON.stringify(proposition.corps));
  const v2Id = proposition.corps.id;
  assert.equal((await appeler(chef, 'POST', `campagnes/${id}/versions/${v2Id}/approuver`)).code, 403, 'l\'auteur ne peut pas approuver sa version');
  assert.equal((await appeler(second, 'POST', `campagnes/${id}/versions/${v2Id}/approuver`)).code, 200);

  // Avant la date d'effet, l'ancienne version s'applique encore.
  d = await donnees(chef);
  assert.equal(d.campagnes.find((c: any) => c.id === id).prix, 150, 'version future pas encore appliquée');
  const version2 = d.versions.find((v: any) => v.id === v2Id);
  assert.equal(version2.statut, 'approved');
  assert.equal(version2.approuvePar, (await appeler(second, 'GET', 'moi')).corps.id);
  await new Promise((r) => setTimeout(r, 2900));
  d = await donnees(chef);
  assert.equal(d.campagnes.find((c: any) => c.id === id).prix, 300);
  assert.equal(d.campagnes.find((c: any) => c.id === id).versionId, v2Id);

  // Le texte de l'accord a changé : l'ancien accord ne vaut plus pour les nouveaux envois.
  const bloque = await envoyer(vera, 't2', randomUUID(), webm(), id);
  assert.equal(bloque.code, 409);
  assert.match(bloque.corps.message, /accord a changé/);
  assert.equal((await appeler(vera, 'POST', `campagnes/${id}/accord`)).code, 201);
  const deux = await envoyer(vera, 't2', randomUUID(), webm(), id);
  assert.equal(deux.code, 201, JSON.stringify(deux.corps));

  d = await donnees(chef);
  const e2 = d.elements.find((e: any) => e.id === deux.id);
  assert.equal(e2.versionNumero, 2);
  assert.equal(e2.prix, 300);
  const e1Apres = d.elements.find((e: any) => e.id === un.id);
  assert.equal(e1Apres.versionNumero, 1);
  assert.equal(e1Apres.prix, 150, 'le prix de l\'ancien enregistrement ne change pas');
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${deux.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const total = (await donnees(chef)).elements.filter((e: any) => e.campagneId === id && e.statut === 'accepte').reduce((t: number, e: any) => t + e.prix, 0);
  assert.equal(total, 450, 'changer le prix ne modifie pas les sommes déjà dues');

  // Changer seulement le prix ne redemande pas l'accord : son texte n'a pas changé.
  const champs3 = { ...champs2, prix: '400', motif: 'Prix seulement' };
  const proposition3 = await appeler(chef, 'POST', `campagnes/${id}/versions`, { ...champs3, dateEffet: new Date(Date.now() + 2500).toISOString() });
  assert.equal(proposition3.code, 201, JSON.stringify(proposition3.corps));
  assert.equal((await appeler(second, 'POST', `campagnes/${id}/versions/${proposition3.corps.id}/approuver`)).code, 200);
  await new Promise((r) => setTimeout(r, 2900));
  const trois = await envoyer(vera, 't3', randomUUID(), webm(), id);
  assert.equal(trois.code, 201, JSON.stringify(trois.corps));
  d = await donnees(chef);
  const e3 = d.elements.find((e: any) => e.id === trois.id);
  assert.equal(e3.versionNumero, 3);
  assert.equal(e3.prix, 400);
  assert.equal(d.elements.find((e: any) => e.id === un.id).prix, 150);
  const totalApres = d.elements.filter((e: any) => e.campagneId === id && e.statut === 'accepte').reduce((t: number, e: any) => t + e.prix, 0);
  assert.equal(totalApres, 450, 'le nouveau prix n\'a pas changé les sommes déjà dues');

  // Une version utilisée ne se modifie ni ne s'efface, même en SQL.
  await assert.rejects(base.query('update campagne_versions set prix = 999 where id = $1', [v1Id]), /utilisée/);
  await assert.rejects(base.query('delete from campagne_versions where id = $1', [v1Id]), /efface/);
  assert.equal((await base.query('select prix from campagne_versions where id = $1', [v1Id])).rows[0].prix, 150);
  await assert.rejects(base.query(`insert into campagne_versions (campagne_id, numero, titre, description, langue, prix, devise, textes_relus, taches, accord_texte, auteur_id, motif, date_effet, statut)
    select campagne_id, numero + 1, titre, description, langue, prix, devise, textes_relus, taches, accord_texte, auteur_id, 'passé', now() - interval '1 day', 'pending_approval'
    from campagne_versions where id = $1`, [v1Id]), /passé/);
});

test('campagne : brouillon invisible, modifiable, puis transitions tracées et interdits refusés', async () => {
  const id = await creerCampagne('Brouillon', 'Un\nDeux');
  const dChef = await donnees(chef);
  const brouillon = dChef.campagnes.find((c: any) => c.id === id);
  assert.equal(brouillon.etat, 'draft');
  assert.deepEqual(brouillon.historique.map((h: any) => [h.precedent, h.etat, h.auteurNom]), [[null, 'draft', 'chef']]);
  assert.ok(brouillon.historique[0].le && brouillon.historique[0].auteurId, 'qui et quand');
  assert.ok(!(await donnees(ada)).campagnes.some((c: any) => c.id === id), 'invisible pour les contributeurs');
  assert.ok(!(await donnees(juge)).campagnes.some((c: any) => c.id === id), 'invisible pour les reviewers');

  // Ni accord ni envoi tant que le brouillon n'est pas ouvert.
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 404);
  assert.equal((await envoyer(ada, 't1', randomUUID(), webm(), id)).code, 404);

  // Modifiable tant qu'elle n'est pas ouverte.
  const modif = { titre: 'Brouillon modifié', description: 'Prête', langue: 'fon', prix: '250', phrases: 'Un\nDeux\nTrois', textesRelus: true, accordTexte: ACCORD };
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, modif)).code, 200);
  const apresModif = (await donnees(chef)).campagnes.find((c: any) => c.id === id);
  assert.equal(apresModif.titre, 'Brouillon modifié');
  assert.equal(apresModif.prix, 250);
  assert.equal(apresModif.taches.length, 3);
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, { ...modif, accordTexte: 'trop court' })).code, 400);

  // draft -> open directement est interdit ; une campagne configurée reste invisible et fermée.
  assert.equal((await changerEtat(id, 'open')).code, 400);
  assert.equal((await changerEtat(id, 'configured')).code, 200);
  assert.equal((await changerEtat(id, 'paused')).code, 400);
  assert.equal((await changerEtat(id, 'configured')).code, 400, 'aucun retour en arrière');
  assert.ok(!(await donnees(ada)).campagnes.some((c: any) => c.id === id), 'configurée invisible');
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 409, 'configurée mais pas ouverte');
  assert.equal((await envoyer(ada, 't1', randomUUID(), webm(), id)).code, 409);

  assert.equal((await changerEtat(id, 'open')).code, 200);
  assert.equal((await appeler(chef, 'PATCH', `campagnes/${id}`, modif)).code, 409, 'plus modifiable une fois ouverte');
  const ouverte = (await donnees(ada)).campagnes.find((c: any) => c.id === id);
  assert.equal(ouverte.etat, 'open');
  assert.deepEqual(ouverte.historique.map((h: any) => [h.precedent, h.etat, h.auteurNom]), [
    [null, 'draft', 'chef'], ['draft', 'configured', 'chef'], ['configured', 'open', 'chef'],
  ]);
  assert.equal((await changerEtat(id, 'paused', ada)).code, 403, 'un contributeur ne change pas l\'état');
  assert.equal((await appeler(juge, 'POST', `campagnes/${id}/etat`, { etat: 'paused' })).code, 403);
  await assert.rejects(base.query('delete from campagne_etats'), /ajout seul/);
});

test('pause et fin bloquent accord et envoi, la revue et l\'export continuent', async () => {
  const id = await creerCampagne('Avec pause');
  await ouvrir(id);
  assert.equal((await appeler(ada, 'POST', `campagnes/${id}/accord`)).code, 201);
  const voix = await envoyer(ada, 't1', randomUUID(), webm(), id);
  assert.equal(voix.code, 201);
  const voixACorriger = await envoyer(ada, 't3', randomUUID(), webm(), id);
  assert.equal(voixACorriger.code, 201);
  assert.equal((await affecter(id, jugeId)).code, 201);
  assert.equal((await appeler(juge, 'POST', `elements/${voixACorriger.id}/decision`, { resultat: 'a_corriger', motif: 'Bruit de fond' })).code, 200);
  const revisionACorriger = (await donnees(ada)).elements.find((e: any) => e.id === voixACorriger.id).revisionId;

  // En pause : plus d'accord ni de voix, mais la voix déjà reçue reste consultable et modifiable.
  assert.equal((await changerEtat(id, 'paused')).code, 200);
  const nina = await inscrire(await inviter('contributeur'), 'nina');
  assert.equal((await appeler(nina, 'POST', `campagnes/${id}/accord`)).code, 409);
  const fichiersAvant = (await readdir(dossier)).length;
  const refusePause = await envoyer(ada, 't2', randomUUID(), webm(), id);
  assert.equal(refusePause.code, 409);
  assert.match(refusePause.corps.message, /en pause/);
  assert.equal((await readdir(dossier)).length, fichiersAvant, 'un envoi refusé ne laisse pas de fichier');
  const refuseCorrectionPause = await corriger(ada, voixACorriger.id, randomUUID());
  assert.equal(refuseCorrectionPause.code, 409);
  assert.match(refuseCorrectionPause.corps.message, /en pause/);
  assert.equal((await readdir(dossier)).length, fichiersAvant, 'une correction refusée ne laisse pas de fichier');
  assert.equal((await appeler(juge, 'GET', `elements/${voix.id}/audio`)).code, 200);
  assert.equal((await appeler(juge, 'POST', `elements/${voix.id}/decision`, { accepte: true, motif: '' })).code, 200);
  const dChef = await donnees(chef);
  assert.ok(dChef.accords.some((a: any) => a.campagneId === id));
  assert.ok(dChef.elements.some((e: any) => e.campagneId === id && e.statut === 'accepte'), 'export toujours possible');

  // Reprendre rouvre les accords et les envois.
  assert.equal((await changerEtat(id, 'open')).code, 200);
  assert.equal((await envoyer(ada, 't2', randomUUID(), webm(), id)).code, 201);
  assert.equal((await affecter(id, jugeId)).code, 201);

  // Terminée : plus de voix, la revue continue, et on ne rouvre pas.
  assert.equal((await changerEtat(id, 'completed')).code, 200);
  const refuseFin = await envoyer(ada, 't3', randomUUID(), webm(), id);
  assert.equal(refuseFin.code, 409);
  assert.match(refuseFin.corps.message, /terminée/);
  const fichiersAvantCorrectionFin = (await readdir(dossier)).length;
  const refuseCorrectionFin = await corriger(ada, voixACorriger.id, randomUUID());
  assert.equal(refuseCorrectionFin.code, 409);
  assert.match(refuseCorrectionFin.corps.message, /terminée/);
  assert.equal((await readdir(dossier)).length, fichiersAvantCorrectionFin, 'une correction refusée ne laisse pas de fichier');
  assert.ok(revisionACorriger, 'la voix à corriger garde sa révision');
  assert.equal((await appeler(nina, 'POST', `campagnes/${id}/accord`)).code, 409);
  assert.equal((await changerEtat(id, 'open')).code, 400, 'une campagne terminée ne se rouvre pas');
  assert.equal((await changerEtat(id, 'paused')).code, 400);
  const d2 = await donnees(juge);
  const deuxieme = d2.elements.find((e: any) => e.campagneId === id && e.tacheId === 't2');
  assert.equal((await appeler(juge, 'POST', `elements/${deuxieme.id}/decision`, { accepte: true, motif: '' })).code, 200);

  // Archivée : état terminal.
  assert.equal((await changerEtat(id, 'archived')).code, 200);
  assert.equal((await changerEtat(id, 'open')).code, 400);
  assert.equal((await envoyer(ada, 't3', randomUUID(), webm(), id)).code, 409);
  const historique = (await donnees(chef)).campagnes.find((c: any) => c.id === id).historique.map((h: any) => h.etat);
  assert.deepEqual(historique, ['draft', 'configured', 'open', 'paused', 'open', 'completed', 'archived']);
});

test('la migration transforme les campagnes existantes en campagnes ouvertes', async () => {
  const nom = `${NOM}_migration`;
  await admin.query(`create database ${nom}`);
  const url = new URL(ADRESSE);
  url.pathname = `/${nom}`;
  const client = new pg.Client(url.href);
  await client.connect();
  try {
    await migrerAvant(client, '005');
    await client.query(`insert into auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt") values ('u1', 'Ancien', 'ancien@exemple.test', false, now(), now())`);
    await client.query(`insert into membres (id, nom) values ('u1', 'Ancien')`);
    await client.query(`insert into appartenances (membre_id, espace_id, role) select 'u1', id, 'responsable' from espaces limit 1`);
    await client.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par)
      select '00000000-0000-0000-0000-000000000001', id, 'Ancienne campagne', 'fon', 100, 'XOF', false,
      '[{"id":"t1","texte":"Un","traduction":""}]'::jsonb, $1, 'u1' from espaces limit 1`, [ACCORD]);
  } finally { await client.end(); }
  const pool = ouvrirBase(url.href);
  try {
    assert.deepEqual(await migrer(pool), migrationsDepuis('005'));
    assert.equal((await pool.query(`select "emailVerified" from auth_user where id = 'u1'`)).rows[0].emailVerified, true,
      'un compte existant reste utilisable quand la vérification du courriel est activée');
    assert.deepEqual((await pool.query('select version, seuils->>\'saturationDb\' as saturation from versions_controles_audio')).rows,
      [{ version: '1', saturation: '-0.1' }]);
    const { rows: [camp] } = await pool.query(`select etat, initiateur_type from campagnes where id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual({ etat: camp.etat, initiateur: camp.initiateur_type }, { etat: 'open', initiateur: 'plateforme' });
    const { rows: [version] } = await pool.query(`select numero, statut, prix, accord_texte from campagne_versions
      where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(version, { numero: 1, statut: 'active', prix: 100, accord_texte: ACCORD });
    const { rows: hist } = await pool.query(`select precedent, etat, auteur_id from campagne_etats where campagne_id = '00000000-0000-0000-0000-000000000001'`);
    assert.deepEqual(hist, [{ precedent: null, etat: 'open', auteur_id: null }]);
    const { rows: [tables] } = await pool.query(`select
      (select count(*)::int from contributions) as contributions,
      (select count(*)::int from revisions) as revisions,
      (select count(*)::int from affectations_reviewers) as affectations`);
    assert.deepEqual(tables, { contributions: 0, revisions: 0, affectations: 0 }, 'la migration des révisions suit celle des campagnes');
  } finally {
    await pool.end();
    await admin.query(`drop database if exists ${nom} with (force)`);
  }
});

test('campagne : initiateur, gestionnaires mandatés, commanditaires et accès révocables', async () => {
  const creeC = await appeler(chef, 'POST', 'espaces', { nom: 'Espace C #33' });
  assert.equal(creeC.code, 201);
  const espaceC = creeC.corps.id;
  const dansC = (p: Personne, method: any, url: string, corps?: any, headers: Record<string, string> = {}) =>
    appeler(p, method, url, corps, { 'x-espace': espaceC, ...headers });
  const mgr = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 })).corps.code, 'mgr33');
  const mgrId = (await appeler(mgr, 'GET', 'moi')).corps.id;
  const lect = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'reviewer', places: 1 })).corps.code, 'lect33');
  const lectId = (await appeler(lect, 'GET', 'moi')).corps.id;
  const parleur = await inscrire((await dansC(chef, 'POST', 'invitations', { role: 'contributeur', places: 1 })).corps.code, 'par33');
  const ext = await inscrire(await inviter('contributeur'), 'ext33');
  const extId = (await appeler(ext, 'GET', 'moi')).corps.id;

  const corpsCampagne = { description: 'C', langue: 'fon', prix: '100', phrases: 'Un\nDeux', textesRelus: false, accordTexte: ACCORD };
  // Initiateur : un membre de l'espace, ou l'espace lui-même ; jamais un membre d'un autre espace.
  const rCamp = await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Camp C', initiateurType: 'membre', initiateurId: mgrId });
  assert.equal(rCamp.code, 201, JSON.stringify(rCamp.corps));
  const campC = rCamp.corps.id;
  const cree = (await dansC(chef, 'GET', 'donnees')).corps.campagnes.find((c: any) => c.id === campC);
  assert.equal(cree.initiateurType, 'membre');
  assert.equal(cree.initiateurMembreId, mgrId);
  assert.equal((await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Initiateur externe', initiateurType: 'membre', initiateurId: extId })).code, 400);
  const rEspace = await dansC(chef, 'POST', 'campagnes', { ...corpsCampagne, titre: 'Camp C2', initiateurType: 'espace', initiateurId: espaceC });
  assert.equal(rEspace.code, 201);
  const cree2 = (await dansC(chef, 'GET', 'donnees')).corps.campagnes.find((c: any) => c.id === rEspace.corps.id);
  assert.equal(cree2.initiateurType, 'espace');
  assert.equal(cree2.initiateurEspaceId, espaceC);

  // Mandat explicite : sans mandat, un membre non responsable ne gère pas la campagne.
  const modif = { ...corpsCampagne, titre: 'Camp C modifiée' };
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, modif)).code, 403);
  const mandat = await dansC(chef, 'POST', `campagnes/${campC}/gestionnaires`,
    { membreId: mgrId, perimetre: 'Configuration', expireLe: new Date(Date.now() + 3600_000).toISOString() });
  assert.equal(mandat.code, 201, JSON.stringify(mandat.corps));
  const mandatId = mandat.corps.id;
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, modif)).code, 200);
  const vuMandat = (await dansC(chef, 'GET', 'donnees')).corps.gestionnaires.find((g: any) => g.id === mandatId);
  assert.equal(vuMandat.membreId, mgrId);
  assert.equal(vuMandat.perimetre, 'Configuration');
  assert.ok((await dansC(mgr, 'GET', 'donnees')).corps.gestionnaires.some((g: any) => g.id === mandatId));
  assert.equal((await dansC(chef, 'DELETE', `campagnes/${campC}/gestionnaires/${mandatId}`)).code, 200);
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, { ...modif, titre: 'Après révocation' })).code, 403);
  // Nouveau mandat, puis ouverture et expiration.
  const mandat2 = await dansC(chef, 'POST', `campagnes/${campC}/gestionnaires`, { membreId: mgrId });
  assert.equal(mandat2.code, 201);
  assert.equal((await dansC(mgr, 'POST', `campagnes/${campC}/etat`, { etat: 'configured' })).code, 200);
  assert.equal((await dansC(mgr, 'POST', `campagnes/${campC}/etat`, { etat: 'open' })).code, 200);

  // Commanditaire : ajouté par le gestionnaire mandaté, il finance mais n'obtient aucun accès.
  assert.equal((await dansC(parleur, 'POST', `campagnes/${campC}/accord`)).code, 201);
  const elemC = randomUUID();
  const envoiC = await dansC(parleur, 'PUT', `elements/${elemC}?campagne=${campC}&tache=t1&dureeMs=1500&cretes=0.1`, webm(), { 'content-type': 'audio/webm' });
  assert.equal(envoiC.code, 201, JSON.stringify(envoiC.corps));
  assert.equal((await dansC(chef, 'POST', `campagnes/${campC}/reviewers`, { reviewerId: lectId })).code, 201);
  assert.equal((await dansC(lect, 'POST', `elements/${elemC}/decision`, { accepte: true, motif: '' })).code, 200);
  const sponsor = await dansC(mgr, 'POST', `campagnes/${campC}/commanditaires`,
    { nom: 'Sponsor Externe', type: 'personne', role: 'financeur', montantEngage: 5000, devise: 'XOF', membreId: extId });
  assert.equal(sponsor.code, 201, JSON.stringify(sponsor.corps));
  const vuSponsor = (await dansC(chef, 'GET', 'donnees')).corps.commanditaires.find((c: any) => c.id === sponsor.corps.id);
  assert.equal(vuSponsor.membreId, extId);
  assert.equal(vuSponsor.role, 'financeur');
  assert.equal(vuSponsor.montantEngage, 5000);

  // Le mandat expiré ne permet plus de gérer à la demande suivante.
  await base.query(`update gestionnaires_campagne set mandat_le = now() - interval '2 hours', expire_le = now() - interval '1 hour' where id = $1`, [mandat2.corps.id]);
  assert.equal((await dansC(mgr, 'PATCH', `campagnes/${campC}`, { ...modif, titre: 'Mandat expiré' })).code, 403);

  const sansAcces = async () => {
    for (const [methode, url, corps] of [
      ['GET', `campagnes/${campC}/resultats`],
      ['POST', `campagnes/${campC}/export`],
      ['GET', `elements/${elemC}/audio`],
    ] as Array<[string, string, any?]>) {
      const r = await appeler(ext, methode, url, corps);
      assert.ok([403, 404].includes(r.code), `sans accès ${methode} ${url} : ${r.code}`);
    }
    const d = await donnees(ext);
    assert.ok(!d.campagnes.some((c: any) => c.id === campC));
    assert.ok(!d.elements.some((e: any) => e.id === elemC));
  };
  await sansAcces();
  // Même membre de l'espace, un commanditaire ne peut pas être reviewer de sa campagne.
  const elem2 = randomUUID();
  assert.equal((await dansC(parleur, 'PUT', `elements/${elem2}?campagne=${campC}&tache=t2&dureeMs=1500&cretes=0.2`, webm(), { 'content-type': 'audio/webm' })).code, 201);
  assert.equal((await dansC(chef, 'POST', 'membres', { membreId: extId, role: 'reviewer' })).code, 201);
  const refusSponsor = await dansC(chef, 'POST', `campagnes/${campC}/reviewers`, { reviewerId: extId });
  assert.equal(refusSponsor.code, 403);
  assert.match(refusSponsor.corps.message, /commanditaire|gestionnaire/);
  await sansAcces();

  // Autorisation explicite : elle ouvre les résultats et l'export, jusqu'à sa révocation.
  const future = new Date(Date.now() + 3600_000).toISOString();
  const grant = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'membre', beneficiaireId: extId, permissions: ['resultats', 'exports'], expireLe: future, motif: 'Besoin explicite' });
  assert.equal(grant.code, 201, JSON.stringify(grant.corps));
  const resultats = await appeler(ext, 'GET', `campagnes/${campC}/resultats`);
  assert.equal(resultats.code, 200, JSON.stringify(resultats.corps));
  assert.ok(resultats.corps.elements.some((e: any) => e.id === elemC));
  assert.ok(!JSON.stringify(resultats.corps).includes('par33'));
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 200);
  assert.equal((await dansC(chef, 'DELETE', `campagnes/${campC}/acces/${grant.corps.id}`)).code, 200);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 403, 'un accès révoqué ne marche plus à la demande suivante');
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 403);
  const vues = (await dansC(chef, 'GET', 'donnees')).corps.autorisations;
  assert.ok(vues.some((a: any) => a.id === grant.corps.id && a.revoqueLe));

  // Autorisation limitée dans le temps : elle s'arrête à l'expiration.
  const grant2 = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'membre', beneficiaireId: extId, permissions: ['resultats'], expireLe: future, motif: 'Consultation' });
  assert.equal(grant2.code, 201);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 200);
  assert.equal((await appeler(ext, 'POST', `campagnes/${campC}/export`)).code, 403, 'une permission exports manquante refuse l\'export');
  await base.query(`update autorisations_acces set accorde_le = now() - interval '2 hours', expire_le = now() - interval '1 hour' where id = $1`, [grant2.corps.id]);
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 403, 'un accès expiré ne marche plus à la demande suivante');

  // Autorisation au bénéfice d'un espace : ses membres en profitent, pas les autres.
  const espaceExt = (await appeler(ext, 'GET', 'moi')).corps.espaces.find((e: any) => e.role === 'contributeur').id;
  const grant3 = await dansC(chef, 'POST', `campagnes/${campC}/acces`,
    { beneficiaireType: 'espace', beneficiaireId: espaceExt, permissions: ['resultats'], expireLe: future, motif: 'Espace partenaire' });
  assert.equal(grant3.code, 201, JSON.stringify(grant3.corps));
  assert.equal((await appeler(ext, 'GET', `campagnes/${campC}/resultats`)).code, 200);
  assert.equal((await appeler(mgr, 'GET', `campagnes/${campC}/resultats`)).code, 403);
});
