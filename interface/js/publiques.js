// Pages ouvertes à tous : accueil, inscription, invitation, connexion, mot de passe oublié.
import { $, alerte, bouton, champ, h, icone, logo, montrerErreur, motif } from './dom.js';
import { carrousel, defilement } from './carrousel.js';
import { estCourriel } from './domaine.js';

const ETAPES_DEMO = [
  ['mangue', 'Micro ouvert', 'La phrase à lire s\'affiche ici.', 'Et sa traduction, juste en dessous.', 'Terminer'],
  ['ciel', 'Micro fermé', 'Réécoutez-vous.', 'Une hésitation ? Vous refaites la prise autant de fois que vous voulez.', 'Envoyer ma voix'],
  ['soleil', 'Voix envoyée', 'Une personne va vous écouter.', 'Vous suivez sa décision depuis votre compte.', 'Revoir la démonstration'],
];
/** Le studio à essayer sans compte : ni micro, ni appel au serveur. */
function demonstration() {
  let etape = 0;
  const textes = [h('p', { className: 'micro-etat' }), h('p', { className: 'phrase' }), h('p')];
  const suite = bouton('', { genre: 'encre grand', clic: () => { etape = (etape + 1) % ETAPES_DEMO.length; montrer(); } });
  const ecran = h('div', {}, h('div', { role: 'status' }, textes), motif('voix', 170), suite);
  const montrer = () => {
    const [couleur, ...mots] = ETAPES_DEMO[etape];
    ecran.className = `ecran f-${couleur}`;
    [...textes, suite].forEach((el, n) => { el.textContent = mots[n]; });
  };
  montrer();
  return h('section', { className: 'demo', 'aria-label': 'Démonstration du studio' }, ecran, h('p', {}, 'Démonstration : votre micro reste fermé.'));
}

function trajet() {
  const panneau = (couleur, dessin, titre, texte) => h('li', {}, h('div', { className: `panneau f-${couleur}`, 'aria-hidden': 'true' }, dessin), h('div', { className: 'dit' }, h('h3', {}, titre), h('p', {}, texte)));
  const ligne = (nom, valeur) => h('div', {}, h('dt', {}, nom), h('dd', {}, valeur));
  const panneaux = [
    panneau('ciel', [h('p', { className: 'phrase' }, 'La phrase à lire'), h('p', {}, 'Sa traduction en français')], 'Une phrase à lire', 'Chaque campagne fixe ses phrases, l\'usage prévu et le prix d\'une voix.'),
    panneau('mangue', motif('voix', 170), 'Une voix enregistrée', 'Une personne donne son accord, lit la phrase dans sa langue et se réécoute avant d\'envoyer.'),
    panneau('soleil', [motif('voix', 170), h('p', { className: 'choix' }, h('b', {}, 'Accepter'), h('span', {}, 'Refaire'), h('span', {}, 'Rejeter'))], 'Une écoute humaine', 'Une autre personne écoute jusqu\'au bout, puis accepte, refuse ou demande une nouvelle prise.'),
    panneau('cobalt', h('dl', {}, ligne('Texte', 'Phrase 1'), ligne('Campagne', 'Essai en fon'), ligne('Accord', 'Donné'), ligne('Écoute', 'Acceptée')), 'Une donnée traçable', 'La voix acceptée reste liée à son texte, à sa campagne et à l\'accord donné.'),
  ];
  const arrivee = new IntersectionObserver((vues) => vues.forEach((v) => v.target.classList.toggle('vue', v.isIntersecting)), { threshold: 0.35 });
  panneaux.forEach((p) => arrivee.observe(p));
  return h('section', { className: 'trajet' }, carrousel('Une voix, de la phrase à la donnée', 'La même voix, suivie du début à la fin. Exemple fictif.', panneaux, 'ol'));
}

function contactClient(contact) {
  if (!contact) return h('p', {}, 'Nous préparons notre adresse de contact. Elle s\'affichera ici.');
  return h('p', {}, 'Parlez-nous de votre projet', h('b', { className: 'adresse' }, estCourriel(contact) ? h('a', { href: `mailto:${contact}` }, contact) : contact));
}

