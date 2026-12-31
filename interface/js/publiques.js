// Pages ouvertes à tous : accueil, inscription, invitation, connexion, mot de passe oublié.
import { $, alerte, bouton, champ, h, icone, logo, montrerErreur, motif } from './dom.js';

export function accueil({ reglages }) {
  const cible = reglages.inscriptionOuverte ? '#inscription' : '#connexion';
  const geste = (couleur, titre, texte) => h('li', {}, h('div', { className: `vignette f-${couleur}` }, motif(couleur)), h('h3', {}, titre), h('p', {}, texte));
  const garantie = (i, titre, texte) => h('li', {}, h('span', { className: 'puce' }, icone(i)), h('div', {}, h('h3', {}, titre), h('p', {}, texte)));
  return h('div', { className: 'accueil' },
    h('section', { className: 'heros' },
      h('div', { className: 'entete' }, logo(true), h('div', { className: 'rang' }, reglages.inscriptionOuverte && bouton('Créer un compte', { href: '#inscription', genre: 'filet pc' }), bouton('Se connecter', { href: '#connexion', genre: 'blanc' }))),
      h('div', { className: 'intro' }, h('h1', {}, 'Donnez votre voix au fon.'),
        h('div', {}, h('p', {}, 'Lisez de courtes phrases depuis votre téléphone. Chaque voix acceptée est comptée en FCFA, au prix affiché avant de commencer.'),
          bouton('Prêter ma voix', { href: cible, genre: 'orange grand', i: 'voix' }))),
      motif('hero')),
    h('section', { className: 'gestes' }, h('h2', {}, 'Trois gestes suffisent'), h('ul', {},
      geste('soleil', 'Lisez', 'La phrase apparaît en grand, avec sa traduction. Pas besoin de matériel : le micro du téléphone convient.'),
      geste('hibiscus', 'Réécoutez', 'Vous décidez avant tout envoi. Une hésitation, un bruit ? Refaites la prise autant de fois que vous voulez.'),
      geste('mangue', 'Suivez vos gains', 'Une personne écoute chaque voix. Dès qu\'elle est acceptée, la somme due s\'affiche sur votre compte.'))),
    h('section', { className: 'garanties f-soleil' }, h('h2', {}, 'Votre voix reste la vôtre'), h('ul', {},
      garantie('oui', 'Votre accord d\'abord', 'Chaque campagne explique l\'usage prévu. Sans votre accord, rien n\'est enregistré.'),
      garantie('cadenas', 'Pas de nom dans les fichiers', 'Les voix acceptées portent un identifiant à la place de votre nom.'),
      garantie('refaire', 'Un retrait à tout moment', 'Vous retirez votre accord depuis votre compte et vos voix sont effacées de la plateforme.'))),
    h('footer', {}, h('div', {}, h('h2', {}, 'La première phrase vous attend.'), bouton(reglages.inscriptionOuverte ? 'Créer mon compte' : 'Se connecter', { href: cible, genre: 'orange grand' })),
      h('div', { className: 'mentions' }, h('span', {}, 'ORQELYA, prototype en cours de test'), h('span', {}, 'Vous êtes responsable ou reviewer ? Ouvrez votre lien d\'invitation.'))));
}

const porte = (couleur, ...contenu) => h('div', { className: 'porte' }, h('div', { className: `f-${couleur}` }, motif(couleur)), h('div', {}, logo(), h('div', { className: 'fiche' }, contenu)));

function formulaire({ libelle, neuf, envoyer }, ...avant) {
  const secret = h('input', { id: 'motDePasse', type: 'password', required: true, maxLength: 128, autocomplete: neuf ? 'new-password' : 'current-password', ...(neuf && { minLength: 10, 'aria-describedby': 'motDePasse-aide' }) });
  const valider = bouton(libelle, { type: 'submit', genre: 'grand large' });
  return h('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      valider.disabled = true;
      montrerErreur('');
      try { await envoyer({ courriel: $('courriel').value, motDePasse: secret.value }); } catch (e) { montrerErreur(e.message); valider.disabled = false; }
    },
  }, avant, champ('courriel', 'Adresse e-mail', { type: 'email', required: true, maxLength: 200, autocomplete: 'username', placeholder: 'vous@exemple.com' }),
  h('div', { className: 'champ' }, h('label', { htmlFor: 'motDePasse' }, 'Mot de passe'), secret, neuf && h('small', { id: 'motDePasse-aide' }, '10 caractères au moins.'),
    h('label', { className: 'case' }, h('input', { type: 'checkbox', onchange: (ev) => { secret.type = ev.target.checked ? 'text' : 'password'; } }), h('span', {}, 'Afficher le mot de passe'))),
  alerte(), valider);
}

