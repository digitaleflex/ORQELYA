import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/domaine.js';

const T = '2026-12-31T09:00:00.000Z';
const brouillon = M.creerCampagne({ titre: 'Essai', langue: 'fon', prix: '100', phrases: 'un | one\ndeux', textesRelus: false }, { id: 'k1', maintenant: T });
const campagne = { ...brouillon, etat: 'open' };
const ada = { id: 'c-1', nom: 'Ada' };
const accord = M.creerAccord(campagne, ada, T);
const audio = { source: 'microphone', mime: 'audio/webm;codecs=opus', dureeMs: 1500, octets: 3, sha256: 'x', cretes: [0.5] };
const element = (id, tacheId = 't1') => M.creerElement({ campagne, tacheId, contributeur: ada, accord, audio }, { id, maintenant: T });
const oui = (e) => M.decider(e, { accepte: true }, T);
const non = (e) => M.decider(e, { accepte: false, motif: 'Bruit de fond' }, T);

test('seule une adresse e-mail complète devient un lien', () => {
  for (const oui of ['equipe@exemple.test', 'a.b+c@sous.exemple.test']) assert.equal(M.estCourriel(oui), true, oui);
  for (const non of ['', '+229 01 00 00 00 00', 'equipe@exemple', 'Écrivez à equipe@exemple.test', 'a@exemple.test?bcc=b@exemple.test', 'javascript:alert(1)']) assert.equal(M.estCourriel(non), false, non);
});
test('les alertes des contrôles du son sont lisibles par le reviewer', () => {
  const e = { source: 'microphone', cretes: [0.5], alertesControles: ['silence', 'saturation'], controle: { statut: 'termine' } };
  assert.deepEqual(M.alertes(e), ['Silence important', 'Saturation possible']);
  assert.equal(M.libelleAlerteControle('volume_faible'), 'Volume faible');
  assert.deepEqual(M.alertes({ source: 'microphone', cretes: [], controle: { statut: 'illisible' } }), ['Son illisible']);
  assert.deepEqual(M.alertes({ source: 'microphone', cretes: [], controle: { statut: 'echec' } }), ['Contrôle du son indisponible']);
  assert.deepEqual(M.alertes({ source: 'microphone', cretes: [0.5], controle: { statut: 'termine' } }), []);
});
test('une affectation récusée ne donne plus accès à la voix, les autres états oui', () => {
  assert.deepEqual(M.ETATS_AFFECTATION, ['assigned', 'in_progress', 'completed', 'recused']);
  for (const etat of ['assigned', 'in_progress', 'completed']) assert.equal(M.affectationActive({ etat }), true);
  assert.equal(M.affectationActive({ etat: 'recused' }), false);
  assert.equal(M.affectationActive(null), false);
  assert.equal(M.libelleAffectation('recused'), 'Récusé');
});
test('les phrases vides ou en double sont ignorées', () => {
  assert.deepEqual(M.lirePhrases(' a | b \n\n a\nc').map((t) => [t.id, t.texte, t.traduction]), [['t1', 'a', 'b'], ['t2', 'c', '']]);
});
test('une campagne invalide est refusée', () => {
  const base = { titre: 'x', langue: 'fon', prix: '10', phrases: 'a' };
  for (const faux of [{ titre: ' ' }, { langue: '' }, { prix: '' }, { prix: '1.5' }, { prix: '-1' }, { phrases: ' \n' }]) {
    assert.throws(() => M.creerCampagne({ ...base, ...faux }, { id: 'x', maintenant: T }));
  }
});
test('aucun enregistrement sans accord de la même personne et de la même campagne', () => {
  const creer = (a) => M.creerElement({ campagne, tacheId: 't1', contributeur: ada, accord: a, audio }, { id: 'e', maintenant: T });
  assert.throws(() => creer(null), /accord/);
  assert.throws(() => creer(M.creerAccord(campagne, { id: 'c-2', nom: 'B' }, T)), /accord/);
  assert.throws(() => creer(M.creerAccord({ ...campagne, id: 'k2' }, ada, T)), /accord/);
});
test('un rejet demande un motif et une décision ne se prend qu\'une fois', () => {
  assert.throws(() => M.decider(element('e'), { accepte: false }, T), /motif/);
  assert.throws(() => oui(oui(element('e'))), /déjà/);
});
test('« à payer » regroupe par personne les sommes non réglées, la plus grande d\'abord', () => {
  const somme = (statut, montant, id = 'c-1', nom = 'Ada') => ({ statut, montant, beneficiaireId: id, beneficiaireNom: nom });
  const dues = M.aPayer([somme('du', 100), somme('en_lot', 50), somme('regle', 100), somme('annule', 100), somme('suspendu', 100), somme('du', 200, 'c-2', 'Koffi')]);
  assert.deepEqual(dues, [{ beneficiaireId: 'c-2', nom: 'Koffi', nombre: 1, total: 200 }, { beneficiaireId: 'c-1', nom: 'Ada', nombre: 2, total: 150 }]);
  assert.equal(M.totalDe(dues), 350);
  assert.deepEqual(M.aPayer(undefined), []);
});
test('la couverture compte chaque phrase séparément', () => {
  const lignes = M.couverture(campagne, [oui(element('a')), non(element('b')), element('c', 't2')]);
  assert.deepEqual(lignes.map((l) => [l.id, l.accepte, l.rejete, l.envoye]), [['t1', 1, 1, 0], ['t2', 0, 0, 1]]);
});
test('une phrase rejetée peut être relue, une phrase envoyée non', () => {
  assert.deepEqual(M.tachesRestantes(campagne, [non(element('a')), element('b', 't2')], 'c-1').map((t) => t.id), ['t1']);
});
test('une phrase en recours attend sa décision avant d\'être relue', () => {
  const rejetee = non(element('a'));
  assert.deepEqual(M.tachesRestantes(campagne, [{ ...rejetee, suspendu: true }], 'c-1').map((t) => t.id), ['t2']);
  assert.deepEqual(M.tachesRestantes(campagne, [{ ...rejetee, suspendu: false }], 'c-1').map((t) => t.id), ['t1', 't2']);
});
test('l\'export contient l\'accepté seulement, avec accord et origine, sans le nom', async () => {
  const fichiers = await M.preparerExport({ campagne, elements: [oui(element('a')), non(element('b')), element('c', 't2')], accords: [accord] },
    async () => new Uint8Array([1, 2, 3]), T);
  assert.deepEqual(fichiers.map((f) => f.nom), ['manifeste.json', 'metadonnees.csv', 'audio/a.webm']);
  const texte = new TextDecoder().decode(fichiers[0].octets);
  const manifeste = JSON.parse(texte);
  assert.equal(manifeste.enregistrements[0].accord_id, manifeste.accords[0].id);
  assert.equal(manifeste.enregistrements[0].texte_relu, 'non');
  assert.ok(!texte.includes('Ada'));
});
test('un élément sans accord retrouvé bloque l\'export', () => {
  assert.throws(() => M.lignesExport(campagne, [oui(element('a'))], []), /Origine incomplète/);
});
test('le CSV neutralise les formules et protège les guillemets', () => {
  assert.equal(M.cellule('=1+1'), "'=1+1");
  assert.equal(M.cellule('a,"b"'), '"a,""b"""');
});
test('le texte de l\'accord doit être complété', () => {
  assert.throws(() => M.verifierTexteAccord('Oui'), /Écrivez/);
  assert.throws(() => M.verifierTexteAccord(M.MODELE_ACCORD), /crochets/);
  assert.equal(M.creerAccord({ ...campagne, accordTexte: 'Mon texte' }, ada, T).texte, 'Mon texte');
});
test('une voix effacée après la revue garde sa ligne dans l\'export, sans fichier', async () => {
  const effacee = { ...oui(element('a')), effaceLe: T };
  const fichiers = await M.preparerExport({ campagne, elements: [effacee], accords: [accord] }, () => assert.fail('aucun son à lire'), T);
  assert.deepEqual(fichiers.map((f) => f.nom), ['manifeste.json', 'metadonnees.csv']);
  assert.match(new TextDecoder().decode(fichiers[0].octets), /effacées après la revue/);
});
test('une voix retirée sort de l\'export, mais reste comptée si elle était acceptée', () => {
  const retire = { ...oui(element('a')), retireLe: T };
  assert.deepEqual(M.exportables(campagne, [retire, oui(element('b', 't2'))]).map((e) => e.id), ['b']);
  assert.equal(M.compter([retire, { ...element('c'), retireLe: T }]).accepte, 1);
  assert.equal(M.compter([{ ...element('c'), retireLe: T }]).envoye, 0);
  assert.equal(M.accordActif([{ ...accord, retireLe: T }], 'k1', 'c-1'), undefined);
  assert.throws(() => M.creerElement({ campagne, tacheId: 't1', contributeur: ada, accord: { ...accord, retireLe: T }, audio }, { id: 'x', maintenant: T }), /obligatoire/);
});