const INCIDENTS = {
  horsLigne: ['Vous êtes hors ligne.', 'Vous pouvez continuer à lire. Le reste reprendra avec le réseau.'],
  muet: ['ORQELYA ne répond pas pour le moment.', 'Le problème vient de nous. Réessayez dans un instant.'],
};
/** `incident` : le serveur n'a pas répondu. La page reste lisible, sans bouton qui mène à une page fermée. */
export function accueil({ reglages, incident, reessayer }) {
  const participer = (genre, props) => !incident && (reglages.inscriptionOuverte
    ? bouton('Prêter ma voix', { href: '#inscription', genre, ...props }) : bouton('Se connecter', { href: '#connexion', genre, ...props }));
  const liste = (...lignes) => h('ul', {}, lignes.map((l) => h('li', {}, l)));
  const garantie = (titre, texte) => h('li', {}, h('h3', {}, titre), h('p', {}, texte));
  const demande = h('li', { className: 'f-ciel', tabIndex: -1 }, h('h3', {}, 'Vous avez besoin de voix'), h('p', {}, 'Recherche, entreprise ou institution : nous cherchons nos premiers partenaires, en commençant par le fon.'),
    liste('Vous décrivez les phrases, l\'usage prévu et le nombre de voix.', 'Chaque voix est écoutée par une personne avant d\'être retenue.', 'L\'accord de chaque contributeur est enregistré.'),
    !incident && contactClient(reglages.contact));
  const montrerDemande = () => {
    demande.focus({ preventScroll: true });
    // Plus haut que l'écran (téléphone couché), le panneau se lit depuis son titre.
    demande.scrollIntoView({ behavior: defilement(), block: demande.offsetHeight > innerHeight ? 'start' : 'center', inline: 'center' });
  };
  const actions = incident
    ? [h('p', { className: 'avis', role: 'alert' }, icone('alerte'), h('span', {}, h('b', {}, INCIDENTS[incident][0]), ' ', INCIDENTS[incident][1])), bouton('Réessayer', { id: 'agir', genre: 'blanc grand', i: 'refaire', clic: reessayer })]
    : [h('div', { className: 'choisir' }, participer('blanc grand', { id: 'agir', i: reglages.inscriptionOuverte && 'voix' }), reglages.contact && bouton('Obtenir des voix', { genre: 'filet grand', clic: montrerDemande })),
      h('p', {}, reglages.inscriptionOuverte ? 'Vous vous réécoutez avant chaque envoi. Vous arrêtez quand vous voulez.' : 'Les comptes se créent sur invitation pour le moment.')];
  return h('div', { className: 'accueil' },
    h('section', { className: 'heros f-cobalt' },
      h('div', { className: 'entete' }, logo(true), !incident && bouton('Se connecter', { href: '#connexion', genre: 'filet' })),
      h('div', { className: 'propos' }, h('h1', {}, 'Pour que la technologie comprenne nos langues.'),
        h('p', { className: 'vision' }, 'ORQELYA réunit des personnes qui prêtent leur voix et des équipes qui ont besoin de données fiables en langues africaines. Nous commençons par le fon.'), actions),
      demonstration()),
    trajet(),
    h('section', { className: 'facons' }, carrousel('Deux façons de participer', null, [
      h('li', { className: 'f-soleil' }, h('h3', {}, 'Vous prêtez votre voix'), h('p', {}, 'Vous parlez fon ? C\'est la première langue ouverte. Votre téléphone suffit.'),
        liste('Vous lisez de courtes phrases, affichées avec leur traduction.', ['Le prix d\'une voix est affiché avant de commencer. ', h('b', {}, 'Pendant les essais, rien n\'est versé.')], 'Vous suivez chaque décision et la somme calculée.'),
        participer('encre grand')), demande])),
    h('section', { className: 'garanties' }, carrousel('Votre voix reste la vôtre', null, [
      garantie('Votre accord d\'abord', 'Chaque campagne explique l\'usage prévu. Sans votre accord, rien n\'est enregistré.'),
      garantie('Pas de nom dans les fichiers', 'Les voix acceptées portent un identifiant à la place de votre nom.'),
      garantie('Un retrait à tout moment', 'Vous retirez votre accord depuis votre compte, et vos voix sont effacées de la plateforme.')])),
    h('section', { className: 'avancement' }, carrousel('Où en est ORQELYA', 'La plateforme est un prototype en cours de test. Pendant les essais, aucun argent n\'est versé.', [
      h('li', {}, h('h3', {}, 'À l\'essai aujourd\'hui'), liste('Enregistrer sa voix depuis un téléphone', 'Écouter et accepter chaque voix', 'Calculer la somme due à chacun')),
      h('li', {}, h('h3', {}, 'Prévu ensuite'), liste('Payer les contributeurs', 'Livrer les premiers jeux de données', 'Ouvrir d\'autres langues africaines'))])),
    h('section', { className: 'conclusion f-cobalt' }, h('div', {}, h('h2', {}, 'Commencez par une seule phrase.'), participer('blanc grand')), motif('hero')),
    h('footer', {}, logo(true), h('p', {}, 'Vous avez reçu une invitation de l\'équipe ? Ouvrez le lien pour créer votre compte.')));
}