export const inscription = ({ api, entrer, reglages }) => (reglages.inscriptionOuverte ? porte('cobalt', h('h1', {}, 'Créez votre compte'), h('p', { className: 'doux' }, 'Deux minutes, puis votre première phrase.'),
  formulaire({ libelle: 'Créer mon compte', neuf: true, envoyer: async (c) => { await api.inscrire({ ...c, nom: $('nom').value }); await entrer(); } },
    champ('nom', 'Pseudonyme', { required: true, maxLength: 40, autocomplete: 'nickname', aide: 'Le responsable le voit. Il n\'apparaît jamais dans les fichiers exportés.' })),
  h('p', { className: 'doux' }, 'Déjà un compte ? ', h('a', { href: '#connexion' }, 'Connectez-vous')))
  : porte('cobalt', h('h1', {}, 'Sur invitation'), h('p', { className: 'doux' }, 'Pour créer un compte, ouvrez le lien envoyé par le responsable.'), bouton('Revenir à la connexion', { href: '#connexion', genre: 'contour grand large' })));

const ACCES = {
  responsable: ['equipe', 'à gérer les campagnes avec l\'équipe.'], reviewer: ['casque', 'à écouter les voix et à décider si elles sont acceptées.'], contributeur: ['voix', 'à prêter votre voix.'],
};
export function invitation({ api, entrer, invitation: i, code }) {
  if (i.refus) return porte('hibiscus', h('h1', {}, 'Lien expiré'), h('p', { className: 'doux' }, i.refus), bouton('Aller à la connexion', { href: '#connexion', genre: 'grand large' }));
  const equipe = i.role !== 'contributeur';
  return porte('hibiscus', h('span', { className: 'pastille p-prudence' }, icone(ACCES[i.role][0]), `Accès ${i.role}`),
    h('h1', {}, equipe ? 'Bienvenue dans l\'équipe' : 'Créez votre compte'), h('p', { className: 'doux' }, `${i.de || 'ORQELYA'} vous invite ${ACCES[i.role][1]}`),
    formulaire({ libelle: equipe ? 'Rejoindre l\'équipe' : 'Créer mon compte', neuf: true, envoyer: async (c) => { await api.inscrire({ ...c, code, nom: $('nom').value }); await entrer(); } },
      champ('nom', equipe ? 'Votre nom' : 'Pseudonyme', { required: true, maxLength: 40, autocomplete: 'nickname', aide: equipe ? 'L\'équipe le voit. Les contributeurs ne le voient pas.' : 'Le responsable le voit. Il n\'apparaît jamais dans les fichiers exportés.' })));
}

export const connexion = ({ api, entrer, reglages }) => porte('soleil', h('h1', {}, 'Bon retour'), h('p', { className: 'doux' }, 'Vos phrases et vos gains vous attendent.'),
  formulaire({ libelle: 'Se connecter', envoyer: async (c) => { await api.connecter(c); await entrer(); } }),
  h('p', { className: 'doux' }, h('a', { href: '#oublie' }, 'Mot de passe oublié')),
  reglages.inscriptionOuverte && h('p', { className: 'doux' }, 'Pas encore de compte ? ', h('a', { href: '#inscription' }, 'Créez-le')));

export const oublie = ({ reglages }) => porte('ciel', h('h1', {}, 'Mot de passe oublié'), h('p', { className: 'doux' }, 'Le responsable de votre campagne peut vous donner un nouveau mot de passe. Il ne voit jamais l\'ancien.'),
  h('ol', { className: 'suite' }, ['Écrivez au responsable, avec l\'adresse e-mail de votre compte.', 'Il vous transmet un mot de passe provisoire.', 'Connectez-vous, puis changez-le dans votre compte.'].map((t) => h('li', {}, t))),
  reglages.contact && h('p', { className: 'contact' }, h('small', {}, 'Contact du responsable'), h('b', {}, reglages.contact)),
  bouton('Revenir à la connexion', { href: '#connexion', genre: 'contour grand large' }));
