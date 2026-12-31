import * as M from './domaine.js';
import { ouvrirStockage } from './stockage.js';
import { $, h, icone, pluriel } from './dom.js';
import { enregistrer, microPossible, signalDeTest } from './audio.js';

const VUES = ['responsable', 'contributeur', 'reviewer'];
const NOMS_ETATS = { envoye: 'À vérifier', accepte: 'Accepté', rejete: 'Rejeté' };
const maintenant = () => new Date().toISOString();
const nouvelId = () => crypto.randomUUID();
const fcfa = (n) => `${n.toLocaleString('fr-FR')} FCFA`;
const secondes = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const parDate = (a, b) => (a.creeLe < b.creeLe ? -1 : 1);

const memoire = {
  lire(cle) { try { return JSON.parse(localStorage.getItem(`orqelya.${cle}`)); } catch { return null; } },
  garder(cle, v) { try { localStorage.setItem(`orqelya.${cle}`, JSON.stringify(v)); } catch { /* navigation privée */ } },
};

let stockage;
let reel = false; // vrai avec le serveur : comptes, rôles et vraies voix ; faux en démonstration
let equipe = null; // module des comptes, chargé seulement avec le serveur
let donnees = null;
let moi = memoire.lire('contributeur');
let campagneChoisie = memoire.lire('campagne');
let prise = null; // { etat: 'attente' | 'enregistre' | 'pret' | 'envoi', tacheId, audio, session }
let ecoute = null; // enregistrement en cours de revue : { id, entendu, rejet }
let minuterie;

function dire(texte, action) {
  $('messageTexte').textContent = texte;
  $('messageAction').hidden = !action;
  $('messageAction').textContent = action?.libelle || '';
  $('messageAction').onclick = action ? () => { $('message').hidden = true; action.faire(); } : null;
  $('message').hidden = false;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { $('message').hidden = true; }, 6000);
}
/** Lance une action et montre l'erreur au lieu de la cacher. */
async function essayer(action) {
  try { await action(); } catch (e) { console.error(e); dire(e?.message || 'L\'action a échoué. Réessayez.'); }
}

// ---------- Onde et lecture ----------
const lecteur = new Audio();
let lecture = null; // { cle, dureeMs, surFin }
let urlLecture = null;
const hauteur = (niveau) => `${Math.max(5, Math.min(100, niveau ** 0.55 * 105))}%`;
const onde = (cretes, id = '') => h('div', { className: 'onde', id, 'aria-hidden': 'true' },
  (cretes?.length ? cretes : Array(40).fill(0.02)).map((c) => h('i', { style: `height:${hauteur(c)}` })));

function peindreLecture() {
  for (const zone of document.querySelectorAll('.lecteur')) {
    const active = lecture?.cle === zone.dataset.cle;
    const enCours = active && !lecteur.paused;
    const bouton = zone.querySelector('button');
    if (bouton.dataset.etat !== String(enCours)) {
      bouton.dataset.etat = String(enCours);
      bouton.replaceChildren(icone(enCours ? 'pause' : 'lire'));
      bouton.setAttribute('aria-label', enCours ? 'Mettre en pause' : 'Écouter l\'enregistrement');
    }
    const part = active ? (lecteur.currentTime * 1000) / lecture.dureeMs : 0;
    [...zone.querySelectorAll('.onde i')].forEach((b, i, t) => b.classList.toggle('lu', i / t.length < part));
  }
  if (lecture && !lecteur.paused) requestAnimationFrame(peindreLecture);
}
function arreterLecture() { lecteur.pause(); lecture = null; }
lecteur.addEventListener('play', peindreLecture);
lecteur.addEventListener('pause', peindreLecture);
lecteur.addEventListener('ended', () => { const fin = lecture?.surFin; lecture = null; peindreLecture(); fin?.(); });

/** Bouton lecture, onde qui se remplit et durée. `lireOctets` n'est appelé qu'au premier appui. */
function barreLecture({ cle, id, cretes, dureeMs, mime, lireOctets, surFin, bloque = false }) {
  const basculer = () => essayer(async () => {
    if (lecture?.cle === cle) { if (lecteur.paused) await lecteur.play(); else lecteur.pause(); return; }
    const octets = await lireOctets();
    if (urlLecture) URL.revokeObjectURL(urlLecture);
    urlLecture = URL.createObjectURL(new Blob([octets], { type: mime }));
    lecture = { cle, dureeMs, surFin };
    lecteur.src = urlLecture;
    await lecteur.play();
  });
  const zone = h('div', { className: 'lecteur' }, h('button', { id, disabled: bloque, clic: basculer }), onde(cretes), h('time', {}, secondes(dureeMs)));
  zone.dataset.cle = cle;
  return zone;
}

