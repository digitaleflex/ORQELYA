// Pages du contributeur : campagnes, accord, studio, mes voix, mes gains.
import * as M from './domaine.js';
import { enregistrer, microPossible } from './audio.js';
import { $, affiche, bouton, carte, couleurDe, dire, essayer, fcfa, fon, h, icone, joursDepuis, jour, motif, nombre, pastille, pluriel, pointsPhrases } from './dom.js';
import { arreterLecture, hauteur, lecteur, onde } from './lecteur.js';

const recentes = (a, b) => (a.creeLe < b.creeLe ? 1 : -1);
const dansCampagne = (d, moi, c) => d.elements.filter((e) => e.campagneId === c.id && e.contributeurId === moi.id && !e.retireLe);
const quelJour = (date) => { const j = joursDepuis(date); return j <= 0 ? 'aujourd\'hui' : j === 1 ? 'hier' : jour(date); };

let contestation = null; // { id, typeMotif, motif, decouvertLe }
addEventListener('hashchange', () => { contestation = null; });
function formulaireContestation(element, api, actualiser) {
  const c = contestation;
  const envoyer = (ev) => essayer(async () => {
    if (!c.motif.trim()) { dire('Expliquez pourquoi vous contestez cette décision.'); return; }
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      const champs = { motif: c.motif.trim(), typeMotif: c.typeMotif };
      if (M.MOTIFS_RECOURS_EXCEPTION.includes(c.typeMotif) && c.decouvertLe) {
        const d = new Date(c.decouvertLe);
        if (Number.isFinite(d.getTime())) champs.decouvertLe = d.toISOString();
      }
      await api.contesterDecision(element.id, champs);
      contestation = null;
      dire('Recours déposé. L\'intégration et la somme dues sont suspendues jusqu\'à la décision.');
      actualiser();
    } finally { b.disabled = false; }
  });
  const exception = M.MOTIFS_RECOURS_EXCEPTION.includes(c.typeMotif);
  return h('div', { className: 'pile', id: `contestation-${element.id}` },
    h('label', { htmlFor: `motifType-${element.id}` }, 'Motif du recours'),
    h('select', { id: `motifType-${element.id}`, onchange: (ev) => { c.typeMotif = ev.currentTarget.value; actualiser(); } },
      M.TYPES_MOTIF_RECOURS.map((t) => h('option', { value: t, selected: c.typeMotif === t }, M.libelleMotifRecours(t)))),
    exception && h('div', {}, h('label', { htmlFor: `decouverte-${element.id}` }, 'Date de découverte (facultative)'),
      h('input', { id: `decouverte-${element.id}`, type: 'date', value: c.decouvertLe,
        oninput: (ev) => { c.decouvertLe = ev.currentTarget.value; } })),
    h('label', { htmlFor: `motifRecours-${element.id}` }, 'Pourquoi cette décision est-elle contestée ?'),
    h('textarea', { id: `motifRecours-${element.id}`, rows: 3, maxLength: 2000, value: c.motif,
      placeholder: 'Expliquez l\'erreur de fait, la règle mal appliquée ou l\'élément nouveau.',
      oninput: (ev) => { c.motif = ev.currentTarget.value; } }),
    h('div', { className: 'rang' },
      bouton('Envoyer le recours', { id: `envoyerRecours-${element.id}`, genre: 'encre', clic: envoyer }),
      bouton('Annuler', { genre: 'texte', clic: () => { contestation = null; actualiser(); } })));
}