const aCorriger = (e, motif = 'Bruit de fond') => M.decider(e, { resultat: 'a_corriger', motif }, T);
test('une demande de correction demande un motif et la correction crée une révision', () => {
  assert.throws(() => M.decider(element('e'), { resultat: 'a_corriger', motif: '' }, T), /motif/);
  const e = aCorriger(element('e'));
  assert.equal(e.statut, 'a_corriger');
  assert.equal(e.motif, 'Bruit de fond');
  assert.equal(e.decision.resultat, 'a_corriger');
  const suivante = M.nouvelleRevision(e, { ...audio, dureeMs: 1600, sha256: 'y' }, { revisionId: 'r2', maintenant: T });
  assert.equal(suivante.statut, 'envoye');
  assert.equal(suivante.revisionId, 'r2');
  assert.equal(suivante.revisionNumero, 2);
  assert.equal(suivante.revisions.length, 1);
  assert.equal(suivante.revisions[0].statut, 'a_corriger');
  assert.equal(suivante.revisions[0].revisionId, 'e');
  assert.equal(suivante.revisions[0].revisionNumero, 1);
  assert.throws(() => M.nouvelleRevision(oui(element('e')), audio, { revisionId: 'r3', maintenant: T }), /pas à corriger/);
});
test('après un rejet ou une demande de correction, la phrase redevient à lire', () => {
  const e = aCorriger(element('a'));
  assert.deepEqual(M.tachesRestantes(campagne, [e, element('b', 't2')], 'c-1').map((t) => t.id), ['t1']);
  assert.equal(M.compter([e]).a_corriger, 1);
});
test('l\'état d\'une contribution se calcule depuis ses éléments, jamais depuis une décision', () => {
  assert.equal(M.etatContribution([]), 'vide');
  assert.equal(M.etatContribution([oui(element('a'))]), 'acceptee');
  assert.equal(M.etatContribution([non(element('a'))]), 'rejetee');
  assert.equal(M.etatContribution([aCorriger(element('a'))]), 'a_corriger');
  assert.equal(M.etatContribution([element('a')]), 'en_verification');
  assert.equal(M.etatContribution([oui(element('a')), non(element('b', 't2'))]), 'partiellement_acceptee');
  assert.equal(M.etatContribution([element('a'), aCorriger(element('b', 't2'))]), 'a_corriger');
});

