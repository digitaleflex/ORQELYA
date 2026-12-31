import * as M from './domaine.js';
import { ouvrirStockage, OCTETS_MAX } from './stockage.js';
import { enregistrer, microPossible, signalDeTest } from './audio.js';

const $ = (id) => document.getElementById(id);
const VUES = ['responsable', 'contributeur', 'reviewer'];
const NOMS_ETATS = { envoye: 'À vérifier', accepte: 'Accepté', rejete: 'Rejeté' };
const maintenant = () => new Date().toISOString();
const nouvelId = () => crypto.randomUUID();
const fcfa = (n) => `${n.toLocaleString('fr-FR')} FCFA`;
const secondes = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const parDate = (a, b) => (a.creeLe < b.creeLe ? -1 : 1);

/** Crée un élément. Les textes passent toujours par textContent, jamais par du HTML. */
function h(balise, props = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, v] of Object.entries(props)) {
    if (cle === 'clic') el.addEventListener('click', v);
    else if (cle in el && cle !== 'list') el[cle] = v;
    else el.setAttribute(cle, v);
  }
  el.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

const memoire = {
  lire(cle) { try { return JSON.parse(localStorage.getItem(`orqelya.${cle}`)); } catch { return null; } },
  garder(cle, v) { try { localStorage.setItem(`orqelya.${cle}`, JSON.stringify(v)); } catch { /* navigation privée */ } },
};

let stockage;
let donnees = null;
let moi = memoire.lire('contributeur');
let campagneChoisie = memoire.lire('campagne');
let prise = null; // { etat: 'attente' | 'enregistre' | 'pret' | 'envoi', cle, audio, session }
let ecoute = null; // enregistrement en cours de revue : { id, entendu, rejet }
let minuterie;

function dire(texte) {
  $('message').textContent = texte;
  $('message').hidden = false;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { $('message').hidden = true; }, 6000);
}
/** Lance une action et montre l'erreur au lieu de la cacher. */
async function essayer(action) {
  try { await action(); } catch (e) { console.error(e); dire(e?.message || 'L\'action a échoué. Réessayez.'); }
}

// ---------- Lecture audio ----------
const lecteur = new Audio();
let urlLecture = null;
function jouer(octets, mime, surFin = () => {}) {
  if (urlLecture) URL.revokeObjectURL(urlLecture);
  urlLecture = URL.createObjectURL(new Blob([octets], { type: mime }));
  lecteur.onended = surFin;
  lecteur.src = urlLecture;
  return lecteur.play();
}
const onde = (cretes) => h('div', { className: 'onde', 'aria-hidden': 'true' },
  (cretes?.length ? cretes : Array(40).fill(0.1)).map((c) => h('i', { style: `height:${Math.max(4, Math.min(100, c * 110))}%` })));

// ---------- Responsable ----------
function vueResponsable() {
  const { campagnes, elements, accords } = donnees;
  $('zoneEffacer').hidden = !campagnes.length;
  $('listeCampagnes').replaceChildren(...(campagnes.length ? [...campagnes].sort(parDate).reverse().map((c) => {
    const miens = elements.filter((e) => e.campagneId === c.id);
    const n = M.compter(miens);
    const dues = M.sommesDues(miens);
    return h('article', { className: 'campagne' },
      h('h2', {}, c.titre),
      h('p', { className: 'doux' }, `${c.langue} · ${c.taches.length} phrases · ${fcfa(c.prix)} par enregistrement accepté`),
      !c.textesRelus && h('span', { className: 'alerte' }, 'Phrases non relues par un locuteur'),
      h('div', { className: 'chiffres' },
        h('div', {}, h('b', {}, String(n.envoye)), h('small', {}, 'à vérifier')),
        h('div', {}, h('b', {}, String(n.accepte)), h('small', {}, 'acceptés')),
        h('div', {}, h('b', {}, String(n.rejete)), h('small', {}, 'rejetés')),
        h('div', { className: 'du' }, h('b', {}, fcfa(n.du)), h('small', {}, 'à payer aux contributeurs'))),
      dues.length > 0 && h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Contributeur'), h('th', {}, 'Acceptés'), h('th', {}, 'Somme due'))),
        h('tbody', {}, dues.map((d) => h('tr', {}, h('td', {}, d.nom), h('td', {}, String(d.nombre)), h('td', {}, fcfa(d.total)))))),
      h('button', {
        className: 'plein', disabled: !n.accepte,
        clic: (ev) => essayer(() => exporter(ev.target, c, miens, accords)),
      }, n.accepte ? `Exporter le jeu de données (${n.accepte})` : 'Rien à exporter pour l\'instant'));
  }) : [h('p', {}, 'Aucune campagne. Créez la vôtre ci-dessous, ou partez de l\'exemple.'),
    h('button', { className: 'plein', id: 'exemple', clic: () => essayer(chargerExemple) }, 'Charger la campagne d\'exemple')]));
}