export function campagnes({ donnees, moi }) {
  const visibles = donnees.campagnes.filter((c) => !['draft', 'configured'].includes(c.etat));
  if (!visibles.length) return affiche('soleil', 'soleil', 'Bientôt des phrases à lire', 'Aucune campagne n\'est ouverte pour l\'instant. Revenez un peu plus tard.');
  const suivis = [...visibles].reverse().map((c) => {
    const restantes = M.tachesRestantes(c, donnees.elements, moi.id);
    return { c, restantes, accord: M.accordActif(donnees.accords, c.id, moi.id, c.versionId, c.accordTexte), dernier: dansCampagne(donnees, moi, c).sort(recentes)[0]?.creeLe || '' };
  });
  const reprise = suivis.filter((s) => M.campagneOuverte(s.c.etat) && s.accord && s.restantes.length).sort((a, b) => (a.dernier < b.dernier ? 1 : -1))[0];
  const autres = suivis.filter((s) => s !== reprise);
  return [h('h1', {}, `Bonjour ${moi.nom}`),
    reprise && h('section', { className: 'reprise f-cobalt' }, h('div', {}, h('p', {}, `${reprise.c.titre}, ${reprise.restantes.length === 1 ? 'dernière phrase' : `${reprise.restantes.length} phrases à lire`}`),
      h('p', { className: 'phrase' }, fon(reprise.c, reprise.restantes[0].texte)), h('p', {}, reprise.restantes[0].traduction)),
    bouton('Reprendre', { href: `#studio/${reprise.c.id}`, genre: 'orange grand', i: 'voix' })),
    autres.length > 0 && h('h2', {}, reprise ? 'Autres campagnes' : 'Campagnes'),
    h('div', { className: 'grille' }, autres.map(({ c, restantes, accord }) => {
      const total = c.taches.length;
      const faites = total - restantes.length;
      const couleur = couleurDe(donnees.campagnes, c.id);
      const action = !M.campagneOuverte(c.etat) ? h('p', { className: 'fort' }, M.libelleEtatCampagne(c.etat))
        : !accord ? bouton('Découvrir', { href: `#campagnes/${c.id}`, genre: 'encre large', apres: 'fleche' })
          : restantes.length ? bouton('Continuer', { href: `#studio/${c.id}`, genre: 'encre large', apres: 'fleche' }) : bouton('Voir mes voix', { href: '#mes-voix', genre: 'encre large', i: 'oui' });
      return h('article', { className: `campagne f-${couleur}` }, motif(couleur), h('h3', {}, c.titre), c.description && h('p', {}, c.description), h('div', { className: 'bas' }, pointsPhrases(total, faites),
        h('p', { className: 'fort' }, faites ? `${pluriel(faites, 'phrase')} envoyée${faites > 1 ? 's' : ''} sur ${total}, ${fcfa(c.prix)} chacune` : `${pluriel(total, 'phrase')} à lire, ${fcfa(c.prix)} chacune`),
        action));
    }))];
}

export function accord({ donnees, moi, api, args, aller }) {
  const c = M.campagneDe(donnees, args[0]);
  if (!c) return null;
  if (M.accordActif(donnees.accords, c.id, moi.id, c.versionId, c.accordTexte)) { aller(`studio/${c.id}`); return []; }
  if (!M.campagneOuverte(c.etat)) {
    return [h('a', { className: 'retour', href: '#campagnes' }, icone('retour'), 'Campagnes'),
      affiche('soleil', 'soleil', M.libelleEtatCampagne(c.etat), M.messageCampagneNonOuverte(c.etat), bouton('Voir mes voix', { href: '#mes-voix', genre: 'encre grand' }))];
  }
  const couleur = couleurDe(donnees.campagnes, c.id);
  const ancien = donnees.accords.findLast((a) => a.campagneId === c.id && a.contributeurId === moi.id && a.retireLe);
  const du = ancien ? M.totalDe(M.aPayer(donnees.sommesDues.filter((s) => s.campagneId === c.id))) : 0;
  const commencer = bouton('Commencer à lire', { type: 'submit', genre: 'grand large', disabled: true });
  const point = (i, titre, texte) => h('li', {}, h('span', { className: 'puce' }, icone(i)), h('div', {}, h('b', {}, titre), h('p', {}, texte)));
  return [h('a', { className: 'retour', href: '#campagnes' }, icone('retour'), 'Campagnes'),
    h('div', { className: 'accord' }, h('section', { className: `campagne f-${couleur}` }, motif(couleur), h('h1', {}, c.titre), c.description && h('p', {}, c.description),
      h('p', { className: 'fort' }, h('span', {}, pluriel(c.taches.length, 'phrase')), h('span', {}, `${fcfa(c.prix)} par voix acceptée`))),
    h('form', {
      onsubmit: (ev) => {
        ev.preventDefault();
        commencer.disabled = true;
        essayer(async () => { try { await api.donnerAccord(c); aller(`studio/${c.id}`); } finally { commencer.disabled = false; } });
      },
    }, ancien && h('p', { className: 'avis' }, icone('refaire'), h('span', {}, `Vous avez retiré votre accord le ${jour(ancien.retireLe)}. Vos voix sont effacées.${du ? ` ${fcfa(du)} vous restent dus.` : ''}`)),
    h('h2', {}, 'Avant de commencer'), h('ul', { className: 'points' },
      point('voix', 'Votre voix est enregistrée', 'Uniquement quand l\'écran est orange, et pour cette campagne.'),
      point('casque', 'Une personne l\'écoute', 'Un reviewer vérifie que la phrase est claire et complète.'),
      point('cadenas', 'Votre nom n\'est pas transmis', 'Le jeu de données contient la phrase lue et un identifiant.'),
      point('refaire', 'Vous pouvez changer d\'avis', 'Le retrait efface vos voix de la plateforme, mais pas des copies déjà transmises.')),
    // Le texte affiché est exactement celui qui est enregistré avec l'accord.
    h('details', { open: true }, h('summary', {}, 'Texte complet de l\'accord'), h('p', { id: 'texteAccord' }, c.accordTexte)),
    h('label', { className: 'case accordCase' }, h('input', { type: 'checkbox', id: 'accordCoche', onchange: (ev) => { commencer.disabled = !ev.target.checked; } }), h('span', {}, 'J\'ai lu ce texte et je suis d\'accord')), commencer))];
}