test('une campagne est créée en brouillon et n\'accepte rien avant d\'être ouverte', () => {
  assert.equal(brouillon.etat, 'draft');
  assert.equal(M.campagneModifiable('draft'), true);
  assert.equal(M.campagneModifiable('configured'), true);
  for (const etat of ['open', 'paused', 'completed', 'cancelled', 'archived']) assert.equal(M.campagneModifiable(etat), false, etat);
  assert.match(M.messageCampagneNonOuverte('draft'), /pas encore ouverte/);
  assert.throws(() => M.creerAccord(brouillon, ada, T), /pas encore ouverte/);
  assert.throws(() => M.creerElement({ campagne: brouillon, tacheId: 't1', contributeur: ada, accord, audio }, { id: 'e', maintenant: T }), /pas encore ouverte/);
  assert.throws(() => M.creerAccord({ ...brouillon, etat: 'configured' }, ada, T), /pas encore ouverte/);
});

test('la matrice des transitions de campagne refuse les changements interdits', () => {
  const permises = {
    draft: ['configured', 'cancelled'],
    configured: ['open', 'cancelled'],
    open: ['paused', 'completed', 'cancelled'],
    paused: ['open', 'completed', 'cancelled'],
    completed: ['archived'],
    cancelled: ['archived'],
    archived: [],
  };
  assert.deepEqual([...M.ETATS_CAMPAGNE].sort(), Object.keys(permises).sort());
  for (const de of M.ETATS_CAMPAGNE) {
    for (const vers of M.ETATS_CAMPAGNE) {
      const permise = permises[de].includes(vers);
      assert.equal(M.transitionCampagnePermise(de, vers), permise, `${de} -> ${vers}`);
      if (permise) assert.equal(M.verifierTransitionCampagne(de, vers), vers);
      else assert.throws(() => M.verifierTransitionCampagne(de, vers), /ne peut pas passer/, `${de} -> ${vers}`);
    }
  }
});