const ETATS = { envoye: ['À vérifier', 'horloge'], accepte: ['Accepté', 'oui'], rejete: ['Rejeté', 'non'] };
const pastille = (e, courte = false) => h('span', { className: `pastille ${e.statut}`, title: ETATS[e.statut][0] }, icone(ETATS[e.statut][1]),
  h('span', { className: courte ? 'lecteurEcran' : '' }, ETATS[e.statut][0]));
const prudence = (texte) => h('span', { className: 'pastille prudence' }, icone('alerte'), texte);
const DESSIN = [0.02, 0.05, 0.12, 0.3, 0.16, 0.42, 0.7, 0.36, 0.9, 0.55, 0.22, 0.6, 1, 0.48, 0.26, 0.72, 0.34, 0.14, 0.4, 0.18, 0.07, 0.02];

function ongletsCampagnes(campagnes, active, bloque = false) {
  return campagnes.length > 1 && h('div', { className: 'onglets', role: 'group', 'aria-label': 'Campagnes' }, campagnes.map((c) => h('button', {
    id: `onglet-${c.id}`, 'aria-pressed': c.id === active.id, disabled: bloque,
    clic: () => { campagneChoisie = c.id; memoire.garder('campagne', c.id); afficher(); },
  }, h('span', {}, c.titre))));
}
const triees = () => [...donnees.campagnes].sort(parDate).reverse();
const campagneActive = () => donnees.campagnes.find((c) => c.id === campagneChoisie) || triees()[0];

// ---------- Responsable ----------
function vueResponsable() {
  const zone = $('responsable');
  const { elements, accords } = donnees;
  const creer = (plein) => h('button', { id: 'ouvrir', className: plein ? 'plein' : '', clic: ouvrirFormulaire }, icone('plus'), 'Nouvelle campagne');
  const boutonEquipe = () => h('button', { id: 'equipe', clic: () => equipe.ouvrirEquipe() }, icone('equipe'), 'Équipe');
  if (!donnees.campagnes.length) {
    return zone.replaceChildren(h('div', { className: 'vide' }, onde(DESSIN), h('h1', {}, 'Collectez vos premières voix'),
      h('p', {}, 'Écrivez les phrases à lire et fixez un prix. Les contributeurs font le reste depuis leur téléphone.'),
      h('div', { className: 'rang' }, creer(true), reel ? boutonEquipe() : h('button', { id: 'exemple', clic: () => essayer(chargerExemple) }, 'Charger un exemple'))));
  }
  const c = campagneActive();
  const miens = elements.filter((e) => e.campagneId === c.id);
  const n = M.compter(miens);
  const dues = M.sommesDues(miens);
  const retires = accords.filter((a) => a.campagneId === c.id && a.retireLe);
  const statuts = [['accepte', n.accepte > 1 ? 'acceptés' : 'accepté'], ['envoye', 'à vérifier'], ['rejete', n.rejete > 1 ? 'rejetés' : 'rejeté']];
  return zone.replaceChildren(...[ongletsCampagnes(triees(), c),
    h('div', { className: 'tete' },
      h('div', {}, h('h1', {}, c.titre), h('p', { className: 'doux' }, `${c.langue} · ${pluriel(c.taches.length, 'phrase')} · ${fcfa(c.prix)} par voix acceptée`),
        !c.textesRelus && h('div', {}, prudence('Phrases non relues par un locuteur'))),
      h('div', { className: 'rang' }, reel && boutonEquipe(), creer(false), h('button', {
        id: 'exporter', className: 'plein', disabled: !M.exportables(c, miens).length, clic: (ev) => essayer(() => exporter(ev.currentTarget, c, miens, accords)),
      }, icone('export'), 'Exporter'))),
    h('div', { className: 'tableau' },
      h('section', { className: 'solde' }, h('p', {}, 'À payer aux contributeurs'),
        h('p', { className: 'montant', id: 'montant' }, n.du.toLocaleString('fr-FR'), h('small', {}, 'FCFA')),
        h('div', { className: 'repart', 'aria-hidden': 'true' }, miens.length
          ? statuts.filter(([s]) => n[s]).map(([s]) => h('i', { className: `c-${s}`, style: `flex-grow:${n[s]}` })) : h('i', { className: 'c-vide', style: 'flex-grow:1' })),
        h('div', { className: 'legende' }, statuts.map(([s, nom]) => h('span', {}, h('i', { className: `c-${s}` }), h('b', {}, String(n[s])), nom)))),
      h('section', { className: 'carte' }, h('h2', {}, 'Contributeurs'), dues.length
        ? h('ul', { className: 'lignes' }, dues.map((d) => h('li', {}, h('span', { className: 'avatar', 'aria-hidden': 'true' }, [...d.nom][0].toUpperCase()),
          h('span', { className: 'txt' }, h('b', {}, d.nom), h('small', {}, `${d.nombre} voix acceptée${d.nombre > 1 ? 's' : ''}`)), h('span', { className: 'num' }, fcfa(d.total)))))
        : h('p', { className: 'doux' }, 'Les sommes dues apparaîtront ici dès la première voix acceptée.')),
      retires.length > 0 && h('section', { className: 'carte plage', id: 'retraits' }, h('h2', {}, 'Accords retirés'),
        h('p', { className: 'doux' }, 'Ces voix sont effacées de la plateforme et sortent des prochains exports. Supprimez-les aussi des exports déjà transmis.'),
        h('ul', { className: 'lignes' }, retires.map((a) => h('li', {}, h('span', { className: 'txt' }, h('b', {}, a.contributeurNom), h('small', {}, `contributeur_id : ${a.contributeurId}`)),
          h('span', { className: 'num doux' }, new Date(a.retireLe).toLocaleDateString('fr-FR')))))),
      h('section', { className: 'carte plage' }, h('h2', {}, 'Avancement par phrase'),
        h('ul', { className: 'lignes' }, M.couverture(c, miens).map((t) => h('li', {},
          h('span', { className: 'txt' }, h('b', { className: 'fon' }, t.texte), t.traduction && h('small', {}, t.traduction)),
          h('span', { className: 'points', 'aria-hidden': 'true' }, statuts.flatMap(([s]) => Array.from({ length: Math.min(8, t[s]) }, () => h('i', { className: `c-${s}` })))),
          h('span', { className: 'num doux' }, `${t.accepte} accepté${t.accepte > 1 ? 's' : ''}`)))))),
    !reel && h('div', { className: 'pied' }, h('button', { id: 'effacer', className: 'discret', disabled: Boolean(effacement?.enCours), clic: effacerTout },
      effacement?.enCours ? 'Effacement…' : effacement ? 'Appuyez encore pour tout effacer, voix comprises' : 'Effacer les données de démonstration'))].filter(Boolean));
}