const porte = (couleur, ...contenu) => h('div', { className: 'porte' }, h('div', { className: `f-${couleur}` }, motif(couleur)), h('div', {}, logo(), h('div', { className: 'fiche' }, contenu)));

function formulaire({ libelle, neuf, envoyer }, ...avant) {
  const secret = h('input', { id: 'motDePasse', type: 'password', required: true, maxLength: 128, autocomplete: neuf ? 'new-password' : 'current-password', ...(neuf && { minLength: 12, 'aria-describedby': 'motDePasse-aide' }) });
  const valider = bouton(libelle, { type: 'submit', genre: 'grand large' });
  return h('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      valider.disabled = true;
      montrerErreur('');
      try { await envoyer({ courriel: $('courriel').value, motDePasse: secret.value }); valider.disabled = false; } catch (e) { montrerErreur(e.message); valider.disabled = false; }
    },
  }, avant, champ('courriel', 'Adresse e-mail', { type: 'email', required: true, maxLength: 200, autocomplete: 'username', placeholder: 'vous@exemple.com' }),
  h('div', { className: 'champ' }, h('label', { htmlFor: 'motDePasse' }, 'Mot de passe'), secret, neuf && h('small', { id: 'motDePasse-aide' }, '12 caractères au moins.'),
    h('label', { className: 'case' }, h('input', { type: 'checkbox', onchange: (ev) => { secret.type = ev.target.checked ? 'text' : 'password'; } }), h('span', {}, 'Afficher le mot de passe'))),
  alerte(), valider);
}

function verificationRequise(api) {
  const retour = h('small', { className: 'doux' });
  const renvoyer = bouton('Renvoyer le lien de vérification', {
    genre: 'contour',
    clic: async (ev) => {
      ev.currentTarget.disabled = true;
      retour.textContent = '';
      try { await api.renvoyerVerificationCourriel($('courriel').value); retour.textContent = 'Lien renvoyé.'; }
      catch (e) { retour.textContent = e.message; }
      finally { ev.currentTarget.disabled = false; }
    },
  });
  return h('div', { hidden: true },
    h('p', { className: 'avis' }, icone('horloge'), h('span', {}, 'Votre compte est créé. Ouvrez le lien reçu par e-mail pour vérifier votre adresse, puis connectez-vous.')),
    h('div', { className: 'rang' }, renvoyer, retour));
}

