import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/domaine.js';

const T = '2026-12-31T09:00:00.000Z';
const campagne = M.creerCampagne({ titre: 'Essai', langue: 'fon', prix: '100', phrases: 'un | one\ndeux', textesRelus: false }, { id: 'k1', maintenant: T });
const ada = { id: 'c-1', nom: 'Ada' };
const accord = M.creerAccord(campagne, ada, T);
const audio = { source: 'microphone', mime: 'audio/webm;codecs=opus', dureeMs: 1500, octets: 3, sha256: 'x', cretes: [0.5] };
const element = (id, tacheId = 't1') => M.creerElement({ campagne, tacheId, contributeur: ada, accord, audio }, { id, maintenant: T });
const oui = (e) => M.decider(e, { accepte: true }, T);
const non = (e) => M.decider(e, { accepte: false, motif: 'Bruit de fond' }, T);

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
test('la somme due ne compte que les éléments acceptés et suit une annulation', () => {
  const a = oui(element('a'));
  assert.deepEqual(M.sommesDues([a, non(element('b')), element('c', 't2')]), [{ contributeurId: 'c-1', nom: 'Ada', nombre: 1, total: 100 }]);
  assert.deepEqual(M.sommesDues([M.annulerDecision(a)]), []);
});
test('la couverture compte chaque phrase séparément', () => {
  const lignes = M.couverture(campagne, [oui(element('a')), non(element('b')), element('c', 't2')]);
  assert.deepEqual(lignes.map((l) => [l.id, l.accepte, l.rejete, l.envoye]), [['t1', 1, 1, 0], ['t2', 0, 0, 1]]);
});
test('une phrase rejetée peut être relue, une phrase envoyée non', () => {
  assert.deepEqual(M.tachesRestantes(campagne, [non(element('a')), element('b', 't2')], 'c-1').map((t) => t.id), ['t1']);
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
test('une voix retirée sort de l\'export, mais la somme acceptée reste due', () => {
  const retire = { ...oui(element('a')), retireLe: T };
  assert.deepEqual(M.exportables(campagne, [retire, oui(element('b', 't2'))]).map((e) => e.id), ['b']);
  assert.equal(M.compter([retire, { ...element('c'), retireLe: T }]).du, 100);
  assert.equal(M.compter([{ ...element('c'), retireLe: T }]).envoye, 0);
  assert.equal(M.accordActif([{ ...accord, retireLe: T }], 'k1', 'c-1'), undefined);
  assert.throws(() => M.creerElement({ campagne, tacheId: 't1', contributeur: ada, accord: { ...accord, retireLe: T }, audio }, { id: 'x', maintenant: T }), /obligatoire/);
});