// Phrases courantes écrites par l'IA. Elles restent marquées « non relues » partout, export compris.
const chargerExemple = () => stockage.creerCampagne({
  titre: 'Salutations en fon (exemple)', langue: 'fon', prix: 100, textesRelus: false,
  phrases: ['Kúɖó zǎnzǎn | Bonjour (le matin)', 'A fɔ́n gánjí à ? | As-tu bien dormi ?', 'Un ɖò gánjí | Je vais bien',
    'Awanu kaka | Merci beaucoup', 'Nyikɔ ce nyí Kofí | Je m\'appelle Kofi'].join('\n'),
});

async function exporter(bouton, campagne, elements, accords) {
  bouton.disabled = true;
  try {
    const fichiers = await M.preparerExport({ campagne, elements, accords, demo: !reel }, stockage.lireAudio, maintenant());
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

// Le brouillon survit à un rechargement de la page.
const CHAMPS = ['fTitre', 'fLangue', 'fPrix', 'fPhrases', 'fAccord'];
$('fAccord').defaultValue = M.MODELE_ACCORD;
const compterPhrases = () => { $('nbPhrases').textContent = pluriel(M.lirePhrases($('fPhrases').value).length, 'phrase'); };
const brouillon = memoire.lire('brouillon');
if (brouillon) {
  CHAMPS.forEach((c) => { $(c).value = brouillon[c] ?? $(c).defaultValue; });
  $('fRelus').checked = Boolean(brouillon.relus);
}
function proposerAccord(modele) { // sans toucher à un texte déjà modifié
  const intact = [M.MODELE_ACCORD, ''].includes($('fAccord').value);
  $('fAccord').defaultValue = modele;
  if (intact) $('fAccord').value = modele;
}
compterPhrases();
function ouvrirFormulaire() { $('erreurForm').hidden = true; $('nouvelle').showModal(); }
$('fermer').addEventListener('click', () => $('nouvelle').close());
$('nouvelle').addEventListener('click', (ev) => { if (ev.target === $('nouvelle')) $('nouvelle').close(); });
$('formCampagne').addEventListener('input', () => {
  compterPhrases();
  $('erreurForm').hidden = true;
  memoire.garder('brouillon', { ...Object.fromEntries(CHAMPS.map((c) => [c, $(c).value])), relus: $('fRelus').checked });
});
$('formCampagne').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const bouton = ev.target.querySelector('footer button');
  bouton.disabled = true;
  try {
    const id = await stockage.creerCampagne({
      titre: $('fTitre').value, langue: $('fLangue').value, prix: $('fPrix').value,
      phrases: $('fPhrases').value, textesRelus: $('fRelus').checked,
      ...(reel && { accordTexte: $('fAccord').value }),
    });
    campagneChoisie = id;
    memoire.garder('campagne', id);
    ev.target.reset();
    compterPhrases();
    memoire.garder('brouillon', null);
    $('nouvelle').close();
    afficher();
    dire('Campagne créée.', reel ? { libelle: 'Inviter des contributeurs', faire: () => equipe.ouvrirEquipe() } : { libelle: 'Enregistrer une voix', faire: () => { location.hash = 'contributeur'; } });
  } catch (e) {
    $('erreurForm').textContent = e?.message || 'La campagne n\'a pas été créée. Réessayez.';
    $('erreurForm').hidden = false;
  } finally { bouton.disabled = false; }
});