// Phrases courantes écrites par l'IA. Elles restent marquées « non relues » partout, export compris.
const chargerExemple = () => stockage.ecrire('campagnes', M.creerCampagne({
  titre: 'Salutations en fon (exemple)', langue: 'fon', prix: 100, textesRelus: false,
  phrases: ['Kúɖó zǎnzǎn | Bonjour (le matin)', 'A fɔ́n gánjí à ? | As-tu bien dormi ?', 'Un ɖò gánjí | Je vais bien',
    'Awanu kaka | Merci beaucoup', 'Nyikɔ ce nyí Kofí | Je m\'appelle Kofi'].join('\n'),
}, { id: nouvelId(), maintenant: maintenant() }));

async function exporter(bouton, campagne, elements, accords) {
  bouton.disabled = true;
  try {
    const fichiers = await M.preparerExport({ campagne, elements, accords }, stockage.lireAudio, maintenant());
    const blob = new Blob([M.creerZip(fichiers)], { type: 'application/zip' });
    const slug = campagne.titre.normalize('NFD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
    const filename = `orqelya-${slug || 'export'}.zip`;
    if (window.claude?.use) {
      const telechargements = await window.claude.use('downloads');
      if (!telechargements) throw new Error('Le téléchargement n\'est pas possible ici. Ouvrez la page dans un navigateur.');
      try { await telechargements.save({ filename, data: blob }); } catch (e) {
        if (e.code !== 'declined') throw new Error('Le téléchargement a échoué. Ouvrez la page dans un navigateur sur ordinateur.');
        return;
      }
    } else {
      const lien = h('a', { href: URL.createObjectURL(blob), download: filename });
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
    }
    dire('Jeu de données exporté.');
  } finally { bouton.disabled = false; }
}

$('formCampagne').addEventListener('submit', (ev) => {
  ev.preventDefault();
  essayer(async () => {
    const campagne = M.creerCampagne({
      titre: $('fTitre').value, langue: $('fLangue').value, prix: $('fPrix').value,
      phrases: $('fPhrases').value, textesRelus: $('fRelus').checked,
    }, { id: nouvelId(), maintenant: maintenant() });
    await stockage.ecrire('campagnes', campagne);
    ev.target.reset();
    memoire.garder('brouillon', null);
    $('nouvelle').open = false;
    dire('Campagne créée.');
  });
});
// Le brouillon survit à un rechargement de la page.
const CHAMPS = ['fTitre', 'fLangue', 'fPrix', 'fPhrases'];
$('formCampagne').addEventListener('input', () => memoire.garder('brouillon',
  { ...Object.fromEntries(CHAMPS.map((c) => [c, $(c).value])), relus: $('fRelus').checked }));
const brouillon = memoire.lire('brouillon');
if (brouillon) {
  CHAMPS.forEach((c) => { $(c).value = brouillon[c] ?? ''; });
  $('fRelus').checked = Boolean(brouillon.relus);
  $('nouvelle').open = true;
}

let confirmation = null;
$('effacer').addEventListener('click', (ev) => essayer(async () => {
  const bouton = ev.target;
  if (!confirmation) {
    bouton.textContent = 'Appuyez encore pour tout effacer, voix comprises';
    confirmation = setTimeout(() => { confirmation = null; bouton.textContent = 'Effacer toutes les données de la démonstration'; }, 5000);
    return;
  }
  clearTimeout(confirmation);
  confirmation = null;
  bouton.disabled = true;
  bouton.textContent = 'Effacement…';
  try {
    const { campagnes, accords, elements } = donnees;
    for (const e of elements) { await stockage.supprimer('audios', e.id); await stockage.supprimer('elements', e.id); }
    for (const a of accords) await stockage.supprimer('accords', a.id);
    for (const c of campagnes) await stockage.supprimer('campagnes', c.id);
    dire('Toutes les données ont été effacées.');
  } finally { bouton.disabled = false; bouton.textContent = 'Effacer toutes les données de la démonstration'; }
}));

// ---------- Contributeur ----------
function vueContributeur() {
  const zone = $('contributeur');
  const { campagnes, elements, accords } = donnees;
  if (!campagnes.length) return zone.replaceChildren(h('h1', {}, 'Aucune campagne ouverte'), h('p', {}, 'Un responsable doit d\'abord créer une campagne.'));
  if (!moi) {
    if ($('formNom')) return undefined; // ne pas effacer ce que la personne écrit
    const champ = h('input', { id: 'nomContributeur', maxLength: 40, autocomplete: 'off' });
    return zone.replaceChildren(h('h1', {}, 'Prêter votre voix'), h('form', {
      id: 'formNom',
      onsubmit: (ev) => {
        ev.preventDefault();
        const nom = champ.value.trim();
        if (!nom) return dire('Écrivez un pseudonyme.');
        moi = { id: `c-${nouvelId().slice(0, 8)}`, nom };
        memoire.garder('contributeur', moi);
        return afficher();
      },
    }, h('label', { htmlFor: 'nomContributeur' }, 'Votre pseudonyme'), champ,
    h('p', { className: 'doux' }, 'N\'utilisez pas votre vrai nom dans cette démonstration.'),
    h('button', { className: 'plein' }, 'Continuer')));
  }
  const campagne = campagnes.find((c) => c.id === campagneChoisie) || [...campagnes].sort(parDate).at(-1);
  const accord = accords.find((a) => a.id === M.idAccord(campagne.id, moi.id));
  const miens = elements.filter((e) => e.campagneId === campagne.id && e.contributeurId === moi.id).sort(parDate).reverse();
  const tete = [
    campagnes.length > 1 && h('div', { className: 'rang', style: 'margin-bottom:16px' }, campagnes.map((c) => h('button', {
      className: c.id === campagne.id ? 'plein' : '', disabled: Boolean(prise),
      clic: () => { campagneChoisie = c.id; memoire.garder('campagne', c.id); afficher(); },
    }, c.titre))),
    h('h1', {}, campagne.titre)];
  const changer = h('button', {
    className: 'lien', disabled: Boolean(prise),
    clic: () => { moi = null; memoire.garder('contributeur', null); afficher(); },
  }, `Vous êtes ${moi.nom}. Changer de personne`);

  if (!accord) {
    const coche = h('input', { type: 'checkbox', id: 'accordCoche', onchange: () => { valider.disabled = !coche.checked; } });
    const valider = h('button', {
      className: 'plein', disabled: true,
      clic: () => essayer(() => stockage.ecrire('accords', M.creerAccord(campagne, moi, maintenant()))),
    }, 'Commencer');
    if ($('accordCoche') && zone.dataset.accord === campagne.id + moi.id) return undefined;
    zone.dataset.accord = campagne.id + moi.id;
    return zone.replaceChildren(...tete.filter(Boolean), h('p', {}, `Vous gagnez ${fcfa(campagne.prix)} (fictifs) pour chaque enregistrement accepté.`),
      h('h2', { style: 'margin:20px 0 10px' }, 'Votre accord'), h('p', { className: 'accord' }, M.texteAccord(campagne)),
      h('label', { className: 'case' }, coche, 'J\'ai lu ce texte et je suis d\'accord'), h('div', {}, valider), changer);
  }

  const restantes = M.tachesRestantes(campagne, elements, moi.id);
  const n = M.compter(miens);
  const tache = (prise && campagne.taches.find((t) => t.id === prise.tacheId)) || restantes[0];
  const faites = campagne.taches.length - restantes.length;
  zone.replaceChildren(...tete.filter(Boolean),
    tache ? sceneEnregistrement(campagne, accord, tache, faites) : h('div', { className: 'scene' },
      h('p', { className: 'phrase' }, 'Tout est envoyé'), h('p', {}, 'Un reviewer va écouter vos enregistrements.')),
    h('div', { className: 'chiffres' },
      h('div', {}, h('b', {}, String(n.envoye)), h('small', {}, 'à vérifier')),
      h('div', {}, h('b', {}, String(n.accepte)), h('small', {}, 'acceptés')),
      h('div', {}, h('b', {}, String(n.rejete)), h('small', {}, 'rejetés')),
      h('div', { className: 'du' }, h('b', {}, fcfa(n.du)), h('small', {}, 'somme due (fictive)'))),
    miens.length > 0 && h('h3', {}, 'Mes enregistrements'),
    h('ul', { className: 'liste' }, miens.map((e) => h('li', {},
      h('span', { className: 'txt' }, campagne.taches.find((t) => t.id === e.tacheId)?.texte || ''),
      h('span', { className: `etat ${e.statut}` }, NOMS_ETATS[e.statut] + (e.decision?.motif ? ` : ${e.decision.motif}` : ''))))),
    changer);
  return undefined;
}

function sceneEnregistrement(campagne, accord, tache, faites) {
  const total = campagne.taches.length;
  const contenu = [
    h('div', { className: 'jauge', role: 'progressbar', 'aria-label': 'Phrases envoyées', 'aria-valuemax': total, 'aria-valuenow': faites },
      h('i', { style: `width:${(faites / total) * 100}%` })),
    h('p', {}, `Lisez à voix haute (${Math.min(faites + 1, total)} sur ${total})`),
    h('p', { className: 'phrase', lang: campagne.langue === 'fon' ? 'fon' : '' }, tache.texte),
    tache.traduction && h('p', {}, tache.traduction)];
  const garder = (audio) => { prise = { etat: 'pret', tacheId: tache.id, audio }; };

  if (!prise) {
    contenu.push(
      microPossible() && h('button', { className: 'micro', id: 'demarrer', clic: () => demarrer(tache, garder) }, 'Parler'),
      h('button', { className: 'lien', id: 'signal', clic: () => essayer(async () => { garder(await signalDeTest()); afficher(); }) },
        'Pas de micro ? Envoyer un signal de test'));
  } else if (prise.etat === 'attente') {
    contenu.push(h('p', {}, 'Autorisez le micro…'));
  } else if (prise.etat === 'enregistre') {
    contenu.push(h('div', { className: 'onde', id: 'direct', 'aria-hidden': 'true' }, Array.from({ length: 40 }, () => h('i'))),
      h('button', { className: 'micro actif', id: 'arreter', clic: () => prise.session.arreter() }, 'Arrêter'),
      h('p', { id: 'chrono' }, 'Le micro est ouvert'));
  } else {
    const { audio } = prise;
    const occupe = prise.etat === 'envoi';
    contenu.push(onde(audio.cretes), h('p', {}, `${audio.source === 'synthetique' ? 'Signal de test' : 'Votre voix'} · ${secondes(audio.dureeMs)}`),
      h('div', { className: 'rang', style: 'justify-content:center' },
        h('button', { disabled: occupe, clic: () => essayer(() => jouer(audio.octets, audio.mime)) }, 'Écouter'),
        h('button', { disabled: occupe, clic: () => { lecteur.pause(); prise = null; afficher(); } }, 'Refaire'),
        h('button', { className: 'plein', id: 'envoyer', disabled: occupe, clic: () => envoyer(campagne, accord, tache) }, occupe ? 'Envoi…' : 'Envoyer')));
  }
  return h('div', { className: 'scene' }, contenu.filter(Boolean));
}

async function demarrer(tache, garder) {
  lecteur.pause();
  prise = { etat: 'attente', tacheId: tache.id };
  afficher();
  try {
    let i = 0;
    const session = await enregistrer((niveau, ecoule) => {
      const barres = $('direct')?.children;
      if (!barres) return;
      barres[i % 40].style.height = `${Math.max(4, Math.min(100, niveau * 110))}%`;
      i += 1;
      $('chrono').textContent = `Le micro est ouvert · ${secondes(ecoule)}`;
    });
    prise = { etat: 'enregistre', tacheId: tache.id, session };
    if (location.hash !== '#contributeur') session.arreter(); // l'écran a changé pendant la demande d'accès au micro
    afficher();
    garder(await session.fini);
  } catch (e) {
    prise = null;
    console.error(e);
    dire(e?.name === 'NotAllowedError'
      ? 'Le micro n\'est pas autorisé. Si vous venez de l\'autoriser, appuyez encore sur Parler. Sinon, ouvrez la page dans Chrome ou Safari, pas dans l\'application Claude.'
      : e?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'L\'enregistrement a échoué. Réessayez.');
  }
  afficher();
}

async function envoyer(campagne, accord, tache) {
  const { audio } = prise;
  lecteur.pause();
  prise = { ...prise, etat: 'envoi' };
  afficher();
  try {
    if (audio.octets.length > OCTETS_MAX) throw new Error('L\'enregistrement est trop lourd. Refaites-le plus court.');
    const id = nouvelId();
    const element = M.creerElement({ campagne, tacheId: tache.id, contributeur: moi, accord, audio: { ...audio, octets: audio.taille } },
      { id, maintenant: maintenant() });
    await stockage.ecrireAudio(id, audio.octets);
    try { await stockage.ecrire('elements', element); } catch (e) {
      await stockage.supprimer('audios', id).catch(() => {});
      throw e;
    }
    prise = null;
  } catch (e) {
    prise = { etat: 'pret', tacheId: tache.id, audio }; // rien n'est perdu : on peut renvoyer
    console.error(e);
    dire(e?.message || 'L\'envoi a échoué. Réessayez.');
  }
  afficher();
}

// ---------- Reviewer ----------
function vueReviewer() {
  const zone = $('reviewer');
  const { campagnes, elements } = donnees;
  const parId = new Map(campagnes.map((c) => [c.id, c]));
  const phrase = (e) => parId.get(e.campagneId)?.taches.find((t) => t.id === e.tacheId);
  const connus = elements.filter(phrase).sort(parDate);
  const file = connus.filter((e) => e.statut === 'envoye');
  const courant = file.find((e) => e.id === ecoute?.id) || file[0];
  if (ecoute?.id !== courant?.id) { ecoute = courant ? { id: courant.id, entendu: false, rejet: false } : null; lecteur.pause(); }
  const decides = connus.filter((e) => e.decision).sort((a, b) => (a.decision.le < b.decision.le ? 1 : -1)).slice(0, 20);
  zone.replaceChildren(...[
    h('h1', {}, file.length ? `${file.length} à vérifier` : 'Rien à vérifier'),
    courant ? sceneRevue(courant, phrase(courant)) : h('p', {}, 'Les nouveaux enregistrements apparaîtront ici.'),
    decides.length > 0 && h('h3', {}, 'Dernières décisions'),
    h('ul', { className: 'liste' }, decides.map((e) => h('li', {},
      h('span', { className: 'txt' }, phrase(e).texte),
      h('span', { className: `etat ${e.statut}` }, NOMS_ETATS[e.statut] + (e.decision.motif ? ` : ${e.decision.motif}` : '')),
      h('button', { className: 'lien', clic: () => essayer(() => stockage.ecrire('elements', M.annulerDecision(e))) }, 'Annuler'))))].filter(Boolean));
}

function sceneRevue(element, tache) {
  // La décision est bloquée tant que l'enregistrement n'a pas été écouté jusqu'au bout.
  const trancher = (choix) => essayer(async () => {
    const frais = await stockage.lireFrais('elements', element.id); // un autre reviewer a pu décider entre-temps
    if (!frais) throw new Error('Cet enregistrement n\'existe plus.');
    await stockage.ecrire('elements', M.decider(frais, choix, maintenant()));
  });
  const { entendu, rejet } = ecoute;
  return h('div', { className: 'scene' }, [
    h('p', {}, 'Phrase attendue'), h('p', { className: 'phrase' }, tache.texte), tache.traduction && h('p', {}, tache.traduction),
    onde(element.cretes), h('p', {}, `${element.contributeurNom} · ${secondes(element.dureeMs)}`),
    ...M.alertes(element).map((a) => h('span', { className: 'alerte' }, a)),
    h('button', {
      className: entendu ? '' : 'plein', id: 'ecouter',
      clic: () => essayer(async () => {
        const octets = await stockage.lireAudio(element.id);
        await jouer(octets, element.mime, () => { if (ecoute?.id === element.id) { ecoute.entendu = true; afficher(); } });
      }),
    }, entendu ? 'Réécouter' : 'Écouter'),
    rejet ? h('div', {}, h('p', { style: 'margin-bottom:10px' }, 'Pourquoi rejeter ?'),
      h('div', { className: 'rang', style: 'justify-content:center' },
        M.MOTIFS.map((motif) => h('button', { clic: () => trancher({ accepte: false, motif }) }, motif)),
        h('button', { className: 'lien', clic: () => { ecoute.rejet = false; afficher(); } }, 'Retour')))
      : h('div', { className: 'rang' },
        h('button', { className: 'non', id: 'rejeter', disabled: !entendu, clic: () => { ecoute.rejet = true; afficher(); } }, 'Rejeter'),
        h('button', { className: 'oui', id: 'accepter', disabled: !entendu, clic: () => trancher({ accepte: true }) }, 'Accepter')),
    !entendu && h('small', { style: 'color:#fff' }, 'Écoutez jusqu\'au bout pour pouvoir décider.')].filter(Boolean));
}

// ---------- Navigation ----------
function afficher() {
  if (!donnees) return;
  const vue = VUES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'responsable';
  $('chargement').hidden = true;
  for (const v of VUES) $(v).hidden = v !== vue;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${vue}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  const attente = donnees.elements.filter((e) => e.statut === 'envoye').length;
  $('aVerifier').hidden = !attente;
  $('aVerifier').textContent = attente;
  ({ responsable: vueResponsable, contributeur: vueContributeur, reviewer: vueReviewer })[vue]();
}
addEventListener('hashchange', () => {
  $('message').hidden = true;
  lecteur.pause();
  prise?.session?.arreter(); // ne jamais laisser le micro ouvert hors de l'écran
  scrollTo(0, 0);
  afficher();
});

const echec = (e) => {
  console.error(e);
  $('chargement').hidden = false;
  for (const v of VUES) $(v).hidden = true;
  $('chargement').replaceChildren(h('h1', {}, 'Données inaccessibles'), h('p', {}, e?.message || 'Rechargez la page.'));
};
const lent = setTimeout(() => {
  $('chargement').replaceChildren(h('p', {}, 'Les données mettent du temps à arriver. Vérifiez votre connexion.'));
}, 10000);
try {
  stockage = await ouvrirStockage();
  $('modeStockage').textContent = stockage.mode === 'partage' ? 'Données partagées entre vos appareils.' : 'Données gardées dans ce navigateur.';
  stockage.observer((d) => { clearTimeout(lent); donnees = d; afficher(); }, (e) => { clearTimeout(lent); echec(e); });
} catch (e) { clearTimeout(lent); echec(e); }
