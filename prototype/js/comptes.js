// Connexion, inscription sur invitation et gestion de l'équipe. Chargé seulement avec le serveur.
import { $, h, icone, pluriel } from './dom.js';

const ROLES = { responsable: 'Responsable', reviewer: 'Reviewer', contributeur: 'Contributeur' };
let api;
let outils;
let moi;

const champ = (id, libelle, props, aide) => h('div', {}, h('label', { htmlFor: id }, libelle), h('input', { id, required: true, ...props }), aide && h('small', {}, aide));

/** Attend que la personne soit connectée, puis donne son compte. */
export async function entrer(stockage, contexte) {
  api = stockage;
  outils = contexte;
  const code = new URLSearchParams(location.hash.slice(1)).get('invitation');
  moi = await api.moi();
  if (!moi || code) {
    const { inscriptionOuverte } = await api.reglages();
    await new Promise((fini) => { montrerEntree(code, fini, inscriptionOuverte); });
    moi = await api.moi();
  }
  document.body.classList.remove('seul');
  $('entree').hidden = true;
  $('entree').replaceChildren();
  $('chargement').hidden = false;
  $('compteNom').textContent = moi.nom;
  $('compteRole').textContent = ROLES[moi.role];
  $('compte').hidden = false;
  $('sortir').addEventListener('click', async () => {
    try { await api.deconnecter(); location.reload(); } catch (e) { outils.dire(e.message); }
  });
  $('fermerEquipe').addEventListener('click', () => $('equipeDialogue').close());
  $('equipeDialogue').addEventListener('click', (ev) => { if (ev.target === $('equipeDialogue')) $('equipeDialogue').close(); });
  return moi;
}

async function montrerEntree(code, fini, ouverte, creer = false) {
  const zone = $('entree');
  let invitation = creer ? { role: 'contributeur' } : null;
  let refus = '';
  if (code) try { invitation = await api.lireInvitation(code); } catch (e) { refus = e.message; }
  const oublierLien = () => history.replaceState(null, '', location.pathname);
  if (refus && moi) { oublierLien(); return fini(); } // déjà connecté, lien déjà utilisé
  const erreur = h('p', { className: 'erreur', role: 'alert', hidden: !refus }, refus);
  const secret = h('input', { id: 'eMotDePasse', type: 'password', required: true, maxLength: 128, autocomplete: invitation ? 'new-password' : 'current-password', ...(invitation && { minLength: 10 }) });
  const bouton = h('button', { className: 'plein large' }, invitation ? 'Créer mon compte' : 'Se connecter');
  const form = h('form', {
    id: 'formEntree',
    onsubmit: async (ev) => {
      ev.preventDefault();
      bouton.disabled = true;
      erreur.hidden = true;
      const champs = { courriel: $('eCourriel').value, motDePasse: secret.value };
      try {
        if (invitation) await api.inscrire({ ...champs, ...(code && { code }), nom: $('eNom').value }); else await api.connecter(champs);
        oublierLien();
        fini();
      } catch (e) { erreur.textContent = e.message; erreur.hidden = false; bouton.disabled = false; }
    },
  },
  invitation && champ('eNom', 'Nom ou pseudonyme', { maxLength: 40, autocomplete: 'nickname' }, 'Le responsable le voit. Le reviewer ne le voit pas.'),
  champ('eCourriel', 'Adresse électronique', { type: 'email', maxLength: 200, autocomplete: 'username', inputMode: 'email' }),
  h('div', {}, h('label', { htmlFor: 'eMotDePasse' }, 'Mot de passe'), secret, invitation && h('small', {}, '10 caractères au moins.'),
    h('label', { className: 'case' }, h('input', { type: 'checkbox', onchange: (ev) => { secret.type = ev.target.checked ? 'text' : 'password'; } }), h('span', {}, 'Afficher le mot de passe'))),
  erreur, bouton,
  ouverte && !code && h('button', { type: 'button', className: 'discret', id: 'basculer', clic: () => montrerEntree(null, fini, ouverte, !creer) }, creer ? 'J\'ai déjà un compte' : 'Créer un compte'),
  !invitation && !ouverte && h('p', { className: 'doux' }, 'Pas encore de compte ? Demandez un lien d\'invitation au responsable. Il peut aussi vous donner un nouveau mot de passe.'));
  zone.replaceChildren(h('div', { className: 'porte' }, h('div', { className: 'marque' }, document.querySelector('aside .marque svg').cloneNode(true), h('span', {}, 'ORQELYA')),
    h('div', {}, h('h1', {}, invitation ? 'Créez votre compte' : 'Connexion'),
      invitation && h('p', { className: 'doux' }, creer ? 'Vous pourrez prêter votre voix aux campagnes ouvertes.' : `Cette invitation ouvre un accès ${ROLES[invitation.role].toLowerCase()}.`)), form));
  document.body.classList.add('seul');
  $('chargement').hidden = true;
  zone.hidden = false;
  return undefined;
}