let effacement = null; // premier appui : { minuterie } ; second appui : { enCours }
async function effacerTout() {
  if (!effacement) {
    effacement = { minuterie: setTimeout(() => { effacement = null; afficher(); }, 5000) };
    return afficher();
  }
  if (effacement.enCours) return undefined;
  clearTimeout(effacement.minuterie);
  effacement = { enCours: true };
  afficher();
  await essayer(async () => {
    await stockage.effacerTout(donnees);
    dire('Toutes les données ont été effacées.');
  });
  effacement = null;
  return afficher();
}

// ---------- Contributeur ----------
function vueContributeur() {
  const zone = $('contributeur');
  const { campagnes, elements, accords } = donnees;
  if (!campagnes.length) {
    return zone.replaceChildren(h('div', { className: 'vide' }, onde(DESSIN), h('h1', {}, 'Aucune phrase à lire'),
      h('p', {}, reel ? 'Les phrases apparaîtront ici dès qu\'une campagne sera ouverte.' : 'Un responsable doit d\'abord créer une campagne.'), reel ? '' : h('button', { className: 'plein', clic: () => { location.hash = 'responsable'; } }, 'Ouvrir l\'espace responsable')));
  }
  const campagne = campagneActive();
  const onglets = ongletsCampagnes(triees(), campagne, Boolean(prise));
  const accord = moi && M.accordActif(accords, campagne.id, moi.id);
  if (!accord) return accueillir(zone, campagne, onglets);

  const miens = elements.filter((e) => e.campagneId === campagne.id && e.contributeurId === moi.id && !e.retireLe).sort(parDate).reverse();
  const restantes = M.tachesRestantes(campagne, elements, moi.id);
  const n = M.compter(miens);
  const tache = (prise && campagne.taches.find((t) => t.id === prise.tacheId)) || restantes[0];
  return zone.replaceChildren(...[onglets, h('div', { className: 'duo' },
    tache ? studio(campagne, tache, restantes) : h('section', { className: 'studio' }, h('div', { className: 'centre' },
      h('div', { className: 'fini' }, icone('oui')), h('p', { className: 'phrase' }, 'Tout est envoyé'),
      h('p', {}, 'Merci. Un reviewer va écouter vos enregistrements.'))),
    h('div', { className: 'colonne' },
      h('section', { className: 'carte' }, h('p', { className: 'doux' }, reel ? 'Vos gains sur cette campagne' : `Gains de ${moi.nom}, fictifs`), h('p', { className: 'gain' }, fcfa(n.du)),
        h('p', { className: 'doux' }, n.envoye ? `Jusqu'à ${fcfa(n.envoye * campagne.prix)} de plus après vérification` : `${fcfa(campagne.prix)} par voix acceptée`)),
      miens.length > 0 && h('section', { className: 'carte' }, h('h2', {}, 'Mes enregistrements'),
        h('ul', { className: 'lignes' }, miens.map((e) => h('li', {},
          h('span', { className: 'txt' }, h('b', { className: 'fon' }, campagne.taches.find((t) => t.id === e.tacheId)?.texte || ''), e.decision?.motif && h('small', {}, e.decision.motif)), pastille(e))))),
      reel ? boutonRetrait(campagne) : h('button', {
        className: 'discret', disabled: Boolean(prise), clic: () => { moi = null; memoire.garder('contributeur', null); afficher(); },
      }, 'Changer de contributeur')))].filter(Boolean));
}

