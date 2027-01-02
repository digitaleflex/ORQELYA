// Démarrage, adresses des pages et navigation.
import { $, affiche, avatar, bouton, h, icone, logo } from './dom.js';
import { ouvrirApi } from './api.js';
import { arreterLecture, peindre } from './lecteur.js';
import * as P from './publiques.js';
import * as C from './contributeur.js';
import * as V from './reviewer.js';
import { apercu } from './responsable-apercu.js';
import { campagne, campagnes } from './responsable-campagnes.js';
import { equipe, historique, quitterEquipe } from './responsable-equipe.js';
import { creation, modification, nouvelleVersion } from './responsable-regles.js';
import { sommes } from './responsable-sommes.js';
import { compte } from './compte.js';
import * as A from './avis.js';

// Chaque adresse a sa page. `fixe` : la page contient un formulaire, une mise à jour des données ne la redessine pas.
// `pleine` : la page prend tout l'écran, sans navigation.
const file = { vue: V.file, titre: 'À vérifier' };
const ecoute = { vue: V.poste, titre: 'Écoute', pleine: true };
const decisions = { vue: V.decisions, titre: 'Mes décisions' };
const recoursRevue = { vue: V.recours, titre: 'Recours' };
const monCompte = { vue: compte, titre: 'Mon compte', fixe: true };
const monAvis = { vue: A.avis, titre: 'Donner mon avis', fixe: true };
const PAGES = {
  public: { accueil: { vue: P.accueil, titre: 'Pour que la technologie comprenne nos langues' }, inscription: { vue: P.inscription, titre: 'Créer un compte' }, connexion: { vue: P.connexion, titre: 'Connexion' }, oublie: { vue: P.oublie, titre: 'Mot de passe oublié', fixe: true }, invitation: { vue: P.invitation, titre: 'Invitation' }, 'mot-de-passe/': { vue: P.nouveauMotDePasse, titre: 'Nouveau mot de passe', fixe: true }, 'verifier-courriel/': { vue: P.verifierCourriel, titre: 'Vérifier mon adresse e-mail', fixe: true } },
  contributeur: {
    campagnes: { vue: C.campagnes, titre: 'Campagnes' }, 'campagnes/': { vue: C.accord, titre: 'Votre accord', fixe: true }, 'studio/': { vue: C.studio, titre: 'Studio', pleine: true }, 'mes-voix': { vue: C.mesVoix, titre: 'Mes voix' }, gains: { vue: C.gains, titre: 'Mes gains' }, compte: monCompte, avis: monAvis, 'avis/': monAvis,
  },
  reviewer: { 'a-verifier': file, 'ecoute/': ecoute, decisions, 'recours/': recoursRevue, compte: monCompte, avis: monAvis, 'avis/': monAvis },
  responsable: {
    apercu: { vue: apercu, titre: 'Vue d\'ensemble' }, campagnes: { vue: campagnes, titre: 'Campagnes' }, 'campagnes/nouvelle': { vue: creation, titre: 'Nouvelle campagne', fixe: true }, 'campagnes/modifier/': { vue: modification, titre: 'Modifier la campagne', fixe: true }, 'campagnes/version/': { vue: nouvelleVersion, titre: 'Nouvelle version', fixe: true }, 'campagnes/': { vue: campagne, titre: 'Campagne' }, sommes: { vue: sommes, titre: 'Sommes dues', fixe: true }, equipe: { vue: equipe, titre: 'Équipe' }, historique: { vue: historique, titre: 'Historique' }, compte: monCompte, avis: monAvis, 'avis/': monAvis,
  },
};
// adresse, texte sur ordinateur, texte sur téléphone, icône
const NAV = {
  contributeur: [['campagnes', 'Campagnes', 'Campagnes', 'voix'], ['mes-voix', 'Mes voix', 'Mes voix', 'onde'], ['gains', 'Mes gains', 'Gains', 'somme']],
  reviewer: [['a-verifier', 'À vérifier', 'À vérifier', 'casque'], ['decisions', 'Décisions', 'Décisions', 'liste']],
  responsable: [['apercu', 'Vue d\'ensemble', 'Accueil', 'grille'], ['campagnes', 'Campagnes', 'Campagnes', 'voix'], ['sommes', 'Sommes dues', 'Sommes', 'somme'], ['equipe', 'Équipe', 'Équipe', 'equipe'], ['historique', 'Historique', 'Historique', 'horloge']],
};

const api = ouvrirApi();
let reglages = { inscriptionOuverte: false, contact: null, envoiCourriel: false };
let moi = null;
let donnees = null;
let invitation = null;
let affichee = null; // adresse dessinée
let incident = null; // le serveur n'a pas répondu au démarrage : « horsLigne » ou « muet »
const aller = (adresse) => { if (location.hash === `#${adresse}`) afficher(); else location.hash = adresse; };

function trouver(role, adresse) {
  const pages = PAGES[role];
  if (pages[adresse]) return { page: pages[adresse], args: [] };
  const morceaux = adresse.split('/');
  for (let n = morceaux.length - 1; n >= 1; n -= 1) {
    const page = pages[`${morceaux.slice(0, n).join('/')}/`];
    if (page) return { page, args: morceaux.slice(n) };
  }
  return null;
}

function dessinerCoque(role, adresse) {
  const coque = $('coque');
  const racine = adresse.split('/')[0];
  const lien = ([cible, long, court, i], classe = '') => h('a', { href: `#${cible}`, className: classe, ...(racine === cible && { 'aria-current': 'page' }) }, h('span', { className: 'rond' }, icone(i)), h('span', { className: 'pc' }, long), h('span', { className: 'tel' }, court));
  coque.replaceChildren(...(role === 'responsable' ? [h('span', { className: 'pc' }, logo(true)), h('span', { className: 'tel' }, logo())] : [logo()]), h('nav', { 'aria-label': 'Navigation' }, NAV[role].map((n) => lien(n)), lien(['compte', 'Compte', 'Compte', 'pers'], 'tel')),
    h('a', { href: '#compte', className: 'moi', 'aria-label': `Mon compte, ${moi.nom}` }, avatar(moi.nom), h('span', { className: 'pc' }, h('b', {}, moi.nom), role === 'responsable' && h('small', {}, 'Responsable'))));
}