// ---------- Studio ----------
let prise = null; // { etat: 'attente' | 'micro' | 'reecoute' | 'envoi' | 'reseau', id, campagneId, tacheId, audio, session }
let contexte; // le dernier contexte reçu : l'envoi peut finir après un changement de page
export const priseEnCours = () => Boolean(prise?.audio || prise?.session);
export function quitterStudio() { arreterLecture(); prise?.session?.arreter(); if (prise?.etat === 'attente') prise = null; }
const surStudio = () => location.hash.startsWith('#studio/');
const rafraichir = () => { if (surStudio()) contexte.actualiser(); };

export function studio(ctx) {
  contexte = ctx;
  const { donnees, moi, args, aller } = ctx;
  const c = M.campagneDe(donnees, args[0]);
  if (!c) return null;
  if (prise && prise.campagneId !== c.id && !['reseau', 'envoi'].includes(prise.etat)) prise = null;
  if (!M.campagneOuverte(c.etat)) return campagneArretee(c);
  if (prise?.etat === 'reseau') return horsLigne();
  if (!prise && !M.accordActif(donnees.accords, c.id, moi.id, c.versionId, c.accordTexte)) { aller(`campagnes/${c.id}`); return []; }
  const restantes = M.tachesRestantes(c, donnees.elements, moi.id);
  const tache = (prise && c.taches.find((t) => t.id === prise.tacheId)) || restantes.find((t) => t.id === args[1]) || restantes[0];
  if (!tache) return fini(ctx, c);
  const reprise = aReprendre(donnees, moi, c, tache);
  const etat = prise?.etat || 'pret';
  const total = c.taches.length;
  const aFaire = new Set(restantes.map((t) => t.id));
  const pied = [];
  if (etat === 'pret' || etat === 'attente') {
    pied.push(h('p', { className: 'fort' }, etat === 'attente' ? 'Autorisez le micro…' : microPossible() ? 'Touchez, puis lisez à voix haute' : 'Le micro n\'est pas disponible dans ce navigateur. Ouvrez la page dans Chrome ou Safari.'),
      microPossible() && h('button', { type: 'button', className: 'micro', id: 'demarrer', 'aria-label': 'Commencer l\'enregistrement', disabled: etat === 'attente', clic: () => demarrer(c, tache, reprise) }, icone('voix')),
      h('p', {}, `${M.DUREE_MAX_MS / 1000} secondes au maximum`));
  } else if (etat === 'micro') {
    pied.push(onde([], { id: 'direct' }), h('p', { className: 'fort', id: 'chrono' }, 'Le micro est ouvert'),
      h('button', { type: 'button', className: 'micro', id: 'arreter', 'aria-label': 'Arrêter l\'enregistrement', clic: () => prise.session.arreter() }, icone('stop')));
  } else {
    const { audio } = prise;
    const occupe = etat === 'envoi';
    pied.push(h('p', { className: 'fort' }, 'Réécoutez avant d\'envoyer'),
      lecteur({ cle: `prise-${prise.id}`, id: 'reecouter', cretes: audio.cretes, dureeMs: audio.dureeMs, mime: audio.mime, lireOctets: async () => audio.octets, bloque: occupe }),
      h('div', { className: 'paire' }, bouton('Refaire', { id: 'refaire', genre: 'contour grand', i: 'refaire', disabled: occupe, clic: () => { arreterLecture(); prise = null; rafraichir(); } }),
        bouton(occupe ? 'Envoi…' : 'Envoyer', { id: 'envoyer', genre: 'grand', apres: 'fleche', disabled: occupe, clic: envoyer })));
  }
  return h('section', { className: `studio e-${etat === 'attente' ? 'pret' : etat === 'envoi' ? 'reecoute' : etat}` },
    h('div', { className: 'haut' }, h('a', { href: '#campagnes', className: 'croix', 'aria-label': 'Quitter le studio' }, icone('non')),
      h('div', { className: 'etapes', role: 'img', 'aria-label': `${total - restantes.length} phrases envoyées sur ${total}` }, c.taches.map((t) => h('i', { className: aFaire.has(t.id) ? '' : 'faite' }))),
      h('span', {}, `${c.taches.indexOf(tache) + 1} sur ${total}`)),
    h('div', { className: 'centre' }, h('h1', { className: tache.texte.length > 45 ? 'longue' : '' }, fon(c, tache.texte)), tache.traduction && h('p', {}, tache.traduction),
      reprise?.motif && h('p', { className: 'avis' }, icone('refaire'), h('span', {}, `${reprise.statut === 'a_corriger' ? 'À corriger' : 'À refaire'} : ${reprise.motif}`))),
    h('div', { className: 'commandes' }, pied.filter(Boolean)));
}

