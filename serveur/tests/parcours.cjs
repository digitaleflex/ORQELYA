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
const TITRE_ACCUEIL = 'Pour que la technologie comprenne nos langues.';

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
  const remplir = async (page, nom) => {
    if (nom) await page.fill('#nom', nom);
    await page.fill('#motDePasse', MOT_DE_PASSE);
  };
  const inscrire = async (page, lien, nom, courriel) => {
    if (lien) await page.goto(lien);
    await page.fill('#courriel', courriel);
    await remplir(page, nom);
    await page.locator('form button[type=submit]').click();
    await page.locator('#coque').waitFor();
  };
  const aller = (page, nom) => page.locator('#coque nav').getByRole('link', { name: nom }).click();
  const compteurs = { chef: 0, ada: 0, kofi: 0, visite: 0 };
  // Chaque page est photographiée en largeur téléphone et ordinateur, et ne doit jamais défiler de côté.
  const capture = async (page, qui, nom) => {
    const avant = page.viewportSize();
    const rang = String(++compteurs[qui]).padStart(2, '0');
    for (const [suffixe, taille] of [['tel', { width: 360, height: 780 }], ['ordi', { width: 1280, height: 860 }]]) {
      await page.setViewportSize(taille);
      const trop = await page.evaluate(() => (document.documentElement.scrollWidth > innerWidth ? [...document.querySelectorAll('#page *, #coque *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.outerHTML.slice(0, 90)) : null));
      assert.equal(trop, null, `débordement : ${qui} ${nom} ${suffixe} ${trop}`);
      if (process.env.CAPTURES) await page.screenshot({ path: join(dossier, `${qui}-${rang}-${nom}-${suffixe}.png`), fullPage: true });
    }
    await page.setViewportSize(avant);
  };
  // L'accueil dans chacun de ses états : seule la réponse de /api/reglages change.
  const essayerAccueil = async (page) => {
    const appels = [];
    const noter = (r) => r.url().includes('/api/') && appels.push(r.url());
    const ouvrirAccueil = async (reglages) => {
      await page.unroute('**/api/reglages');
      await page.route('**/api/reglages', (r) => (reglages ? r.fulfill({ json: reglages }) : r.abort()));
      await page.goto('about:blank');
      await page.goto(adresse);
      await page.getByRole('heading', { name: TITRE_ACCUEIL }).waitFor();
    };
    const lien = (nom) => page.locator('#page').getByRole('link', { name: nom, exact: true });
    const obtenir = page.getByRole('button', { name: 'Obtenir des voix' });

    await ouvrirAccueil({ inscriptionOuverte: true, contact: 'equipe@exemple.test' });
    assert.equal(await lien('Prêter ma voix').count(), 3);
    assert.equal(await lien('equipe@exemple.test').getAttribute('href'), 'mailto:equipe@exemple.test');
    page.on('request', noter);
    for (const [bouton, suite] of [['Terminer', 'Réécoutez-vous.'], ['Envoyer ma voix', 'Une personne va vous écouter.'], ['Revoir la démonstration', 'La phrase à lire s\'affiche ici.']]) {
      await page.getByRole('button', { name: bouton }).press('Enter');
      await page.getByRole('status').getByText(suite).waitFor();
    }
    assert.deepEqual(appels, [], 'la démonstration n\'appelle pas le serveur');
    page.off('request', noter);

    const etapes = page.getByRole('list', { name: 'Une voix, de la phrase à la donnée' });
    const fleche = (nom) => page.locator('.trajet').getByRole('button', { name: nom });
    assert.ok(await fleche('Précédent').isDisabled());
    await fleche('Suivant').click({ clickCount: 2 }); // deux appuis rapides avancent de deux panneaux
    await fleche('Suivant').press('Enter');
    await page.locator('.trajet [aria-label=Suivant][aria-disabled=true]:focus').waitFor();
    assert.ok(await etapes.evaluate((l) => l.scrollLeft + l.clientWidth >= l.scrollWidth - 2), 'dernier panneau atteint');
    await etapes.press('ArrowLeft');
    await page.locator('.trajet [aria-label=Suivant][aria-disabled=false]').waitFor();

    const avant = page.url();
    await obtenir.click();
    await page.locator('li:focus', { hasText: 'Vous avez besoin de voix' }).waitFor();
    assert.equal(page.url(), avant);

    await ouvrirAccueil({ inscriptionOuverte: false, contact: '+229 01 00 00 00 00' });
    await page.getByText('Les comptes se créent sur invitation pour le moment.').waitFor();
    assert.equal(await lien('Prêter ma voix').count(), 0);
    assert.equal(await page.locator('a[href^="mailto:"]').count(), 0, 'un numéro reste un texte');

    await ouvrirAccueil({ inscriptionOuverte: true, contact: null });
    await page.getByText('Nous préparons notre adresse de contact.').waitFor();
    assert.equal(await obtenir.count(), 0);

    await ouvrirAccueil(null);
    await page.getByRole('alert').getByText('ORQELYA ne répond pas').waitFor();
    assert.equal(await page.locator('a[href="#inscription"], a[href="#connexion"]').count(), 0);
    await page.unroute('**/api/reglages');
    await page.getByRole('button', { name: 'Réessayer' }).click();
    await lien('Se connecter').first().waitFor();
    assert.equal(await page.getByRole('alert').count(), 0);
  };
  try {
    // Pages publiques.
    const visite = await ouvrir();
    await visite.goto(adresse);
    await visite.getByRole('heading', { name: TITRE_ACCUEIL }).waitFor();
    await capture(visite, 'visite', 'accueil');
    await essayerAccueil(visite);
    await visite.goto(adresse);
    await visite.locator('.entete').getByRole('link', { name: 'Se connecter' }).click();
    await visite.fill('#courriel', 'inconnu@exemple.test');
    await remplir(visite);
    await visite.getByRole('button', { name: 'Se connecter' }).click();
    await visite.getByRole('alert').getByText('ne correspond pas').waitFor();
    await capture(visite, 'visite', 'connexion');
    await visite.getByRole('link', { name: 'Mot de passe oublié' }).click();
    await visite.getByText('mot de passe provisoire').waitFor();
    await capture(visite, 'visite', 'oublie');
    await visite.goto(`${adresse}/#nimporte`);
    await visite.getByRole('heading', { name: 'Cette page n\'existe pas' }).waitFor();
    await visite.goto(`${adresse}/#gains`);
    await visite.getByRole('heading', { name: 'Bon retour' }).waitFor();

    // Responsable : première campagne. L'accord doit être complété.
    const chef = await ouvrir({ viewport: { width: 1280, height: 860 } });
    await inscrire(chef, `${adresse}/#invitation=${CODE}`, 'Awa', 'awa@exemple.test');
    await chef.getByRole('heading', { name: 'Lancez votre première campagne' }).waitFor();
    await capture(chef, 'chef', 'vide');
    await chef.click('#ouvrir');
    await chef.fill('#fTitre', 'Essai réel');
    await chef.fill('#fDescription', 'Deux phrases pour essayer.');
    await chef.fill('#fPhrases', 'Phrase un | Première\nPhrase deux');
    await chef.locator('#nbPhrases', { hasText: '2 phrases' }).waitFor();
    const creer = chef.getByRole('button', { name: 'Créer la campagne' });
    await creer.click();
    await chef.locator('#erreur', { hasText: 'crochets' }).waitFor();
    await capture(chef, 'chef', 'creation');
    await chef.reload(); // le brouillon est gardé
    assert.equal(await chef.inputValue('#fTitre'), 'Essai réel');
    const accord = await chef.inputValue('#fAccord');
    await chef.fill('#fAccord', accord.replace('[nom de l\'organisation]', 'l\'association Exemple').replace('[usage prévu]', 'des essais').replace('[contact]', 'essai@exemple.test'));
    await creer.click();
    await chef.getByRole('heading', { name: 'Essai réel' }).waitFor();
    // La campagne est créée en brouillon : la configurer puis l'ouvrir.
    await chef.getByRole('button', { name: 'Marquer comme configurée' }).click();
    await chef.getByRole('button', { name: 'Ouvrir la campagne' }).click();
    await chef.locator('#etatCampagne', { hasText: 'Ouverte' }).waitFor();

    // Invitations.
    await aller(chef, 'Équipe');
    const inviter = async (role) => {
      await chef.check(`#role-${role}`);
      await chef.click('#inviter');
      return chef.locator('#aTransmettre').textContent();
    };
    const lienReviewer = await inviter('reviewer');
    const lienContributeur = await inviter('contributeur');
    assert.notEqual(lienReviewer, lienContributeur);
    await capture(chef, 'chef', 'equipe');

    // Contributeur : l'accord, puis le studio.
    const ada = await ouvrir();
    await ada.goto(lienContributeur);
    await ada.getByText('Awa vous invite').waitFor();
    await capture(ada, 'ada', 'invitation');
    if (SANS_CONSERVATION) { // compte créé sans invitation
      await ada.goto('about:blank');
      await ada.goto(`${adresse}/#inscription`);
      await ada.locator('#nom').waitFor();
      await capture(ada, 'ada', 'inscription');
      await inscrire(ada, null, 'Ada', 'ada@exemple.test');
    } else await inscrire(ada, null, 'Ada', 'ada@exemple.test');
    await ada.getByRole('heading', { name: 'Bonjour Ada' }).waitFor();
    await capture(ada, 'ada', 'campagnes');
    await ada.getByRole('link', { name: 'Découvrir' }).click();
    await ada.getByText('association Exemple').waitFor();
    assert.ok(await ada.getByRole('button', { name: 'Commencer à lire' }).isDisabled(), 'rien sans accord');
    assert.equal(await ada.isChecked('#accordCoche'), false);
    await capture(ada, 'ada', 'accord');
    await ada.check('#accordCoche');
    await ada.getByRole('button', { name: 'Commencer à lire' }).click();
    await ada.locator('#demarrer').waitFor();
    await capture(ada, 'ada', 'studio-pret');
    const parler = async (page, photo) => {
      await page.click('#demarrer');
      await page.locator('#arreter').waitFor();
      await page.waitForTimeout(1300);
      if (photo) await capture(page, 'ada', 'studio-micro');
      await page.click('#arreter');
      await page.locator('#envoyer').waitFor();
    };
    await parler(ada, true);
    await ada.click('#reecouter');
    await capture(ada, 'ada', 'studio-reecoute');
    // Coupure de réseau pendant l'envoi : la prise reste là et repart seule au retour du réseau.
    await ada.context().setOffline(true);
    await ada.click('#envoyer');
    await ada.getByRole('heading', { name: 'Pas de connexion' }).waitFor();
    await capture(ada, 'ada', 'studio-hors-ligne');
    await ada.context().setOffline(false);
    await ada.getByText('2 sur 2').waitFor();
    await parler(ada);
    await ada.click('#envoyer');
    await ada.getByText('Tout est envoyé, merci Ada').waitFor();
    await capture(ada, 'ada', 'studio-fini');

    if (MISE_A_JOUR && !SANS_CONSERVATION) { execSync(MISE_A_JOUR, { stdio: 'inherit' }); console.log('Version remplacée.'); }

    // Reviewer : une voix rejetée au clavier, une acceptée ; une décision annulée puis reprise.
    const kofi = await ouvrir();
    await kofi.goto(lienReviewer);
    await kofi.getByRole('heading', { name: 'Bienvenue dans l\'équipe' }).waitFor();
    await capture(kofi, 'kofi', 'invitation');
    await inscrire(kofi, null, 'Kofi', 'kofi@exemple.test');
    // Les deux voix envoyées avant son arrivée lui sont affectées toutes seules.
    await kofi.getByRole('heading', { name: '2 voix à écouter' }).waitFor();
    assert.equal(await kofi.getByText('Ada').count(), 0, 'le reviewer ne voit pas le nom');
    await capture(kofi, 'kofi', 'file');
    await kofi.click('#commencer');
    assert.ok(await kofi.locator('#accepter').isDisabled(), 'décision bloquée avant l\'écoute');
    await kofi.keyboard.press('a');
    await kofi.getByText('2 restantes').waitFor();
    await capture(kofi, 'kofi', 'ecoute');
    await kofi.keyboard.press(' ');
    await kofi.locator('#rejeter:not([disabled])').waitFor();
    await kofi.keyboard.press('r');
    await kofi.locator('#motif-0').waitFor();
    await capture(kofi, 'kofi', 'motifs');
    await kofi.click('#motif-0');
    const accepter = async () => { await kofi.click('#ecouter'); await kofi.locator('#accepter:not([disabled])').click(); };
    await kofi.getByText('1 restante').waitFor();
    await accepter();
    await kofi.getByRole('heading', { name: 'Tout est vérifié' }).waitFor();
    await aller(kofi, 'Décisions');
    await kofi.getByRole('heading', { name: 'Mes décisions' }).waitFor();
    await capture(kofi, 'kofi', 'decisions');

    // La voix rejetée est refaite par le contributeur, puis acceptée.
    await ada.goto(`${adresse}/#mes-voix`);
    await ada.reload();
    await ada.getByRole('heading', { name: 'Une voix à refaire' }).waitFor();
    await capture(ada, 'ada', 'mes-voix');
    await ada.getByRole('link', { name: 'Refaire' }).click();
    await parler(ada);
    await ada.click('#envoyer');
    await ada.getByText('Tout est envoyé').waitFor();
    await kofi.reload();
    await kofi.getByRole('button', { name: 'Annuler la décision' }).first().click();
    await aller(kofi, 'À vérifier');
    await kofi.getByRole('heading', { name: '2 voix à écouter' }).waitFor();
    await kofi.click('#commencer');
    await kofi.getByText('2 restantes').waitFor();
    await accepter();
    await kofi.getByText('1 restante').waitFor();
    await accepter();
    await kofi.getByRole('heading', { name: 'Tout est vérifié' }).waitFor();
    await ada.goto(`${adresse}/#gains`);
    await ada.reload();
    await ada.locator('#montant', { hasText: /^200/ }).waitFor();
    await capture(ada, 'ada', 'gains');

    if (MISE_A_JOUR && SANS_CONSERVATION) { execSync(MISE_A_JOUR, { stdio: 'inherit' }); await chef.waitForTimeout(2000); }
    // Vue d'ensemble, sommes et export.
    await chef.goto(`${adresse}/#apercu`);
    await chef.reload();
    await chef.getByRole('heading', { name: 'Bonjour Awa' }).waitFor();
    await capture(chef, 'chef', 'apercu');
    await aller(chef, 'Sommes dues');
    await chef.getByRole('cell', { name: '200 FCFA' }).first().waitFor();
    await capture(chef, 'chef', 'sommes');
    await aller(chef, 'Campagnes');
    await capture(chef, 'chef', 'campagnes');
    await chef.getByRole('link', { name: 'Essai réel' }).click();
    await chef.locator('#montant', { hasText: '200' }).waitFor();
    await capture(chef, 'chef', 'campagne');
    const attente = chef.waitForEvent('download');
    await chef.click('#exporter');
    const zip = join(dossier, 'export.zip');
    await (await attente).saveAs(zip);
    console.log('Export :', execFileSync('python3', ['-I', '-c', `import zipfile,json,hashlib,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
m=json.loads(z.read('manifeste.json')); assert 'avertissement' not in m
for e in m['enregistrements']: assert (not e['fichier'] and len(sys.argv)>2) or hashlib.sha256(z.read(e['fichier'])).hexdigest()==e['sha256']
assert 'Ada' not in z.read('manifeste.json').decode()
assert len(m['enregistrements'])==2
print(len(m['enregistrements']),'voix vérifiées')`, zip, ...(SANS_CONSERVATION ? ['court'] : [])]).toString().trim());

    // Compte : nouveau pseudonyme, puis retrait de l'accord en deux appuis.
    await ada.goto(`${adresse}/#compte`);
    await ada.fill('#pNom', 'Adama');
    await ada.getByRole('button', { name: 'Enregistrer' }).click();
    await ada.getByText('Profil enregistré.').waitFor();
    await capture(ada, 'ada', 'compte');
    await ada.getByRole('button', { name: 'Retirer mon accord pour Essai réel' }).click();
    await ada.getByRole('button', { name: 'Confirmer' }).click();
    await ada.getByText('Votre accord est retiré').waitFor();
    await ada.goto(`${adresse}/#campagnes`);
    await ada.getByRole('link', { name: 'Découvrir' }).click();
    await ada.getByText('200 FCFA vous restent dus').waitFor();
    await chef.reload();
    await chef.locator('#retraits').waitFor();
    assert.ok(await chef.locator('#exporter').isDisabled(), 'plus rien à exporter');
    await chef.locator('#montant', { hasText: '200' }).waitFor();
    await capture(chef, 'chef', 'retrait');

    // Équipe : nouveau mot de passe, désactivation, puis sortie et retour.
    await aller(chef, 'Équipe');
    await chef.getByRole('button', { name: 'Gérer le compte de Adama' }).click();
    await chef.getByRole('button', { name: 'Nouveau mot de passe' }).click();
    await chef.getByText('affiché une seule fois').waitFor();
    await chef.getByRole('button', { name: 'Gérer le compte de Kofi' }).click();
    await capture(chef, 'chef', 'membres');
    await chef.getByRole('button', { name: 'Désactiver' }).click();
    await chef.getByRole('button', { name: 'Confirmer la désactivation' }).click();
    await chef.getByText('Le compte de Kofi est désactivé.').waitFor();
    await chef.goto(`${adresse}/#compte`);
    await capture(chef, 'chef', 'compte');
    await chef.click('#sortir');
    await chef.getByRole('heading', { name: TITRE_ACCUEIL }).waitFor();
    await chef.goto(`${adresse}/#connexion`);
    await inscrire(chef, null, null, 'awa@exemple.test');
    await chef.getByRole('heading', { name: 'Bonjour Awa' }).waitFor();
    assert.deepEqual(erreurs, []);
    console.log('Parcours complet : OK. Captures dans', dossier);
  } catch (e) {
    for (const [i, c] of navigateur.contexts().entries()) await c.pages()[0]?.screenshot({ path: join(dossier, `echec-${i}.png`) }).catch(() => {});
    console.error('Captures dans', dossier);
    throw e;
  } finally { await navigateur.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
