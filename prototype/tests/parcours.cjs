// Parcours complet dans un vrai navigateur, au format téléphone, avec un faux micro.
// Demande Playwright et Chromium : ils ne sont pas des dépendances du prototype.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

(async () => {
  const dossier = process.env.CAPTURES || mkdtempSync(join(tmpdir(), 'orqelya-'));
  const serveur = spawn(process.execPath, [join(__dirname, '..', 'serve.js')], { env: { ...process.env, PORT: '4199' } });
  await new Promise((ok) => { serveur.stdout.once('data', ok); });
  const navigateur = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const contexte = await navigateur.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'], acceptDownloads: true });
    const page = await contexte.newPage();
    page.setDefaultTimeout(8000);
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    const bouton = (name) => page.getByRole('button', { name, exact: true });
    const capture = (nom) => page.screenshot({ path: join(dossier, `${nom}.png`) });
    const aller = (vue) => page.locator(`nav a[href="#${vue}"]`).click();
    await page.goto('http://localhost:4199/');

    await page.locator('#nouvelle summary').click();
    await page.fill('#fTitre', '<img src=x onerror=alert(1)> Essai');
    await page.fill('#fPrix', '150');
    await page.fill('#fPhrases', 'Phrase un | Première\nPhrase deux');
    await page.reload();
    assert.equal(await page.inputValue('#fPrix'), '150', 'le brouillon survit au rechargement');
    await bouton('Créer la campagne').click();
    await page.getByRole('heading', { name: /Essai/ }).waitFor();
    assert.equal(await page.locator('main img').count(), 0, 'un titre n\'est jamais interprété comme du HTML');

    await aller('contributeur');
    await page.fill('#nomContributeur', 'Ada');
    await bouton('Continuer').click();
    assert.ok(await bouton('Commencer').isDisabled(), 'pas d\'enregistrement sans accord');
    await capture('1-accord');
    await page.check('#accordCoche');
    await bouton('Commencer').click();
    await capture('2-phrase');
    const parler = async () => {
      await page.click('#demarrer');
      await page.locator('#arreter').waitFor();
      await page.waitForTimeout(1500);
      await capture('3-enregistrement');
      await page.click('#arreter');
      await page.click('#envoyer');
    };
    await parler();
    await page.getByText('2 sur 2').waitFor();
    await parler();
    await page.getByText('Tout est envoyé').waitFor();

    // Un deuxième onglet voit les mêmes données.
    const autre = await contexte.newPage();
    await autre.goto('http://localhost:4199/#reviewer');
    await autre.getByRole('heading', { name: '2 à vérifier' }).waitFor();
    await autre.close();

    await aller('reviewer');
    assert.ok(await page.locator('#accepter').isDisabled(), 'il faut écouter avant de décider');
    const ecouter = async () => { await page.click('#ecouter'); await page.locator('#accepter:not([disabled])').waitFor(); };
    await ecouter();
    await capture('4-revue');
    await page.click('#accepter');
    await page.getByRole('heading', { name: '1 à vérifier' }).waitFor();
    await ecouter();
    await page.click('#rejeter');
    await bouton('Bruit de fond').click();
    await page.getByRole('heading', { name: 'Rien à vérifier' }).waitFor();

    await aller('contributeur');
    await page.locator('#demarrer').waitFor(); // la phrase rejetée est de nouveau proposée
    await page.locator('#contributeur').getByText('Rejeté : Bruit de fond').waitFor();
    await page.click('#signal');
    await page.click('#envoyer');
    await page.getByText('Tout est envoyé').waitFor();
    await aller('reviewer');
    await page.getByText('Signal de test, pas une voix').waitFor();
    await ecouter();
    await page.click('#accepter');
    await page.getByRole('heading', { name: 'Rien à vérifier' }).waitFor();

    await aller('responsable');
    await page.locator('#responsable .chiffres .du b', { hasText: /^300 FCFA$/ }).waitFor();
    await capture('5-responsable');
    for (const width of [360, 1100]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `pas de débordement à ${width}px`);
    }
    await capture('6-ordinateur');
    const attente = page.waitForEvent('download');
    await bouton('Exporter le jeu de données (2)').click();
    const zip = join(dossier, 'export.zip');
    await (await attente).saveAs(zip);
    const controle = `import zipfile,json,hashlib,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
m=json.loads(z.read('manifeste.json')); ids={a['id'] for a in m['accords']}
for e in m['enregistrements']:
    assert hashlib.sha256(z.read(e['fichier'])).hexdigest()==e['sha256'] and e['accord_id'] in ids
assert 'Ada' not in z.read('manifeste.json').decode()+z.read('metadonnees.csv').decode()
print(len(m['enregistrements']), sorted(e['source'] for e in m['enregistrements']), z.namelist())`;
    console.log('Export :', execFileSync('python3', ['-I', '-c', controle, zip]).toString().trim());

    await page.click('#effacer');
    await page.click('#effacer');
    await page.locator('#exemple').click();
    await page.getByText('Phrases non relues par un locuteur').waitFor();
    assert.deepEqual(erreurs, []);
    console.log('Parcours complet : OK. Captures dans', dossier);
  } finally { await navigateur.close(); serveur.kill(); }
})().catch((e) => { console.error(e); process.exit(1); });