let retrait = null; // premier appui sur « Retirer mon accord »
function boutonRetrait(campagne) {
  return h('button', {
    className: 'discret', id: 'retirer', disabled: Boolean(prise),
    clic: () => {
      if (!retrait) {
        retrait = setTimeout(() => { retrait = null; afficher(); }, 6000);
        return afficher();
      }
      clearTimeout(retrait);
      retrait = null;
      return essayer(async () => {
        await stockage.retirerAccord(campagne.id);
        dire('Votre accord est retiré et vos enregistrements sont effacés.');
        scrollTo(0, 0);
      });
    },
  }, retrait ? 'Appuyez encore pour effacer toutes vos voix' : 'Retirer mon accord');
}

function accueillir(zone, campagne, onglets) {
  const ancien = moi && donnees.accords.findLast((a) => a.campagneId === campagne.id && a.contributeurId === moi.id && a.retireLe);
  const duRetire = ancien ? M.compter(donnees.elements.filter((e) => e.campagneId === campagne.id && e.contributeurId === moi.id)).du : 0;
  const cle = `${campagne.id}/${moi?.id || ''}/${donnees.campagnes.length}/${ancien?.id || ''}`;
  if ($('formAccord')?.dataset.cle === cle) return; // ne pas effacer ce que la personne écrit
  const nom = h('input', { id: 'nomContributeur', maxLength: 40, autocomplete: 'off', placeholder: 'Pseudonyme' });
  const coche = h('input', { type: 'checkbox', id: 'accordCoche' });
  const commencer = h('button', { className: 'plein large', disabled: true }, icone('micro'), 'Commencer');
  const verifier = () => { commencer.disabled = !coche.checked || !(moi || nom.value.trim()); };
  const form = h('form', {
    id: 'formAccord', oninput: verifier,
    onsubmit: (ev) => {
      ev.preventDefault();
      essayer(async () => {
        const personne = moi || { id: `c-${nouvelId().slice(0, 8)}`, nom: nom.value.trim() };
        await stockage.donnerAccord(campagne, personne);
        moi = personne;
        if (!reel) memoire.garder('contributeur', moi);
        afficher();
        scrollTo(0, 0);
      });
    },
  }, !moi && h('div', {}, h('label', { htmlFor: 'nomContributeur' }, 'Votre pseudonyme'), nom, h('small', {}, 'N\'utilisez pas votre vrai nom dans cette démonstration.')),
  h('section', { className: 'carte' }, h('h2', {}, 'Votre accord'),
    // Le texte affiché est exactement celui qui est enregistré, découpé en phrases.
    h('ul', { className: 'lignes' }, M.texteAccord(campagne).split(/(?<=\.) /).map((p) => h('li', {}, icone('oui'), h('span', { className: 'txt' }, p))))),
  h('label', { className: 'case' }, coche, h('span', {}, 'J\'ai lu ce texte et je suis d\'accord')), commencer);
  form.dataset.cle = cle;
  zone.replaceChildren(...[onglets, h('div', { className: 'accueil' }, h('div', { className: 'colonne', style: 'gap:10px' }, h('h1', {}, moi ? `Bonjour ${moi.nom}` : 'Prêtez votre voix'),
    h('p', { className: 'doux', style: 'font-size:17px' }, `${campagne.titre} : ${pluriel(campagne.taches.length, 'phrase')} à lire, ${fcfa(campagne.prix)}${reel ? '' : ' fictifs'} par voix acceptée.`),
    ancien && h('div', {}, prudence(`Accord retiré le ${new Date(ancien.retireLe).toLocaleDateString('fr-FR')}`),
      h('p', { className: 'doux', style: 'margin-top:8px' }, `Vos enregistrements sont effacés. ${duRetire ? `${fcfa(duRetire)} vous restent dus.` : ''}`))), form)].filter(Boolean));
}

