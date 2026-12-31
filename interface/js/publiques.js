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