// ---------- Équipe ----------
let nouveau = null; // lien ou mot de passe à transmettre, affiché une fois
let aConfirmer = null; // compte à désactiver, après un premier appui

export function ouvrirEquipe() { nouveau = null; aConfirmer = null; dessiner(); $('equipeDialogue').showModal(); }
export function rafraichir() { if ($('equipeDialogue').open) dessiner(); }

const lienDe = (code) => `${location.origin}/#invitation=${code}`;
async function copier(texte) {
  try { await navigator.clipboard.writeText(texte); outils.dire('Copié.'); } catch { outils.dire('La copie a échoué. Sélectionnez le texte à la main.'); }
}
const agir = (action) => async (ev) => {
  const bouton = ev.currentTarget;
  bouton.disabled = true;
  try { await action(); } catch (e) { $('erreurEquipe').textContent = e.message; $('erreurEquipe').hidden = false; }
  bouton.disabled = false;
};

function dessiner() {
  const { membres, invitations, copieDeSecours, conserverVoix } = outils.dernieres();
  const choix = { role: $('iRole')?.value || 'contributeur', places: $('iPlaces')?.value || '10' };
  const places = h('input', { id: 'iPlaces', inputMode: 'numeric', value: choix.places });
  const role = h('select', { id: 'iRole', onchange: () => { zonePlaces.hidden = role.value !== 'contributeur'; } },
    Object.entries(ROLES).reverse().map(([v, nom]) => h('option', { value: v, selected: v === choix.role }, nom)));
  const zonePlaces = h('div', { hidden: choix.role !== 'contributeur' }, h('label', { htmlFor: 'iPlaces' }, 'Personnes'), places);
  $('equipeCorps').replaceChildren(...[
    conserverVoix && !copieDeSecours && h('p', { className: 'avis' }, icone('alerte'), h('span', {}, 'Les voix n\'ont pas de copie de secours hors du serveur. Réglez-la avant une vraie collecte.')),
    h('p', { className: 'erreur', id: 'erreurEquipe', role: 'alert', hidden: true }),
    h('div', { className: 'inviter' }, h('div', {}, h('label', { htmlFor: 'iRole' }, 'Inviter'), role), zonePlaces,
      h('button', {
        className: 'plein', id: 'inviter', clic: agir(async () => {
          const nombre = role.value === 'contributeur' ? Number(places.value) : 1;
          if (!Number.isInteger(nombre) || nombre < 1 || nombre > 500) throw new Error('Indiquez entre 1 et 500 personnes.');
          const code = await api.inviter(role.value, nombre);
          nouveau = { titre: 'Lien à envoyer, valable 14 jours', texte: lienDe(code) };
          dessiner();
        }),
      }, 'Créer un lien')),
    nouveau && h('div', { className: 'transmettre' }, h('small', {}, nouveau.titre), h('code', { id: 'aTransmettre' }, nouveau.texte),
      h('button', { clic: () => copier(nouveau.texte) }, 'Copier')),
    invitations.length > 0 && h('section', {}, h('h3', {}, 'Liens actifs'), h('ul', { className: 'lignes' }, invitations.map((i) => h('li', {},
      h('span', { className: 'txt' }, h('b', {}, ROLES[i.role]), h('small', {}, `${pluriel(i.places - i.utilisees, 'place')}, jusqu'au ${new Date(i.expireLe).toLocaleDateString('fr-FR')}`)),
      h('button', { className: 'discret', clic: () => copier(lienDe(i.code)) }, 'Copier'),
      h('button', { className: 'discret', clic: agir(() => api.annulerInvitation(i.code)) }, 'Annuler'))))),
    h('section', {}, h('h3', {}, pluriel(membres.length, 'membre')), h('ul', { className: 'lignes' }, membres.map((m) => h('li', { className: 'membre' },
      h('span', { className: 'txt' }, h('b', {}, m.nom), h('small', {}, `${ROLES[m.role]} · ${m.courriel}`)),
      m.role !== 'responsable' && h('button', {
        className: 'discret', clic: agir(async () => {
          nouveau = { titre: `Nouveau mot de passe de ${m.nom}, affiché une seule fois`, texte: await api.nouveauMotDePasse(m.id) };
          dessiner();
          $('equipeCorps').scrollTo(0, 0);
        }),
      }, 'Mot de passe'),
      m.id !== moi.id && h('button', {
        className: 'discret', clic: agir(async () => {
          if (aConfirmer !== m.id) { aConfirmer = m.id; dessiner(); return; }
          aConfirmer = null;
          await api.desactiver(m.id);
        }),
      }, aConfirmer === m.id ? 'Confirmer' : 'Désactiver'))))),
  ].filter(Boolean));
}
