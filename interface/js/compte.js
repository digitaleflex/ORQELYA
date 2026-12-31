// Mon compte : profil, mot de passe, accords donnés et déconnexion.
import * as M from './domaine.js';
import { $, alerte, bouton, carte, champ, dire, essayer, h, icone, jour, montrerErreur } from './dom.js';

export function compte({ api, moi, donnees, actualiser, relireCompte }) {
  const envoi = (id, action) => async (ev) => {
    ev.preventDefault();
    const b = ev.target.querySelector('button');
    b.disabled = true;
    montrerErreur('', id);
    try { await action(ev.target); } catch (e) { montrerErreur(e.message, id); }
    b.disabled = false;
  };
  // Le mot de passe n'est demandé que si l'adresse change, car elle sert à se connecter.
  const preuve = champ('pPreuve', 'Mot de passe actuel', { type: 'password', autocomplete: 'current-password', maxLength: 128, aide: 'Demandé pour changer d\'adresse.' });
  preuve.hidden = true;
  const profil = h('form', {
    onsubmit: envoi('erreurProfil', async () => {
      await api.modifierProfil({ nom: $('pNom').value, courriel: $('pCourriel').value, ...(!preuve.hidden && { motDePasse: $('pPreuve').value }) });
      await relireCompte();
      dire('Profil enregistré.');
    }),
  }, champ('pNom', moi.role === 'contributeur' ? 'Pseudonyme' : 'Nom', { value: moi.nom, required: true, maxLength: 40, autocomplete: 'nickname' }),
  champ('pCourriel', 'Adresse e-mail', { value: moi.courriel, type: 'email', required: true, maxLength: 200, autocomplete: 'email', oninput: (ev) => { preuve.hidden = ev.target.value.trim().toLowerCase() === moi.courriel; } }),
  preuve, alerte('', 'erreurProfil'), bouton('Enregistrer', { type: 'submit' }));
  const secret = h('form', {
    onsubmit: envoi('erreurSecret', async (f) => {
      await api.changerMotDePasse($('pActuel').value, $('pNouveau').value);
      f.reset();
      dire('Mot de passe changé.');
    }),
  }, champ('pActuel', 'Mot de passe actuel', { type: 'password', required: true, maxLength: 128, autocomplete: 'current-password' }),
  champ('pNouveau', 'Nouveau mot de passe', { type: 'password', required: true, minLength: 12, maxLength: 128, autocomplete: 'new-password', aide: '12 caractères au moins. Vos autres appareils seront déconnectés.' }),
  alerte('', 'erreurSecret'), bouton('Changer le mot de passe', { type: 'submit', genre: 'contour' }));

  const accords = donnees.accords.filter((a) => a.contributeurId === moi.id && !a.retireLe);
  let confirme = null; // premier appui sur « Retirer »
  const retirer = (a) => {
    const b = bouton('Retirer', {
      genre: 'texte danger', 'aria-label': `Retirer mon accord pour ${M.campagneDe(donnees, a.campagneId)?.titre}`, clic: () => {
        if (confirme !== b) {
          if (confirme) confirme.textContent = 'Retirer';
          confirme = b;
          b.textContent = 'Effacer mes voix ?';
          b.setAttribute('aria-label', 'Confirmer : effacer mes voix et retirer mon accord');
          setTimeout(() => { if (confirme === b) { confirme = null; b.textContent = 'Retirer'; } }, 6000);
          return;
        }
        essayer(async () => {
          b.disabled = true;
          await api.retirerAccord(a.campagneId);
          dire('Votre accord est retiré et vos voix sont effacées.');
          actualiser();
        });
      },
    });
    return h('li', {}, h('span', { className: 'txt' }, h('b', {}, M.campagneDe(donnees, a.campagneId)?.titre || ''), h('small', {}, `Donné le ${jour(a.donneLe)}`)), b);
  };
  const verifier = moi.courrielVerifie === false
    ? h('div', {}, h('p', { className: 'avis' }, icone('alerte'), h('span', {}, 'Votre adresse e-mail n\'est pas encore vérifiée.')),
      bouton('Renvoyer le lien de vérification', { genre: 'contour', clic: (ev) => essayer(async () => {
        ev.currentTarget.disabled = true;
        try { await api.renvoyerVerification(); dire('Lien de vérification envoyé.'); } finally { ev.currentTarget.disabled = false; }
      }) }))
    : null;
  return [h('h1', {}, 'Mon compte'),
    h('div', { className: 'colonnes' }, carte('Profil', profil, verifier), carte('Mot de passe', secret),
      moi.role === 'contributeur' && carte('Mes accords', h('p', { className: 'doux' }, accords.length
        ? 'Le retrait efface vos voix de la campagne. Les sommes déjà acceptées vous restent dues.' : 'Vous n\'avez pas d\'accord en cours.'), h('ul', { className: 'lignes' }, accords.map(retirer))),
      carte('Votre avis', h('p', { className: 'doux' }, 'Dites ce qui marche et ce qui bloque, en moins d\'une minute. Vous verrez exactement ce qui part avec votre texte.'),
        bouton('Donner mon avis', { href: '#avis/compte', genre: 'encre', i: 'pers' }))),
    h('div', {}, bouton('Se déconnecter', { id: 'sortir', genre: 'contour', i: 'sortir', clic: () => essayer(async () => { await api.deconnecter(); location.hash = ''; location.reload(); }) }))];
}