/** Élément rejeté ou à corriger que la nouvelle prise remplace par une révision. */
const aReprendre = (donnees, moi, c, tache) => donnees.elements
  .filter((e) => e.campagneId === c.id && e.tacheId === tache.id && e.contributeurId === moi.id && !e.retireLe && !e.suspendu && ['rejete', 'a_corriger'].includes(e.statut))
  .sort(recentes)[0] || null;

function fini({ donnees, moi }, c) {
  const possible = dansCampagne(donnees, moi, c).filter((e) => e.statut === 'envoye').reduce((t, e) => t + e.prix, 0);
  return affiche('soleil', 'merci', `Tout est envoyé, merci ${moi.nom}`, possible ? `Un reviewer va écouter vos voix. Vous pouvez gagner jusqu'à ${fcfa(possible)} de plus sur cette campagne.` : 'Toutes vos voix de cette campagne ont été écoutées.',
    bouton('Choisir une autre campagne', { href: '#campagnes', genre: 'encre grand' }), bouton('Voir mes voix', { href: '#mes-voix', genre: 'contour grand' }),
    bouton('Donner mon avis', { href: '#avis/studio', genre: 'contour grand', i: 'pers' }));
}
const horsLigne = () => affiche('ciel', 'hibiscus', 'Pas de connexion', 'Votre dernière prise est gardée sur ce téléphone. Laissez cette page ouverte : elle partira dès que le réseau revient.',
  bouton('Réessayer maintenant', { id: 'reessayer', genre: 'encre grand', i: 'refaire', clic: envoyer }));

function campagneArretee(c) {
  const message = M.messageCampagneNonOuverte(c.etat);
  const gardee = Boolean(prise?.audio && prise.campagneId === c.id);
  return affiche('soleil', 'soleil', M.libelleEtatCampagne(c.etat),
    gardee ? `${message} Votre enregistrement reste gardé sur ce téléphone : il ne peut plus être envoyé.` : message,
    gardee && bouton('Effacer cet enregistrement', { id: 'effacer-prise', genre: 'contour', clic: () => { prise = null; rafraichir(); } }),
    bouton('Retour aux campagnes', { href: '#campagnes', genre: 'encre grand' }));
}