export const inscription = ({ api, entrer, reglages }) => {
  if (!reglages.inscriptionOuverte) return porte('cobalt', h('h1', {}, 'Sur invitation'), h('p', { className: 'doux' }, 'Pour créer un compte, ouvrez le lien envoyé par le responsable.'), bouton('Revenir à la connexion', { href: '#connexion', genre: 'contour grand large' }));
  const message = verificationRequise(api);
  const form = formulaire({ libelle: 'Créer mon compte', neuf: true, envoyer: async (c) => {
    const r = await api.inscrire({ ...c, nom: $('nom').value });
    if (r?.verificationRequise) { form.hidden = true; message.hidden = false; } else await entrer();
  } }, champ('nom', 'Pseudonyme', { required: true, maxLength: 40, autocomplete: 'nickname', aide: 'Le responsable le voit. Il n\'apparaît jamais dans les fichiers exportés.' }));
  return porte('cobalt', h('h1', {}, 'Créez votre compte'), h('p', { className: 'doux' }, 'Deux minutes, puis votre première phrase.'), form, message,
    h('p', { className: 'doux' }, 'Déjà un compte ? ', h('a', { href: '#connexion' }, 'Connectez-vous')));
};

const ACCES = {
  responsable: ['equipe', 'à gérer les campagnes avec l\'équipe.'], reviewer: ['casque', 'à écouter les voix et à décider si elles sont acceptées.'], contributeur: ['voix', 'à prêter votre voix.'],
};
export function invitation({ api, entrer, invitation: i, code }) {
  if (i.refus) return porte('hibiscus', h('h1', {}, 'Lien expiré'), h('p', { className: 'doux' }, i.refus), bouton('Aller à la connexion', { href: '#connexion', genre: 'grand large' }));
  const equipe = i.role !== 'contributeur';
  const message = verificationRequise(api);
  const form = formulaire({ libelle: equipe ? 'Rejoindre l\'équipe' : 'Créer mon compte', neuf: true, envoyer: async (c) => {
    const r = await api.inscrire({ ...c, code, nom: $('nom').value });
    if (r?.verificationRequise) { form.hidden = true; message.hidden = false; } else await entrer();
  } }, champ('nom', equipe ? 'Votre nom' : 'Pseudonyme', { required: true, maxLength: 40, autocomplete: 'nickname', aide: equipe ? 'L\'équipe le voit. Les contributeurs ne le voient pas.' : 'Le responsable le voit. Il n\'apparaît jamais dans les fichiers exportés.' }));
  return porte('hibiscus', h('span', { className: 'pastille p-prudence' }, icone(ACCES[i.role][0]), `Accès ${i.role}`),
    h('h1', {}, equipe ? 'Bienvenue dans l\'équipe' : 'Créez votre compte'), h('p', { className: 'doux' }, `${i.de || 'ORQELYA'} vous invite ${ACCES[i.role][1]}`), form, message);
}

export const connexion = ({ api, entrer, reglages }) => porte('soleil', h('h1', {}, 'Bon retour'), h('p', { className: 'doux' }, 'Vos phrases et vos gains vous attendent.'),
  formulaire({ libelle: 'Se connecter', envoyer: async (c) => { await api.connecter(c); await entrer(); } }),
  h('p', { className: 'doux' }, h('a', { href: '#oublie' }, 'Mot de passe oublié')),
  reglages.inscriptionOuverte && h('p', { className: 'doux' }, 'Pas encore de compte ? ', h('a', { href: '#inscription' }, 'Créez-le')));