test('en pause ou terminée, aucune nouvelle voix ni accord, mais la revue et l\'export continuent', async () => {
  for (const etat of ['paused', 'completed']) {
    const fermee = { ...campagne, etat };
    const message = etat === 'paused' ? /en pause/ : /terminée/;
    assert.match(M.messageCampagneNonOuverte(etat), message);
    assert.throws(() => M.creerAccord(fermee, ada, T), message);
    assert.throws(() => M.creerElement({ campagne: fermee, tacheId: 't1', contributeur: ada, accord, audio }, { id: 'x', maintenant: T }), message);
    const accepte = oui(element('a'));
    assert.deepEqual(M.exportables(fermee, [accepte]).map((e) => e.id), ['a']);
    const fichiers = await M.preparerExport({ campagne: fermee, elements: [accepte], accords: [accord] }, async () => new Uint8Array([1, 2, 3]), T);
    assert.deepEqual(fichiers.map((f) => f.nom), ['manifeste.json', 'metadonnees.csv', 'audio/a.webm']);
  }
  assert.match(M.messageCampagneNonOuverte('cancelled'), /annulée/);
  assert.match(M.messageCampagneNonOuverte('archived'), /archivée/);
});

test('une version des règles : date d\'effet future, approbation par un autre responsable', () => {
  const maintenant = new Date(T).getTime();
  assert.equal(M.verifierDateEffet('2027-01-01T00:00:00.000Z', maintenant), '2027-01-01T00:00:00.000Z');
  assert.throws(() => M.verifierDateEffet('2026-12-30T09:00:00.000Z', maintenant), /futur/);
  assert.throws(() => M.verifierDateEffet('pas une date', maintenant), /valide/);
  const version = { id: 'v2', campagneId: 'k1', numero: 2, statut: 'pending_approval', auteurId: 'r1', dateEffet: '2027-01-01T00:00:00.000Z' };
  assert.equal(M.peutApprouverVersion(version, { id: 'r1', role: 'responsable' }), false, 'l\'auteur ne s\'approuve pas');
  assert.equal(M.peutApprouverVersion(version, { id: 'r2', role: 'responsable' }), true);
  assert.equal(M.peutApprouverVersion(version, { id: 'r2', role: 'reviewer' }), false);
  assert.equal(M.peutApprouverVersion({ ...version, statut: 'approved' }, { id: 'r2', role: 'responsable' }), false);
  const versions = [
    { ...version, statut: 'active', numero: 1, dateEffet: '2026-12-01T00:00:00.000Z' },
    { ...version, statut: 'approved', numero: 2, dateEffet: '2027-01-01T00:00:00.000Z' },
  ];
  assert.equal(M.versionApplicable(versions, 'k1', new Date('2026-12-31T09:00:00.000Z').getTime()).numero, 1);
  assert.equal(M.versionApplicable(versions, 'k1', new Date('2027-01-02T09:00:00.000Z').getTime()).numero, 2);
  assert.equal(M.versionApplicable([{ ...versions[1], dateEffet: '2026-12-30T00:00:00.000Z', statut: 'pending_approval' }], 'k1', maintenant), null, 'version non approuvée non utilisée');
});