function studio(campagne, tache, restantes) {
  const total = campagne.taches.length;
  const aFaire = new Set(restantes.map((t) => t.id));
  const contenu = [
    h('div', { className: 'etapes', role: 'progressbar', 'aria-label': 'Phrases envoyées', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': total - restantes.length },
      campagne.taches.map((t) => h('i', { className: t.id === tache.id ? 'ici' : aFaire.has(t.id) ? '' : 'faite' }))),
    h('div', { className: 'haut' }, h('span', {}, 'Lisez à voix haute'), h('span', {}, `${campagne.taches.indexOf(tache) + 1} sur ${total}`)),
    h('div', { className: 'centre' }, h('p', { className: 'phrase', lang: campagne.langue === 'fon' ? 'fon' : '' }, tache.texte), tache.traduction && h('p', {}, tache.traduction))];
  const garder = (audio) => { prise = { etat: 'pret', id: nouvelId(), tacheId: tache.id, audio }; };

  if (!prise || prise.etat === 'attente') {
    const attente = Boolean(prise);
    contenu.push(microPossible() && h('button', { className: 'micro', id: 'demarrer', 'aria-label': 'Commencer l\'enregistrement', disabled: attente, clic: () => demarrer(tache, garder) }, icone('micro')),
      h('p', {}, attente ? 'Autorisez le micro…' : microPossible() ? 'Touchez pour parler' : 'Le micro n\'est pas disponible ici.'),
      !reel && h('button', { className: 'discret', id: 'signal', disabled: attente, clic: () => essayer(async () => { garder(await signalDeTest()); afficher(); }) }, 'Essayer sans micro'));
  } else if (prise.etat === 'enregistre') {
    contenu.push(onde([], 'direct'),
      h('button', { className: 'micro actif', id: 'arreter', 'aria-label': 'Arrêter l\'enregistrement', clic: () => prise.session.arreter() }, icone('stop')),
      h('p', { id: 'chrono' }, 'Le micro est ouvert'));
  } else {
    const { audio } = prise;
    const occupe = prise.etat === 'envoi';
    contenu.push(audio.source === 'synthetique' && prudence('Signal de test, pas une voix'),
      barreLecture({ cle: `prise-${audio.sha256}`, id: 'reecouter', cretes: audio.cretes, dureeMs: audio.dureeMs, mime: audio.mime, lireOctets: async () => audio.octets, bloque: occupe }),
      h('div', { className: 'actions' },
        h('button', { id: 'refaire', disabled: occupe, clic: () => { arreterLecture(); prise = null; afficher(); } }, icone('refaire'), 'Refaire'),
        h('button', { className: 'plein', id: 'envoyer', disabled: occupe, clic: () => envoyer(campagne, tache) }, occupe ? 'Envoi…' : 'Envoyer')));
  }
  return h('section', { className: 'studio' }, contenu.filter(Boolean));
}

async function demarrer(tache, garder) {
  arreterLecture();
  prise = { etat: 'attente', tacheId: tache.id };
  afficher();
  try {
    const niveaux = Array(40).fill(0);
    const session = await enregistrer((niveau, ecoule) => {
      const barres = $('direct')?.children;
      if (!barres) return;
      niveaux.push(niveau); // l'onde défile de droite à gauche
      niveaux.shift();
      niveaux.forEach((v, i) => { barres[i].style.height = hauteur(v); });
      $('arreter').style.setProperty('--p', (ecoule / M.DUREE_MAX_MS) * 100);
      $('chrono').textContent = `Le micro est ouvert · ${secondes(ecoule)}`;
    });
    prise = { etat: 'enregistre', tacheId: tache.id, session };
    if (location.hash !== '#contributeur') session.arreter(); // l'écran a changé pendant la demande d'accès au micro
    afficher();
    $('arreter')?.focus({ preventScroll: true });
    garder(await session.fini);
  } catch (e) {
    prise = null;
    console.error(e);
    dire(e?.name === 'NotAllowedError'
      ? 'Micro non autorisé. Si vous venez de l\'autoriser, touchez encore le micro. Sinon, ouvrez la page dans Chrome ou Safari, pas dans l\'application Claude.'
      : e?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'L\'enregistrement a échoué. Réessayez.');
  }
  afficher();
}

async function envoyer(campagne, tache) {
  const { id, audio } = prise; // le même identifiant à chaque essai : un renvoi ne crée pas de doublon
  arreterLecture();
  prise = { ...prise, etat: 'envoi' };
  afficher();
  try {
    if (audio.octets.length > stockage.octetsMax) throw new M.ErreurMetier('L\'enregistrement est trop lourd. Refaites-le plus court.');
    const accord = M.accordActif(donnees.accords, campagne.id, moi.id);
    await stockage.envoyer({ id, campagne, tacheId: tache.id, contributeur: moi, accord, audio });
    prise = null;
    dire('Enregistrement envoyé.');
  } catch (e) {
    prise = { etat: 'pret', id, tacheId: tache.id, audio }; // rien n'est perdu : on peut renvoyer
    console.error(e);
    dire(e?.message || 'L\'envoi a échoué. Réessayez.');
  }
  afficher();
}

// ---------- Reviewer ----------
const phraseDe = (e) => donnees.campagnes.find((c) => c.id === e.campagneId)?.taches.find((t) => t.id === e.tacheId);

function vueReviewer() {
  const zone = $('reviewer');
  const connus = donnees.elements.filter((e) => phraseDe(e) && !e.retireLe).sort(parDate);
  const file = connus.filter((e) => e.statut === 'envoye');
  const courant = file.find((e) => e.id === ecoute?.id) || file[0];
  if (ecoute?.id !== courant?.id) { ecoute = courant ? { id: courant.id, entendu: false, rejet: false } : null; arreterLecture(); }
  const decides = connus.filter((e) => e.decision).sort((a, b) => (a.decision.le < b.decision.le ? 1 : -1)).slice(0, 20);
  const cartes = [
    file.length > 1 && h('section', { className: 'carte' }, h('h2', {}, 'File d\'attente'), h('div', { className: 'file' }, file.slice(0, 30).map((e) => h('button', {
      id: `file-${e.id}`, ...(e.id === courant.id && { 'aria-current': 'true' }), clic: () => { arreterLecture(); ecoute = { id: e.id, entendu: false, rejet: false }; afficher(); },
    }, h('span', { className: 'txt' }, h('b', {}, phraseDe(e).texte), h('small', {}, `${e.contributeurNom} · ${secondes(e.dureeMs)}`)))))),
    decides.length > 0 && h('section', { className: 'carte' }, h('h2', {}, 'Dernières décisions'), h('ul', { className: 'lignes' }, decides.map((e) => h('li', {},
      h('span', { className: 'txt' }, h('b', { className: 'fon' }, phraseDe(e).texte), h('small', {}, e.decision.motif || e.contributeurNom)), pastille(e, true),
      !e.effaceLe && h('button', { className: 'rond', id: `annuler-${e.id}`, 'aria-label': `Annuler la décision pour ${phraseDe(e).texte}`, title: 'Annuler la décision', clic: () => annuler(e) }, icone('refaire'))))))].filter(Boolean);
  if (!courant && !cartes.length) {
    return zone.replaceChildren(h('div', { className: 'vide' }, onde(DESSIN), h('h1', {}, 'Rien à vérifier'), h('p', {}, 'Les nouveaux enregistrements apparaîtront ici dès leur envoi.')));
  }
  return zone.replaceChildren(h('div', { className: 'tete' }, h('div', {}, h('h1', {}, file.length ? `${file.length} à vérifier` : 'Rien à vérifier'))),
    h('div', { className: 'duo' }, courant ? poste(courant, phraseDe(courant)) : h('section', { className: 'studio' }, h('div', { className: 'centre' },
      h('div', { className: 'fini' }, icone('oui')), h('p', { className: 'phrase' }, 'Tout est vérifié'), h('p', {}, 'Les nouveaux enregistrements apparaîtront ici.'))),
    h('div', { className: 'colonne' }, cartes)));
}

const annuler = (e) => essayer(() => stockage.annuler(e.id));

function poste(element, tache) {
  const trancher = (choix) => essayer(async () => {
    await stockage.decider(element.id, choix);
    dire(choix.accepte ? `Accepté : ${fcfa(element.prix)} pour ${element.contributeurNom}.` : `Rejeté : ${choix.motif.toLowerCase()}.`,
      { libelle: 'Annuler', faire: () => annuler(element) });
  });
  const { entendu, rejet } = ecoute;
  return h('section', { className: 'studio' }, [
    h('div', { className: 'haut' }, h('span', {}, element.contributeurNom), h('span', {}, 'Phrase attendue')),
    h('div', { className: 'centre' }, h('p', { className: 'phrase' }, tache.texte), tache.traduction && h('p', {}, tache.traduction)),
    ...M.alertes(element).map(prudence),
    barreLecture({
      cle: element.id, id: 'ecouter', cretes: element.cretes, dureeMs: element.dureeMs, mime: element.mime, lireOctets: () => stockage.lireAudio(element.id),
      surFin: () => { if (ecoute?.id === element.id) { ecoute.entendu = true; afficher(); } },
    }),
    // La décision est bloquée tant que l'enregistrement n'a pas été écouté jusqu'au bout.
    h('p', { style: 'font-size:14px' }, rejet ? 'Pourquoi rejeter ?' : entendu ? 'La voix dit-elle bien cette phrase ?' : 'Écoutez jusqu\'au bout pour décider'),
    rejet ? h('div', { className: 'motifs' }, M.MOTIFS.map((motif, i) => h('button', { id: `motif-${i}`, clic: () => trancher({ accepte: false, motif }) }, motif)),
      h('button', { className: 'discret', id: 'retour', clic: () => { ecoute.rejet = false; afficher(); } }, 'Retour'))
      : h('div', { className: 'actions' },
        h('button', { id: 'rejeter', disabled: !entendu, clic: () => { ecoute.rejet = true; afficher(); $('motif-0')?.focus({ preventScroll: true }); } }, icone('non'), 'Rejeter', h('kbd', { 'aria-hidden': 'true' }, 'R')),
        h('button', { className: 'plein', id: 'accepter', disabled: !entendu, clic: () => trancher({ accepte: true }) }, icone('oui'), 'Accepter', h('kbd', { 'aria-hidden': 'true' }, 'A')))].filter(Boolean));
}
// Raccourcis du reviewer : Espace pour écouter, A pour accepter, R pour rejeter.
addEventListener('keydown', (ev) => {
  if (location.hash !== '#reviewer' || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const bouton = { a: 'accepter', r: 'rejeter', ' ': 'ecouter' }[ev.key.toLowerCase()];
  if (!bouton || (ev.key === ' ' && ev.target.closest?.('button,a'))) return;
  ev.preventDefault();
  $(bouton)?.click();
});

// ---------- Navigation ----------
const ACCES = { responsable: ['responsable', 'reviewer'], reviewer: ['reviewer'], contributeur: ['contributeur'] };
function afficher() {
  if (!donnees) return;
  const permises = reel ? ACCES[moi.role] : VUES;
  const vue = permises.includes(location.hash.slice(1)) ? location.hash.slice(1) : permises[0];
  if (location.hash !== `#${vue}`) history.replaceState(null, '', `#${vue}`);
  $('chargement').hidden = true;
  for (const v of VUES) $(v).hidden = v !== vue;
  document.querySelector('nav').hidden = permises.length < 2;
  for (const a of document.querySelectorAll('nav a')) {
    a.hidden = !permises.includes(a.hash.slice(1));
    if (a.hash === `#${vue}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  const attente = donnees.elements.filter((e) => e.statut === 'envoye' && !e.retireLe).length;
  $('aVerifier').hidden = !attente;
  $('aVerifier').textContent = attente;
  const cible = document.activeElement?.id;
  ({ responsable: vueResponsable, contributeur: vueContributeur, reviewer: vueReviewer })[vue]();
  for (const v of VUES) if (v !== vue) $(v).replaceChildren();
  if (cible && document.activeElement?.id !== cible) $(cible)?.focus({ preventScroll: true }); // garder la place au clavier
  peindreLecture();
}
addEventListener('hashchange', () => {
  if (reel && location.hash.startsWith('#invitation=')) { location.reload(); return; } // un lien d'invitation ouvert dans la même page
  $('message').hidden = true;
  arreterLecture();
  prise?.session?.arreter(); // ne jamais laisser le micro ouvert hors de l'écran
  scrollTo(0, 0);
  afficher();
});

const echec = (e) => {
  console.error(e);
  $('chargement').hidden = false;
  for (const v of VUES) $(v).hidden = true;
  $('chargement').replaceChildren(h('div', { className: 'vide' }, h('h1', {}, 'Données inaccessibles'), h('p', {}, e?.message || 'Rechargez la page.')));
};
const lent = setTimeout(() => {
  $('chargement').append(h('p', { style: 'text-align:center' }, 'Les données mettent du temps à arriver. Vérifiez votre connexion.'));
}, 10000);
try {
  stockage = await ouvrirStockage();
  reel = stockage.mode === 'api';
  if (reel) {
    equipe = await import('./comptes.js');
    $('bandeau').hidden = true;
    document.querySelector('nav').hidden = true; // jusqu'à ce que le rôle soit connu
    $('zoneAccord').hidden = false;
    clearTimeout(lent);
    moi = await equipe.entrer(stockage, { dire, dernieres: () => donnees });
  }
  $('modeStockage').textContent = stockage.mode === 'partage' ? 'Données partagées entre vos appareils.' : 'Données gardées dans ce navigateur.';
  stockage.observer((d) => { clearTimeout(lent); if (!donnees && d.conserverVoix === false) proposerAccord(M.MODELE_ACCORD_COURT);
    donnees = d; afficher(); equipe?.rafraichir(); }, (e) => { clearTimeout(lent); echec(e); });
} catch (e) { clearTimeout(lent); echec(e); }
