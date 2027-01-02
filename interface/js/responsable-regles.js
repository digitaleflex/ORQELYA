// Création, modification et nouvelle version des règles d'une campagne.
import * as M from './domaine.js';
import { $, alerte, bouton, carte, champ, dire, h, icone, memoire, montrerErreur, pluriel } from './dom.js';

const CHAMPS = ['fTitre', 'fDescription', 'fLangue', 'fPrix', 'fPhrases', 'fAccord', 'fReviewersRequis', 'fDelaiRecours'];
const phrasesDe = (campagne) => campagne.taches.map((t) => (t.traduction ? `${t.texte} | ${t.traduction}` : t.texte)).join('\n');
const champPolitiqueRevue = (prefixe, campagne = null, valeurs = null) => {
  const reviewers = String(campagne?.reviewersRequis ?? valeurs?.reviewersRequis ?? 1);
  const delai = String(campagne?.delaiRecoursJours ?? valeurs?.delaiRecours ?? 14);
  return [
    h('div', { className: 'champ' }, h('label', { htmlFor: `${prefixe}ReviewersRequis` }, 'Reviewers requis par voix'),
      h('select', { id: `${prefixe}ReviewersRequis` },
        h('option', { value: '1', selected: reviewers === '1' }, 'Un reviewer'),
        h('option', { value: '2', selected: reviewers === '2' }, 'Deux reviewers (double revue)'))),
    h('div', { className: 'champ' }, h('label', { htmlFor: `${prefixe}DelaiRecours` }, 'Délai de recours (jours)'),
      h('input', { id: `${prefixe}DelaiRecours`, type: 'number', min: 1, max: 30, value: delai })),
  ];
};