test('l\'accord vaut pour la version des règles et l\'export indique la version de chaque enregistrement', async () => {
  const v1 = {
    id: 'v1', campagneId: 'k1', numero: 1, statut: 'active', dateEffet: '2026-01-01T00:00:00.000Z', prix: 100, devise: 'XOF',
    langue: 'fon', textesRelus: false, motif: 'initiale',
    taches: [{ id: 't1', texte: 'un', traduction: 'one' }, { id: 't2', texte: 'deux', traduction: '' }],
  };
  const v2 = {
    ...v1, id: 'v2', numero: 2, statut: 'approved', dateEffet: '2027-01-01T00:00:00.000Z', prix: 200,
    langue: 'fr', textesRelus: true, motif: 'nouveau tarif',
    taches: [{ id: 't1', texte: 'UN', traduction: 'ONE' }, { id: 't2', texte: 'DEUX', traduction: '' }],
  };
  const accord1 = { ...accord, versionId: 'v1', texte: 'Même texte d\'accord' };
  const accord2 = { ...accord, id: 'accord-v2', versionId: 'v2', texte: 'Même texte d\'accord' };
  assert.equal(M.accordActif([accord1], 'k1', 'c-1', 'v1'), accord1);
  assert.equal(M.accordActif([accord1], 'k1', 'c-1', 'v2'), undefined, 'une autre version sans texte connu redemande l\'accord');
  assert.equal(M.accordActif([accord1], 'k1', 'c-1', 'v2', 'Même texte d\'accord'), accord1, 'un texte identique garde l\'accord');
  assert.equal(M.accordActif([accord1], 'k1', 'c-1', 'v2', 'Un autre texte d\'accord'), undefined, 'le changement de texte redemande l\'accord');
  assert.equal(M.accordActif([accord1], 'k1', 'c-1'), accord1, 'sans version connue, l\'accord actif suffit');

  const a1 = { ...oui(element('a', 't1')), versionId: 'v1', versionNumero: 1, accordId: accord1.id };
  const a2 = { ...oui(element('b', 't2')), versionId: 'v2', versionNumero: 2, accordId: accord2.id };
  const lignes = M.lignesExport({ ...campagne, versionId: 'v2', versionNumero: 2, versionApplicable: v2 }, [a1, a2], [accord1, accord2], [v1, v2]);
  assert.deepEqual(lignes.map((l) => [l.enregistrement_id, l.regles_version, l.regles_version_id, l.texte, l.langue, l.texte_relu]), [
    ['a', 1, 'v1', 'un', 'fon', 'non'],
    ['b', 2, 'v2', 'DEUX', 'fr', 'oui'],
  ]);
  const fichiers = await M.preparerExport({ campagne, elements: [a1, a2], accords: [accord1, accord2], versions: [v1, v2] },
    async () => new Uint8Array([1, 2, 3]), T);
  const manifeste = JSON.parse(new TextDecoder().decode(fichiers[0].octets));
  assert.deepEqual(manifeste.enregistrements.map((l) => l.regles_version), [1, 2]);
  assert.deepEqual(manifeste.regles_versions.map((v) => [v.numero, v.prix, v.motif]), [[1, 100, 'initiale'], [2, 200, 'nouveau tarif']]);
});