export const oublie = ({ api, reglages }) => {
  const retour = bouton('Revenir à la connexion', { href: '#connexion', genre: 'contour grand large' });
  if (!reglages.envoiCourriel) return porte('ciel', h('h1', {}, 'Mot de passe oublié'), h('p', { className: 'doux' }, 'Le responsable de votre campagne peut vous donner un nouveau mot de passe. Il ne voit jamais l\'ancien.'),
    h('ol', { className: 'suite' }, ['Écrivez au responsable, avec l\'adresse e-mail de votre compte.', 'Il vous transmet un mot de passe provisoire.', 'Connectez-vous, puis changez-le dans votre compte.'].map((t) => h('li', {}, t))),
    reglages.contact && h('p', { className: 'contact' }, h('small', {}, 'Contact du responsable'), h('b', {}, reglages.contact)), retour);
  // La réponse affichée est toujours la même, que l'adresse ait un compte ou non.
  const reponse = h('p', { className: 'doux', role: 'status', hidden: true }, 'Si cette adresse correspond à un compte, un lien pour choisir un nouveau mot de passe vient d\'être envoyé. Il est valable 30 minutes.');
  const valider = bouton('Recevoir le lien', { type: 'submit', genre: 'grand large' });
  const form = h('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      valider.disabled = true;
      montrerErreur('', 'erreurOublie');
      try { await api.motDePasseOublie($('courriel').value); ev.target.reset(); reponse.hidden = false; }
      catch (e) { montrerErreur(e.message, 'erreurOublie'); }
      valider.disabled = false;
    },
  }, champ('courriel', 'Adresse e-mail', { type: 'email', required: true, maxLength: 200, autocomplete: 'username', placeholder: 'vous@exemple.com' }),
  alerte('', 'erreurOublie'), reponse, valider);
  return porte('ciel', h('h1', {}, 'Mot de passe oublié'), h('p', { className: 'doux' }, 'Écrivez l\'adresse de votre compte. Si elle correspond à un compte, vous recevrez un lien valable 30 minutes pour choisir un nouveau mot de passe.'), form,
    reglages.contact && h('p', { className: 'contact' }, h('small', {}, 'Contact du responsable'), h('b', {}, reglages.contact)), retour);
};

export function nouveauMotDePasse({ api, args }) {
  const jeton = args[0] || '';
  const retour = bouton('Aller à la connexion', { href: '#connexion', genre: 'grand large' });
  if (!jeton) return porte('ciel', h('h1', {}, 'Lien incomplet'), h('p', { className: 'doux' }, 'Ce lien ne contient pas de jeton. Demandez un nouveau lien depuis « Mot de passe oublié ».'), retour);
  const reussi = h('div', { hidden: true }, h('p', { className: 'doux' }, 'Votre mot de passe est changé. Les autres sessions sont fermées.'), retour);
  const valider = bouton('Changer le mot de passe', { type: 'submit', genre: 'grand large' });
  const form = h('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      const nouveau = $('nouveauSecret').value;
      if (nouveau !== $('confirmeSecret').value) { montrerErreur('Les deux mots de passe ne correspondent pas.', 'erreurNouveau'); return; }
      valider.disabled = true;
      montrerErreur('', 'erreurNouveau');
      try {
        await api.nouveauMotDePasseParLien(jeton, nouveau);
        form.hidden = true; reussi.hidden = false;
      } catch (e) { montrerErreur(e.message, 'erreurNouveau'); }
      valider.disabled = false;
    },
  }, champ('nouveauSecret', 'Nouveau mot de passe', { type: 'password', required: true, minLength: 12, maxLength: 128, autocomplete: 'new-password', aide: '12 caractères au moins.' }),
  champ('confirmeSecret', 'Confirmez le mot de passe', { type: 'password', required: true, minLength: 12, maxLength: 128, autocomplete: 'new-password' }),
  alerte('', 'erreurNouveau'), valider);
  return porte('ciel', h('h1', {}, 'Nouveau mot de passe'), h('p', { className: 'doux' }, 'Choisissez un nouveau mot de passe. Ce lien ne sert qu\'une fois et ferme vos autres sessions.'), form, reussi);
}

export function verifierCourriel({ api, args }) {
  const jeton = args[0] || '';
  const retour = bouton('Se connecter', { href: '#connexion', genre: 'grand large' });
  const zone = h('div', {}, h('p', { className: 'doux' }, 'Vérification en cours…'));
  if (!jeton) zone.replaceChildren(h('p', { className: 'doux' }, 'Ce lien est incomplet.'), bouton('Revenir à la connexion', { href: '#connexion', genre: 'grand large' }));
  else api.verifierCourriel(jeton).then(() => {
    zone.replaceChildren(h('p', { className: 'doux' }, 'Votre adresse e-mail est vérifiée. Vous pouvez vous connecter.'), retour);
  }).catch((e) => {
    zone.replaceChildren(h('p', { className: 'doux' }, e.message), bouton('Revenir à la connexion', { href: '#connexion', genre: 'grand large' }));
  });
  return porte('cobalt', h('h1', {}, 'Vérifier mon adresse e-mail'), zone);
}