async function demarrer(c, tache, reprise) {
  arreterLecture();
  const essai = {
    etat: 'attente', id: reprise ? reprise.id : crypto.randomUUID(), revisionId: reprise ? crypto.randomUUID() : null,
    campagneId: c.id, tacheId: tache.id,
  };
  prise = essai;
  rafraichir();
  try {
    const niveaux = Array(40).fill(0);
    const session = await enregistrer((niveau, ecoule) => {
      const barres = $('direct')?.children;
      if (!barres) return;
      niveaux.push(niveau); // l'onde défile de droite à gauche
      niveaux.shift();
      niveaux.forEach((v, i) => { barres[i].style.height = hauteur(v); });
      $('chrono').textContent = `Le micro est ouvert, ${(ecoule / 1000).toFixed(1).replace('.', ',')} s`;
    });
    if (prise !== essai) { session.arreter(); await session.fini.catch(() => {}); return; } // la page a changé pendant la demande d'accès au micro
    prise = { ...essai, etat: 'micro', session };
    rafraichir();
    $('arreter')?.focus({ preventScroll: true });
    const audio = await session.fini;
    prise = { ...essai, etat: 'reecoute', audio };
    if (audio.dureeMs < M.DUREE_MIN_MS) { prise = null; dire('L\'enregistrement est trop court. Recommencez.'); }
  } catch (e) {
    prise = null;
    console.error(e);
    dire(e?.name === 'NotAllowedError' ? 'Micro non autorisé. Autorisez-le dans les réglages du navigateur, puis touchez encore le micro.'
      : e?.name === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'L\'enregistrement a échoué. Réessayez.');
  }
  rafraichir();
}

async function envoyer() {
  if (!prise?.audio || prise.etat === 'envoi') return;
  arreterLecture();
  const { api, donnees } = contexte;
  const envoi = { ...prise, etat: 'envoi' }; // le même identifiant à chaque essai : un renvoi ne crée pas de doublon
  prise = envoi;
  rafraichir();
  try {
    if (envoi.revisionId) await api.corriger({ id: envoi.id, revisionId: envoi.revisionId, audio: envoi.audio });
    else await api.envoyer({ id: envoi.id, campagne: M.campagneDe(donnees, envoi.campagneId), tacheId: envoi.tacheId, audio: envoi.audio });
    prise = null;
    dire('Voix envoyée.');
    if (contexte.args[1] && surStudio()) contexte.aller(`studio/${envoi.campagneId}`);
  } catch (e) {
    console.error(e);
    prise = { ...envoi, etat: e.code === 0 ? 'reseau' : 'reecoute' }; // rien n'est perdu : on peut renvoyer
    if (e.code !== 0) dire(e?.message || 'L\'envoi a échoué. Réessayez.');
  }
  rafraichir();
}
const reprendre = () => { if (prise?.etat === 'reseau') envoyer(); };
addEventListener('online', reprendre);
setInterval(reprendre, 15000); // « online » n'est pas fiable sur tous les téléphones