test('l\'historique nomme les actions sensibles et résume chaque événement', () => {
  assert.equal(M.libelleActionAudit('invitation.creee'), 'Invitation créée');
  assert.equal(M.libelleActionAudit('export.effectue'), 'Export effectué');
  assert.equal(M.libelleActionAudit('action.inconnue'), 'action.inconnue', 'une action nouvelle reste lisible');
  assert.equal(M.resumeAudit({ action: 'invitation.creee', details: { role: 'reviewer', places: 1 } }), 'Reviewer, 1 place');
  assert.equal(M.resumeAudit({ action: 'invitation.creee', details: { role: 'contributeur', places: 100 } }), 'Contributeur, 100 places');
  assert.equal(M.resumeAudit({ action: 'compte.inscription', details: { role: 'reviewer', parInvitation: true } }), 'Reviewer, par invitation');
  assert.equal(M.resumeAudit({ action: 'membre.desactive', details: { nom: 'Kofi', role: 'reviewer' } }), 'Kofi (Reviewer)');
  assert.equal(M.resumeAudit({ action: 'membre.role_modifie', details: { nom: 'Kofi', de: 'contributeur', vers: 'reviewer' } }), 'Kofi : Contributeur → Reviewer');
  assert.equal(M.resumeAudit({ action: 'campagne.etat', details: { campagne: 'Essai', de: 'paused', vers: 'open' } }), 'Essai · En pause → Ouverte');
  assert.equal(M.resumeAudit({ action: 'affectation.creee', details: { campagne: 'Essai', reviewer: 'Kofi', nombre: 2 } }), 'Essai · Kofi · 2 voix');
  assert.equal(M.resumeAudit({ action: 'decision.prise', details: { campagne: 'Essai', resultat: 'a_corriger' } }), 'Essai · À corriger');
  assert.equal(M.resumeAudit({ action: 'export.effectue', details: { campagne: 'Essai', enregistrements: 2 } }), 'Essai · 2 enregistrements');
  assert.equal(M.resumeAudit({ action: 'action.inconnue', details: { campagne: 'Essai' } }), '');
  assert.equal(M.libelleRole('responsable'), 'Responsable');
  assert.equal(M.libelleActionAudit('reglement.enregistre'), 'Règlement noté');
  assert.equal(M.resumeAudit({ action: 'lot.cree', details: { moyen: 'Mobile Money', devise: 'XOF', elements: 100 } }), 'Mobile Money · XOF · 100 sommes dues');
  assert.equal(M.resumeAudit({ action: 'reglement.enregistre', details: { montant: 150, devise: 'XOF', moyen: 'Mobile Money' } }), '150 XOF · Mobile Money');
  assert.equal(M.resumeAudit({ action: 'tentative.enregistree', details: { montant: 150, devise: 'XOF', resultat: 'inconnu' } }), '150 XOF · Résultat inconnu');
});

test('les sommes dues, lots et règlements suivent les règles de paiement', () => {
  assert.equal(M.libelleStatutSommeDue('du'), 'À payer');
  assert.equal(M.libelleStatutLot('partiellement_termine'), 'Partiellement terminé');
  assert.equal(M.libelleStatutItemLot('en_attente'), 'En attente');
  assert.equal(M.libelleStatutTentative('inconnu'), 'Résultat inconnu');
  assert.equal(M.lotActif({ statut: 'ouvert' }), true);
  assert.equal(M.lotActif({ statut: 'termine' }), false);
  assert.deepEqual(M.verifierLot({ moyen: 'Mobile Money', devise: 'XOF', sommes: [{ statut: 'du', devise: 'XOF' }] }), { moyen: 'Mobile Money', devise: 'XOF' });
  assert.throws(() => M.verifierLot({ moyen: ' ', devise: 'XOF', sommes: [{ statut: 'du', devise: 'XOF' }] }), /moyen/);
  assert.throws(() => M.verifierLot({ moyen: 'M', devise: 'XOF', sommes: [] }), /Aucune/);
  assert.throws(() => M.verifierLot({ moyen: 'M', devise: 'XOF', sommes: [{ statut: 'du', devise: 'USD' }] }), /devise/);
  assert.throws(() => M.verifierLot({ moyen: 'M', devise: 'XOF', sommes: [{ statut: 'en_lot', devise: 'XOF' }] }), /déjà/);

  const tentative = { id: 't1', itemId: 'i1', numero: 1, resultat: 'inconnu' };
  const rapprochement = { id: 'r1', tentativeId: 't1', resultat: 'reussi' };
  assert.equal(M.resultatTentative(tentative, []), 'inconnu');
  assert.equal(M.resultatTentative(tentative, [rapprochement]), 'reussi');
  assert.ok(M.tentativeEnAttente([tentative], []));
  assert.equal(M.tentativeEnAttente([tentative], [rapprochement]), null);
  assert.equal(M.derniereTentative('i1', [tentative, { ...tentative, id: 't2', numero: 2, resultat: 'echoue' }], [rapprochement]).resultatEffectif, 'echoue');

  const somme = { id: 's1', montant: 150, statut: 'regle' };
  const regs = [{ id: 'r1', sommeDueId: 's1', montantRegle: 150 }];
  assert.equal(M.montantRegle('s1', regs, [{ reglementId: 'r1', montant: 50 }]), 100);
  assert.equal(M.resteAPayer(somme, regs, [{ reglementId: 'r1', montant: 50 }]), 50);
  assert.equal(M.resteAPayer({ ...somme, statut: 'annule' }, regs, []), 0);
});