function formulaireCampagne({ donnees, api, aller, campagne = null }) {
  const modele = donnees.conserverVoix ? M.MODELE_ACCORD : M.MODELE_ACCORD_COURT;
  // Le brouillon de création survit à un rechargement de la page.
  const b = campagne ? {} : (memoire.lire('brouillon') || {});
  const initial = campagne ? {
    fTitre: campagne.titre, fDescription: campagne.description || '', fLangue: campagne.langue, fPrix: String(campagne.prix),
    fPhrases: phrasesDe(campagne), fAccord: campagne.accordTexte,
    fReviewersRequis: String(campagne.reviewersRequis ?? 1), fDelaiRecours: String(campagne.delaiRecoursJours ?? 14),
  } : b;
  const v = (id, defaut = '') => initial[id] ?? defaut;
  const compte = h('output', { id: 'nbPhrases' });
  const phrase = h('p', { className: 'phrase' });
  const traduction = h('p', {});
  const etapes = h('div', { className: 'etapes' });
  const phrases = champ('fPhrases', '', { zone: true, rows: 6, value: v('fPhrases'), placeholder: 'Awanu kaka | Merci beaucoup', aide: 'Une phrase par ligne. Ajoutez la traduction après une barre verticale.' });
  phrases.querySelector('label').append(compte);
  const relus = h('input', { type: 'checkbox', id: 'fRelus', checked: campagne ? Boolean(campagne.textesRelus) : Boolean(b.relus) });
  const montrer = () => {
    const taches = M.lirePhrases(phrases.querySelector('textarea').value);
    compte.textContent = pluriel(taches.length, 'phrase');
    phrase.textContent = taches[0]?.texte || 'Votre première phrase';
    traduction.textContent = taches[0]?.traduction || '';
    etapes.replaceChildren(...Array.from({ length: Math.min(12, Math.max(1, taches.length)) }, () => h('i', {})));
  };
  const champs = () => ({
    titre: $('fTitre').value, description: $('fDescription').value, langue: $('fLangue').value, prix: $('fPrix').value,
    phrases: $('fPhrases').value, textesRelus: relus.checked, accordTexte: $('fAccord').value,
    reviewersRequis: Number($('fReviewersRequis').value), delaiRecoursJours: Number($('fDelaiRecours').value),
  });
  const valider = bouton(campagne ? 'Enregistrer les modifications' : 'Créer la campagne', { type: 'submit', genre: 'grand' });
  const form = h('form', {
    className: 'pile', id: 'formCampagne', noValidate: true,
    oninput: () => {
      montrer(); montrerErreur('');
      if (!campagne) memoire.garder('brouillon', { ...Object.fromEntries(CHAMPS.map((id) => [id, $(id).value])), relus: relus.checked });
    },
    onsubmit: async (ev) => {
      ev.preventDefault();
      valider.disabled = true;
      try {
        if (campagne) {
          await api.modifierCampagne(campagne.id, champs());
          dire('Campagne enregistrée.');
          aller(`campagnes/${campagne.id}`);
        } else {
          const id = await api.creerCampagne(champs());
          memoire.garder('brouillon', null);
          aller(`campagnes/${id}`);
          dire('Campagne créée.', { libelle: 'Inviter des contributeurs', faire: () => aller('equipe') });
        }
      } catch (e) { montrerErreur(e.message); valider.disabled = false; }
    },
  }, carte('L\'essentiel', champ('fTitre', 'Titre', { value: v('fTitre'), maxLength: 100, autocomplete: 'off', placeholder: 'Salutations du matin' }),
    champ('fDescription', 'Présentation, en une phrase', { value: v('fDescription'), maxLength: 160, autocomplete: 'off', placeholder: 'Se saluer, prendre des nouvelles, remercier.' }),
    h('div', { className: 'duo' }, champ('fLangue', 'Langue', { value: v('fLangue', 'fon'), maxLength: 40, autocomplete: 'off' }), champ('fPrix', 'Prix par voix acceptée', { value: v('fPrix', '100'), inputMode: 'numeric', autocomplete: 'off', suffixe: 'FCFA' }))),
  carte('Revue et recours', h('div', { className: 'duo' }, ...champPolitiqueRevue('f', campagne,
    { reviewersRequis: v('fReviewersRequis', '1'), delaiRecours: v('fDelaiRecours', '14') })),
    h('p', { className: 'doux' }, 'Deux reviewers décident indépendamment ; un troisième avis tranche un désaccord. Un recours motivé est ouvert au contributeur dans ce délai.')),
  carte('Les phrases à lire', phrases, h('label', { className: 'case' }, relus, h('span', {}, 'Un locuteur de cette langue a relu ces phrases'))),
  carte('L\'accord des contributeurs', champ('fAccord', 'Texte de l\'accord', { zone: true, rows: 7, maxLength: 5000, value: v('fAccord', modele) || modele, aide: campagne ? 'Vous pouvez encore le modifier tant que la campagne n\'est pas ouverte.' : 'Complétez les parties entre crochets et faites relire ce texte par un juriste. Il ne changera plus après la création.' })),
  alerte(), h('div', {}, valider));
  montrer();
  const apercu = h('div', { className: 'exemple', 'aria-hidden': 'true' }, h('p', { className: 'fort' }, 'Ce que verra le contributeur'),
    h('div', { className: 'telephone f-cobalt' }, etapes, h('div', {}, phrase, traduction), h('span', { className: 'micro' }, icone('voix'))));
  return { form, apercu };
}

function vueFormulaireCampagne({ donnees, api, aller, campagne = null }) {
  const { form, apercu } = formulaireCampagne({ donnees, api, aller, campagne });
  const retour = campagne
    ? h('a', { className: 'retour', href: `#campagnes/${campagne.id}` }, icone('retour'), 'Campagne')
    : h('a', { className: 'retour', href: '#campagnes' }, icone('retour'), 'Campagnes');
  return [retour, h('h1', {}, campagne ? 'Modifier la campagne' : 'Nouvelle campagne'), h('div', { className: 'creation' }, form, apercu)];
}

export function creation({ donnees, api, aller }) {
  return vueFormulaireCampagne({ donnees, api, aller });
}

export function modification({ donnees, api, aller, args }) {
  const c = M.campagneDe(donnees, args[0]);
  if (!c) return null;
  if (!M.campagneModifiable(c.etat)) {
    return [h('a', { className: 'retour', href: `#campagnes/${c.id}` }, icone('retour'), c.titre), h('h1', {}, 'Modifier la campagne'),
      h('p', { className: 'doux' }, 'Une campagne ne se modifie plus une fois ouverte.')];
  }
  return vueFormulaireCampagne({ donnees, api, aller, campagne: c });
}