function afficher() {
  let adresse = decodeURIComponent(location.hash.slice(1));
  const lienPublic = adresse.startsWith('mot-de-passe/') || adresse.startsWith('verifier-courriel/');
  const role = moi && !lienPublic ? moi.role : 'public';
  if (moi && !donnees && !lienPublic) return;
  if (adresse.startsWith('invitation=')) adresse = invitation ? 'invitation' : '';
  const accueil = Object.keys(PAGES[role])[0];
  // Après la connexion, ou à la racine, chacun arrive sur sa première page.
  if (!adresse || (moi && PAGES.public[adresse]) || (!moi && !PAGES.public[adresse] && ['contributeur', 'reviewer', 'responsable'].some((r) => trouver(r, adresse)))) {
    adresse = moi || !adresse ? accueil : 'connexion';
    if (location.hash) history.replaceState(null, '', `#${adresse}`);
  }
  const trouvee = trouver(moi && adresse === 'invitation' ? 'public' : role, adresse);
  const ctx = { api, moi, donnees, reglages, invitation, code: invitation?.code, args: trouvee?.args || [], incident, reessayer, entrer, relireCompte, aller, actualiser: afficher };
  const contenu = trouvee?.page.vue(ctx) ?? affiche('soleil', 'soleil', 'Cette page n\'existe pas', moi ? 'Le lien est peut-être incomplet. Vos données sont toujours là.' : 'Le lien est peut-être incomplet.', bouton('Revenir à l\'accueil', { href: `#${accueil}`, genre: 'encre grand' }));
  if (Array.isArray(contenu) && !contenu.length) return; // la page a renvoyé vers une autre
  const pleine = !moi || lienPublic || !trouvee || trouvee.page.pleine;
  document.body.className = moi && !lienPublic ? `role-${role}${pleine ? ' pleine' : ''}` : 'publique';
  document.title = `${trouvee?.page.titre || 'Page introuvable'} · ORQELYA`;
  const cible = document.activeElement?.id;
  $('coque').hidden = pleine;
  if (!pleine) dessinerCoque(role, adresse);
  $('page').replaceChildren(...[contenu].flat(2).filter(Boolean));
  if (affichee !== adresse) { affichee = adresse; scrollTo(0, 0); $('page').focus({ preventScroll: true }); } else if (cible && document.activeElement?.id !== cible) $(cible)?.focus({ preventScroll: true }); // garder la place au clavier
  peindre();
}
const redessiner = () => { // de nouvelles données sont arrivées
  const adresse = decodeURIComponent(location.hash.slice(1));
  const publique = !moi || adresse.startsWith('mot-de-passe/') || adresse.startsWith('verifier-courriel/') || adresse === 'oublie';
  const page = (publique ? trouver('public', adresse) : trouver(moi.role, adresse))?.page;
  if (page?.fixe && affichee === adresse) return;
  afficher();
};

addEventListener('hashchange', () => {
  if (location.hash.startsWith('#invitation=')) { location.reload(); return; }
  $('message').hidden = true;
  arreterLecture();
  C.quitterStudio(); // ne jamais laisser le micro ouvert hors du studio
  quitterEquipe();
  if (incident) demarrer(); else afficher();
});
addEventListener('beforeunload', (ev) => { if (C.priseEnCours()) ev.preventDefault(); }); // une prise pas encore envoyée serait perdue

const panne = (reessayer) => {
  $('coque').hidden = true;
  document.body.className = 'publique';
  $('page').replaceChildren(affiche('ciel', 'hibiscus', 'Pas de connexion', 'ORQELYA ne répond pas. Vérifiez votre réseau, puis réessayez.', bouton('Réessayer maintenant', { genre: 'encre grand', i: 'refaire', clic: reessayer })));
};

async function relireCompte() { moi = await api.moi(); if (moi) dessinerCoque(moi.role, location.hash.slice(1)); }
async function entrer() {
  moi = await api.moi();
  invitation = null;
  if (location.hash) history.replaceState(null, '', location.pathname);
  suivre();
}
function suivre() {
  api.observer((d) => { const premier = !donnees; donnees = d; if (premier) afficher(); else redessiner(); }, (e, reessayer) => { console.error(e); panne(reessayer); });
}
/** L'accueil reste lisible, avec un message. Les autres adresses ont besoin du serveur. */
function sansReponse() {
  incident = navigator.onLine ? 'muet' : 'horsLigne';
  if (['', '#accueil'].includes(location.hash)) afficher(); else panne(() => location.reload());
}
async function demarrer() {
  incident = null;
  try {
    [reglages, moi] = await Promise.all([api.reglages(), api.moi()]);
    const code = location.hash.startsWith('#invitation=') && decodeURIComponent(location.hash.slice(12));
    if (code) {
      try { invitation = { ...await api.lireInvitation(code), code }; } catch (e) {
        if (e.code === 0) throw e;
        invitation = moi ? null : { refus: e.message }; // déjà connecté, le lien a déjà servi
      }
      if (invitation) moi = null; // un lien valable sert à créer un autre compte
    }
    if (moi) suivre(); else afficher();
  } catch (e) { console.error(e); sansReponse(); }
}
function reessayer() { if (incident) demarrer(); }
addEventListener('online', reessayer);
demarrer();