test('la politique de revue et le délai de recours sont réglables par campagne', () => {
  const c = M.creerCampagne({ titre: 'Double', langue: 'fon', prix: '100', phrases: 'Un', textesRelus: false, reviewersRequis: 2, delaiRecoursJours: 30 }, { id: 'k2', maintenant: T });
  assert.equal(c.reviewersRequis, 2);
  assert.equal(c.delaiRecoursJours, 30);
  assert.equal(M.creerCampagne({ titre: 'Simple', langue: 'fon', prix: '100', phrases: 'Un', textesRelus: false }, { id: 'k3', maintenant: T }).reviewersRequis, 1);
  assert.throws(() => M.creerCampagne({ titre: 'X', langue: 'fon', prix: '100', phrases: 'Un', textesRelus: false, reviewersRequis: 3 }, { id: 'k4', maintenant: T }), /1 ou 2/);
  assert.throws(() => M.verifierDelaiRecoursJours(31), /entre 1 et 30/);
  assert.equal(M.verifierDelaiRecoursJours(14), 14);
  assert.equal(M.libelleTour('tie_breaker'), 'Troisième avis');
  assert.equal(M.libelleAffectation('recused'), 'Récusé');
});

test('le délai de recours : 14 jours, 30 au plus, exception de découverte plafonnée à 60 jours', () => {
  const decision = '2026-01-01T00:00:00.000Z';
  const jour = 24 * 3600 * 1000;
  const limite = (options) => new Date(M.calculerDelaiRecours({ decisionLe: decision, ...options })).getTime();
  assert.equal(limite({}), Date.parse(decision) + 14 * jour);
  assert.equal(limite({ jours: 30 }), Date.parse(decision) + 30 * jour);
  assert.equal(limite({ jours: 99 }), Date.parse(decision) + 30 * jour);
  // Un élément nouveau découvert le 20e jour ouvre 14 jours de plus.
  assert.equal(limite({ typeMotif: 'element_nouveau', decouvertLe: '2026-01-21T00:00:00.000Z' }), Date.parse(decision) + 34 * jour);
  // Un conflit découvert après 60 jours ne repousse jamais le plafond.
  assert.equal(limite({ typeMotif: 'conflit_interets', decouvertLe: '2026-03-15T00:00:00.000Z' }), Date.parse(decision) + 60 * jour);
  // Sans date fournie, la découverte est réputée au dépôt (maintenant).
  assert.equal(limite({ typeMotif: 'conflit_interets', maintenant: Date.parse('2026-01-10T00:00:00.000Z') }), Date.parse(decision) + 23 * jour);
  const recours = { delaiLe: '2026-01-15T00:00:00.000Z' };
  assert.equal(M.recoursDansLeDelai(recours, Date.parse('2026-01-14T00:00:00.000Z')), true);
  assert.equal(M.recoursDansLeDelai(recours, Date.parse('2026-01-16T00:00:00.000Z')), false);
});