// ---------- Mes voix et mes gains ----------
let filtre = 'toutes';
export function mesVoix({ donnees, moi, api, actualiser }) {
  const voix = donnees.elements.filter((e) => e.contributeurId === moi.id && !e.retireLe).sort(recentes);
  const recours = donnees.recours || [];
  if (!voix.length) return affiche('soleil', 'soleil', 'Pas encore de voix', 'Vos enregistrements apparaîtront ici, avec la décision du reviewer.', bouton('Voir les campagnes', { href: '#campagnes', genre: 'encre grand' }));
  // Une voix rejetée est « à refaire » tant qu'une nouvelle prise n'a pas été envoyée.
  const etat = (e) => (recours.some((r) => r.elementId === e.id && ['soumis', 'en_examen'].includes(r.statut)) ? 'recours'
    : (e.statut !== 'rejete' ? e.statut
      : voix.some((v) => v.campagneId === e.campagneId && v.tacheId === e.tacheId && v.creeLe > e.creeLe) ? 'rejete' : 'refaire'));
  const compte = (k) => voix.filter((e) => k === 'toutes' || etat(e) === k).length;
  const choix = [['toutes', 'Toutes'], ['accepte', 'Acceptées'], ['envoye', 'En vérification'], ['a_corriger', 'À corriger'], ['refaire', 'À refaire']];
  if (!compte(filtre)) filtre = 'toutes';
  const aCorriger = voix.filter((e) => etat(e) === 'a_corriger');
  const aRefaire = voix.filter((e) => etat(e) === 'refaire');
  const visibles = voix.filter((e) => filtre === 'toutes' || etat(e) === filtre);
  const motifDe = (e) => (e.motif || e.decision?.motif || '').toLowerCase();
  return [h('h1', {}, 'Mes voix'),
    aCorriger.length > 0 && h('section', { className: 'bande f-hibiscus' }, h('div', {}, h('h2', {}, aCorriger.length === 1 ? 'Une voix à corriger' : `${aCorriger.length} voix à corriger`),
      h('p', {}, `« ${phrase(donnees, aCorriger[0]).texte} », campagne ${M.campagneDe(donnees, aCorriger[0].campagneId).titre} : ${motifDe(aCorriger[0])}.`)),
    bouton('Corriger', { href: `#studio/${aCorriger[0].campagneId}/${aCorriger[0].tacheId}`, genre: 'encre', i: 'refaire' })),
    aRefaire.length > 0 && h('section', { className: 'bande f-soleil' }, h('div', {}, h('h2', {}, aRefaire.length === 1 ? 'Une voix à refaire' : `${aRefaire.length} voix à refaire`),
      h('p', {}, `« ${phrase(donnees, aRefaire[0]).texte} », campagne ${M.campagneDe(donnees, aRefaire[0].campagneId).titre} : ${motifDe(aRefaire[0])}.`)),
    bouton('Refaire', { href: `#studio/${aRefaire[0].campagneId}/${aRefaire[0].tacheId}`, genre: 'encre', i: 'refaire' })),
    h('div', { className: 'filtres', role: 'group', 'aria-label': 'Filtrer' }, choix.filter(([k]) => compte(k)).map(([k, nom]) => h('button', { id: `filtre-${k}`, type: 'button', 'aria-pressed': String(k === filtre), clic: () => { filtre = k; actualiser(); } }, `${nom}, ${compte(k)}`))),
    [...donnees.campagnes].reverse().map((c) => {
      const liste = visibles.filter((e) => e.campagneId === c.id);
      const prises = c.taches.length - M.tachesRestantes(c, donnees.elements, moi.id).length;
      return liste.length > 0 && h('section', { className: 'carte' }, h('div', { className: 'titre' }, h('h2', {}, c.titre), h('span', { className: 'doux' }, `${prises} sur ${c.taches.length}`)),
        h('ul', { className: 'lignes' }, liste.map((e) => {
          const recoursElement = recours.filter((r) => r.elementId === e.id);
          const recoursActif = recoursElement.find((r) => ['soumis', 'en_examen'].includes(r.statut));
          const dernierRecours = recoursElement[0];
          const contestable = M.peutContesterDecision(e, recoursElement);
          const ligne = recoursActif
            ? h('small', {}, 'Recours en cours : intégration et somme dues suspendues.')
            : dernierRecours?.statut === 'decide'
              ? h('small', {}, `Recours ${M.libelleResultatRecours(dernierRecours.resultat).toLowerCase()}${dernierRecours.motifDecision ? ` — ${dernierRecours.motifDecision}` : ''}.`)
              : null;
          return h('li', {},
            h('span', { className: 'txt' }, h('b', {}, fon(c, phrase(donnees, e).texte)),
              h('small', {}, [quelJour(e.creeLe), e.statut === 'accepte' ? fcfa(e.prix) : motifDe(e)].filter(Boolean).join(', ')),
              ligne),
            h('div', { className: 'rang' }, pastille(etat(e)),
              contestable && !contestation?.id && bouton('Contester', { id: `contester-${e.id}`, genre: 'texte', i: 'alerte',
                clic: () => { contestation = { id: e.id, typeMotif: 'autre', motif: '', decouvertLe: '' }; actualiser(); } })),
            contestation?.id === e.id && formulaireContestation(e, api, actualiser));
        })));
    }),
    !donnees.conserverVoix && h('p', { className: 'doux' }, 'Le son est effacé une heure après la décision. La phrase, la date et la somme restent.')];
}
const phrase = (donnees, e) => M.campagneDe(donnees, e.campagneId).taches.find((t) => t.id === e.tacheId);

