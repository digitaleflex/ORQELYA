// Parcours réel dans un navigateur, sur une installation VIDE de test : trois comptes, trois téléphones, faux micro.
//   URL=http://localhost:3000 CODE=<CODE_INSTALLATION> node serveur/tests/parcours.cjs
// Avec CONSERVER_VOIX=non et INSCRIPTION_OUVERTE=oui, ajouter SANS_CONSERVATION=1.
// MISE_A_JOUR : commande facultative qui remplace la version en cours, pour vérifier que rien n'est perdu.
const { chromium } = require('playwright');
const { execSync, execFileSync } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

const { URL: adresse = 'http://localhost:3000', CODE, MISE_A_JOUR, SANS_CONSERVATION } = process.env;
const MOT_DE_PASSE = 'mot-de-passe-de-test';

(async () => {
  const dossier = process.env.CAPTURES || mkdtempSync(join(tmpdir(), 'orqelya-reel-'));
  const navigateur = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const erreurs = [];
  const ouvrir = async (options = {}) => {
    const contexte = await navigateur.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, permissions: ['microphone'], acceptDownloads: true, ...options });
    const page = await contexte.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => /Content Security Policy/.test(m.text()) && erreurs.push(m.text()));
    return page;
  };
  const inscrire = async (page, lien, nom) => {
    if (lien) await page.goto(lien);
    await page.fill('#eNom', nom);
    await page.fill('#eCourriel', `${nom.toLowerCase()}@exemple.test`);
    await page.fill('#eMotDePasse', MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await page.locator('#compte').waitFor();
  };
  const sansDebordement = async (page, ou) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `débordement : ${ou}`);
  try {
    const chef = await ouvrir({ viewport: { width: 1200, height: 860 } });
    const capture = (page, nom) => page.screenshot({ path: join(dossier, `${nom}.png`) });
    await chef.goto(adresse);
    await chef.getByRole('heading', { name: 'Connexion' }).waitFor();
    await inscrire(chef, `${adresse}/#invitation=${CODE}`, 'Awa');
    assert.equal(await chef.getByText('fictives').isVisible(), false, 'aucune mention de démonstration');

    // Campagne : l'accord doit être complété.
    await chef.click('#ouvrir');
    await chef.fill('#fTitre', 'Essai réel');
    await chef.fill('#fPhrases', 'Phrase un | Première\nPhrase deux');
    const creer = chef.getByRole('button', { name: 'Créer la campagne' });
    await creer.click();
    await chef.locator('#erreurForm', { hasText: 'crochets' }).waitFor();
    await capture(chef, '1-campagne');
    const accord = await chef.inputValue('#fAccord');
    await chef.fill('#fAccord', accord.replace('[nom de l\'organisation]', 'l\'association Exemple').replace('[usage prévu]', 'des essais').replace('[contact]', 'essai@exemple.test'));
    await creer.click();
    await chef.getByRole('heading', { name: 'Essai réel' }).waitFor();

    // Invitations.
    await chef.click('#equipe');
    const inviter = async (role) => {
      const avant = await chef.locator('#aTransmettre').textContent({ timeout: 300 }).catch(() => '');
      await chef.selectOption('#iRole', role);
      await chef.click('#inviter');
      await chef.waitForFunction((a) => { const t = document.getElementById('aTransmettre')?.textContent; return t && t !== a; }, avant);
      return chef.locator('#aTransmettre').textContent();
    };
    const lienReviewer = await inviter('reviewer');
    const lienContributeur = await inviter('contributeur');
    await capture(chef, '2-equipe');
    await chef.click('#fermerEquipe');

    // Contributeur.
    const ada = await ouvrir();
    await ada.goto(lienContributeur);
    await ada.locator('#eNom').waitFor();
    await capture(ada, '3-inscription');
    if (SANS_CONSERVATION) { // compte créé sans invitation
      await ada.goto('about:blank');
      await ada.goto(adresse);
      await ada.click('#basculer');
      await inscrire(ada, null, 'Ada');
    } else await inscrire(ada, lienContributeur, 'Ada');
    assert.equal(await ada.locator('nav').isVisible(), false, 'un contributeur ne voit que son espace');
    await ada.getByText('association Exemple').waitFor();
    await capture(ada, '4-accord');
    await ada.check('#accordCoche');
    await ada.getByRole('button', { name: 'Commencer' }).click();
    assert.equal(await ada.locator('#signal').count(), 0, 'pas de signal de test en usage réel');
    const parler = async (page) => { await page.click('#demarrer'); await page.locator('#arreter').waitFor(); await page.waitForTimeout(1300); await page.click('#arreter'); await page.locator('#envoyer').waitFor(); };
    await parler(ada);
    // Coupure de réseau pendant l'envoi : l'enregistrement reste là et repart.
    await ada.context().setOffline(true);
    await ada.click('#envoyer');
    await ada.getByText('Pas de connexion').waitFor();
    await ada.context().setOffline(false);
    await ada.click('#envoyer');
    await ada.getByText('2 sur 2').waitFor();
    await parler(ada);
    await ada.click('#envoyer');
    await ada.getByText('Tout est envoyé').waitFor();
    await capture(ada, '5-envoye');
    await sansDebordement(ada, 'contributeur');

    if (MISE_A_JOUR && !SANS_CONSERVATION) { execSync(MISE_A_JOUR, { stdio: 'inherit' }); console.log('Version remplacée.'); }

    // Reviewer.
    const kofi = await ouvrir();
    await inscrire(kofi, lienReviewer, 'Kofi');
    await kofi.getByRole('heading', { name: '2 à vérifier' }).waitFor();
    assert.equal(await kofi.getByText('Ada').count(), 0, 'le reviewer ne voit pas le nom');
    for (const reste of ['1 à vérifier', 'Rien à vérifier']) {
      await kofi.click('#ecouter');
      await kofi.locator('#accepter:not([disabled])').waitFor();
      await kofi.click('#accepter');
      await kofi.getByRole('heading', { name: reste }).waitFor();
    }
    await sansDebordement(kofi, 'reviewer');
    await capture(kofi, '6-reviewer');

    if (MISE_A_JOUR && SANS_CONSERVATION) { execSync(MISE_A_JOUR, { stdio: 'inherit' }); await chef.waitForTimeout(2000); }
    // Export.
    await chef.reload();
    await chef.locator('#montant', { hasText: /^200FCFA$/ }).waitFor();
    await capture(chef, '7-responsable');
    const attente = chef.waitForEvent('download');
    await chef.click('#exporter');
    const zip = join(dossier, 'export.zip');
    await (await attente).saveAs(zip);
    console.log('Export :', execFileSync('python3', ['-I', '-c', `import zipfile,json,hashlib,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
m=json.loads(z.read('manifeste.json')); assert 'avertissement' not in m
for e in m['enregistrements']: assert (not e['fichier'] and len(sys.argv)>2) or hashlib.sha256(z.read(e['fichier'])).hexdigest()==e['sha256']
assert 'Ada' not in z.read('manifeste.json').decode()
print(len(m['enregistrements']),'voix vérifiées')`, zip, ...(SANS_CONSERVATION ? ['court'] : [])]).toString().trim());

    // Retrait de l'accord.
    await ada.reload();
    await ada.click('#retirer');
    await ada.click('#retirer');
    await ada.getByText('Accord retiré le').waitFor();
    await ada.getByText('200 FCFA vous restent dus').waitFor();
    await capture(ada, '8-retrait');
    await chef.reload();
    await chef.locator('#retraits').waitFor();
    assert.ok(await chef.locator('#exporter').isDisabled(), 'plus rien à exporter');
    await chef.locator('#montant', { hasText: /^200FCFA$/ }).waitFor();
    await chef.setViewportSize({ width: 390, height: 844 });
    await sansDebordement(chef, 'responsable');
    await capture(chef, '9-responsable-mobile');
    await chef.click('#equipe');
    await capture(chef, '10-equipe-mobile');
    await chef.click('#fermerEquipe');
    await chef.click('#sortir');
    await chef.getByRole('heading', { name: 'Connexion' }).waitFor();
    await chef.fill('#eCourriel', 'awa@exemple.test');
    await chef.fill('#eMotDePasse', MOT_DE_PASSE);
    await chef.getByRole('button', { name: 'Se connecter' }).click();
    await chef.getByRole('heading', { name: 'Essai réel' }).waitFor();
    assert.deepEqual(erreurs, []);
    console.log('Parcours réel complet : OK. Captures dans', dossier);
  } catch (e) {
    for (const [i, c] of navigateur.contexts().entries()) await c.pages()[0]?.screenshot({ path: join(dossier, `echec-${i}.png`) }).catch(() => {});
    console.error('Captures dans', dossier);
    throw e;
  } finally { await navigateur.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