test('un seul recours par décision et une somme suspendue sort de l\'export', () => {
  const e = oui(element('a'));
  const avecDecision = { ...e, decision: { resultat: 'accepte', motif: '', le: T, revisionId: 'r1', decisionId: 12 } };
  assert.equal(M.peutContesterDecision(avecDecision, [], Date.parse(T)), true);
  assert.equal(M.peutContesterDecision(avecDecision, [{ elementId: 'a', decisionId: 12 }], Date.parse(T)), false);
  assert.equal(M.peutContesterDecision({ ...avecDecision, decision: { ...avecDecision.decision, tour: 'appel' } }, [], Date.parse(T)), false);
  assert.equal(M.peutContesterDecision({ ...avecDecision, suspendu: true }, [], Date.parse(T)), true);
  assert.equal(M.peutContesterDecision({ ...avecDecision, retireLe: T }, [], Date.parse(T)), false);
  assert.equal(M.peutContesterDecision({ ...avecDecision, effaceLe: T }, [], Date.parse(T)), false);
  assert.equal(M.exportables(campagne, [avecDecision]).length, 1);
  assert.equal(M.exportables(campagne, [{ ...avecDecision, suspendu: true }]).length, 0);
  assert.equal(M.libelleStatutSommeDue('suspendu'), 'Suspendue par un recours');
  assert.equal(M.libelleResultatRecours('infirme'), 'Infirmée');
  assert.equal(M.resumeAudit({ action: 'recours.depose', details: { campagne: 'Essai', motifType: 'element_nouveau' } }), 'Essai · Élément nouveau et pertinent');
});

test('un avis garde le texte et la page, et la personne voit ce qui part avec son texte', () => {
  assert.deepEqual(M.verifierAvis({ texte: '  Très clair, merci.  ', page: 'Studio' }), { texte: 'Très clair, merci.', page: 'studio' });
  assert.deepEqual(M.verifierAvis({ texte: 'Un avis', page: 'avis' }), { texte: 'Un avis', page: 'avis' });
  assert.throws(() => M.verifierAvis({ texte: '   ', page: 'compte' }), /Écrivez votre avis/);
  assert.throws(() => M.verifierAvis({ texte: 'x'.repeat(M.AVIS_TEXTE_MAX + 1), page: 'compte' }), /dépasse/);
  assert.throws(() => M.verifierAvis({ texte: 'Un avis', page: 'inconnue' }), /page/);
  const infos = M.infosAvis({ page: 'compte', role: 'reviewer', navigateur: 'NavigateurTest/1.0' });
  assert.deepEqual(infos.map((i) => i.libelle), ['Votre texte', 'La page', 'Votre rôle', 'Votre navigateur']);
  assert.deepEqual(infos.map((i) => i.valeur), ['Le message écrit ci-dessus', 'Compte', 'Reviewer', 'NavigateurTest/1.0']);
  assert.equal(M.libellePageAvis('studio'), 'Studio');
  assert.equal(M.libellePageAvis('inconnue'), 'inconnue');
  assert.equal(M.libelleActionAudit('avis.envoye'), 'Avis envoyé');
  assert.equal(M.libelleActionAudit('avis.traite'), 'Avis traité');
  assert.equal(M.resumeAudit({ action: 'avis.envoye', details: { page: 'studio', role: 'contributeur' } }), 'Studio · Contributeur');
});

test('une voix est signalée tant qu\'il lui manque un reviewer', () => {
  const voix = [{ statut: 'envoye', revisionId: 'a' }, { statut: 'envoye', revisionId: 'b' }, { statut: 'accepte', revisionId: 'c' }];
  const affectations = [{ revisionId: 'a', tour: 'initial', etat: 'assigned' }, { revisionId: 'b', tour: 'initial', etat: 'recused' }];
  assert.equal(M.voixSansReviewer(voix, affectations), 1);
  assert.equal(M.voixSansReviewer(voix, affectations, 2), 2);
  assert.equal(M.voixSansReviewer([{ ...voix[1], retireLe: 'hier' }], []), 0);
});