const additionner = (sommes) => sommes.reduce((t, s) => t + s.montant, 0);
export function gains({ donnees, moi }) {
  const miens = donnees.elements.filter((e) => e.contributeurId === moi.id);
  const n = M.compter(miens);
  const sommes = (donnees.sommesDues || []).filter((s) => s.beneficiaireId === moi.id && s.statut !== 'annule');
  const reglements = (donnees.reglements || []).filter((r) => r.beneficiaireId === moi.id);
  const totalDu = additionner(sommes);
  const paye = reglements.reduce((t, r) => t + r.montantRegle - (r.corrige || 0), 0);
  const reste = Math.max(0, totalDu - paye);
  const attendu = miens.filter((e) => e.statut === 'envoye' && !e.retireLe).reduce((t, e) => t + e.prix, 0);
  const lignes = donnees.campagnes.map((c) => ({ c, sommes: sommes.filter((s) => s.campagneId === c.id) })).filter((l) => l.sommes.length);
  return [h('h1', {}, 'Mes gains'),
    h('div', { className: 'gains' }, h('section', { className: 'bloc f-cobalt' }, h('p', { className: 'fort' }, 'Somme due'), h('p', { className: 'montant', id: 'montant' }, nombre(totalDu), h('small', {}, 'FCFA')),
      h('p', {}, `${nombre(n.accepte)} voix acceptée${n.accepte > 1 ? 's' : ''}${paye > 0 ? ` · déjà payé : ${fcfa(paye)}` : ''}`), motif('gains')),
    h('div', { className: 'pile' }, attendu > 0 && h('section', { className: 'bloc f-soleil' }, h('h2', { className: 'gros' }, `+ ${fcfa(attendu)} possibles`), h('p', {}, n.envoye > 1 ? `si vos ${n.envoye} voix en vérification sont acceptées.` : 'si votre voix en vérification est acceptée.')),
      carte('Par campagne', lignes.length ? h('ul', { className: 'lignes' }, lignes.map((l) => h('li', {}, h('i', { className: `trait f-${couleurDe(donnees.campagnes, l.c.id)}` }),
        h('span', { className: 'txt' }, h('b', {}, l.c.titre), h('small', {}, `${l.sommes.length} voix`)), h('b', { className: 'num' }, fcfa(additionner(l.sommes))))))
        : h('p', { className: 'doux' }, 'Vos gains apparaîtront ici dès la première voix acceptée.')),
      sommes.length > 0 && carte('Sommes dues et payées', h('ul', { className: 'lignes' }, sommes.map((s) => h('li', {},
        h('span', { className: 'txt' }, h('b', {}, fcfa(s.montant)), h('small', {}, `barème version ${s.versionNumero ?? ''} · ${M.libelleStatutSommeDue(s.statut)}`)),
        h('b', { className: 'num' }, s.statut === 'regle' ? 'Payé' : M.libelleStatutSommeDue(s.statut))))))),
    reglements.length > 0 && carte('Règlements reçus', h('ul', { className: 'lignes' }, reglements.map((r) => h('li', {},
      h('span', { className: 'txt' }, h('b', {}, fcfa(r.montantRegle - (r.corrige || 0))),
        h('small', {}, `${r.referenceExterne || 'Règlement'} · ${quelJour(r.confirmeLe)}${r.corrige ? ` · corrigé de ${fcfa(r.corrige)}` : ''}`)),
      pastille('accepte')))))),
    h('p', { className: 'doux etroit' }, reste > 0 ? `Reste à recevoir : ${fcfa(reste)}. Le versement se règle avec le responsable de la campagne. ORQELYA calcule la somme et note les règlements, mais n'envoie pas encore l'argent.`
      : 'Tout est réglé. ORQELYA note les règlements, mais n\'envoie pas encore l\'argent.')];
}