/** Une nouvelle version des règles ne s'applique qu'après sa date d'effet, et un autre responsable l'approuve. */
export function nouvelleVersion({ donnees, api, aller, args }) {
  const c = M.campagneDe(donnees, args[0]);
  if (!c) return null;
  const retour = h('a', { className: 'retour', href: `#campagnes/${c.id}` }, icone('retour'), c.titre);
  if (!['open', 'paused'].includes(c.etat)) {
    return [retour, h('h1', {}, 'Nouvelle version'), h('p', { className: 'doux' }, 'Une nouvelle version s\'ajoute à une campagne ouverte ou en pause.')];
  }
  const demain = new Date(Date.now() + 24 * 3600 * 1000);
  const dateParDefaut = new Date(demain.getTime() - demain.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const relus = h('input', { type: 'checkbox', id: 'vRelus', checked: Boolean(c.textesRelus) });
  const valider = bouton('Proposer la version', { type: 'submit', genre: 'grand', id: 'proposer-version' });
  const champs = () => {
    const valeurDate = $('vDateEffet').value;
    return {
      titre: $('vTitre').value, description: $('vDescription').value, langue: $('vLangue').value, prix: $('vPrix').value,
      phrases: $('vPhrases').value, textesRelus: relus.checked, accordTexte: $('vAccord').value, motif: $('vMotif').value,
      reviewersRequis: Number($('vReviewersRequis').value), delaiRecoursJours: Number($('vDelaiRecours').value),
      dateEffet: valeurDate ? new Date(valeurDate).toISOString() : '',
    };
  };
  const form = h('form', {
    className: 'pile', id: 'formVersion', noValidate: true,
    oninput: () => montrerErreur(''),
    onsubmit: async (ev) => {
      ev.preventDefault();
      valider.disabled = true;
      try {
        await api.proposerVersion(c.id, champs());
        dire('Nouvelle version proposée. Un autre responsable doit l\'approuver.');
        aller(`campagnes/${c.id}`);
      } catch (e) { montrerErreur(e.message); valider.disabled = false; }
    },
  },
  carte('La nouvelle version', champ('vTitre', 'Titre', { value: c.titre, maxLength: 100, autocomplete: 'off' }),
    champ('vDescription', 'Présentation, en une phrase', { value: c.description || '', maxLength: 160, autocomplete: 'off' }),
    h('div', { className: 'duo' }, champ('vLangue', 'Langue', { value: c.langue, maxLength: 40, autocomplete: 'off' }), champ('vPrix', 'Prix par voix acceptée', { value: String(c.prix), inputMode: 'numeric', autocomplete: 'off', suffixe: 'FCFA' }))),
  carte('Revue et recours', h('div', { className: 'duo' }, ...champPolitiqueRevue('v', c))),
  carte('Les phrases à lire', champ('vPhrases', '', { zone: true, rows: 6, value: phrasesDe(c), placeholder: 'Awanu kaka | Merci beaucoup', aide: 'Une phrase par ligne. Ajoutez la traduction après une barre verticale.' }),
    h('label', { className: 'case' }, relus, h('span', {}, 'Un locuteur de cette langue a relu ces phrases'))),
  carte('L\'accord des contributeurs', champ('vAccord', 'Texte de l\'accord', { zone: true, rows: 7, maxLength: 5000, value: c.accordTexte, aide: 'Si le texte change, les contributeurs devront donner leur accord de nouveau pour les nouveaux envois.' })),
  carte('Le motif et la date d\'effet', champ('vMotif', 'Motif du changement', { value: '', maxLength: 500, autocomplete: 'off', required: true }),
    champ('vDateEffet', 'Date d\'effet', { type: 'datetime-local', value: dateParDefaut, required: true, aide: 'Dans le futur. Les enregistrements déjà envoyés gardent la version précédente.' })),
  alerte(), h('div', {}, valider));
  return [retour, h('h1', {}, 'Nouvelle version'), h('p', { className: 'doux' }, `Version ${Math.max(0, ...(donnees.versions || []).filter((v) => v.campagneId === c.id).map((v) => v.numero)) + 1} des règles de ${c.titre}.`), form];
}
