// Page « Donner mon avis » (#17) et lecture des avis par le responsable.
import * as M from './domaine.js';
import { $, alerte, bouton, carte, champ, dire, essayer, h, jour, montrerErreur, pastille, Quand } from './dom.js';

const navigateur = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
let brouillon = ''; // garde le texte tapé quand la page est redessinée (page fixe)

export function avis({ api, moi, donnees, args, actualiser }) {
  // La page d'où vient la personne est celle qui est enregistrée avec son texte.
  const page = M.PAGES_AVIS.includes(args[0]) ? args[0] : 'avis';
  const infos = M.infosAvis({ page, role: moi.role, navigateur: navigateur() });
  const envoi = bouton('Envoyer mon avis', { type: 'submit', genre: 'encre grand', i: 'fleche' });
  const formulaire = h('form', {
    onsubmit: (ev) => {
      ev.preventDefault();
      montrerErreur('', 'erreurAvis');
      let valide;
      try { valide = M.verifierAvis({ texte: $('avisTexte').value, page }); } catch (e) { montrerErreur(e.message, 'erreurAvis'); return; }
      envoi.disabled = true;
      essayer(async () => {
        try {
          await api.envoyerAvis(valide);
          brouillon = '';
          $('avisTexte').value = '';
          dire('Merci, votre avis est envoyé.');
        } finally { envoi.disabled = false; }
      });
    },
  }, champ('avisTexte', 'Votre avis', {
    zone: true, rows: 5, maxLength: M.AVIS_TEXTE_MAX, required: true, value: brouillon,
    placeholder: 'Ce qui marche, ce qui bloque, ce qui manque…',
    aide: 'Quelques phrases suffisent. N\'écrivez ni mot de passe ni information confidentielle.',
    oninput: (ev) => { brouillon = ev.target.value; },
  }), alerte('', 'erreurAvis'), envoi);

  const recus = donnees.avis || [];
  const ligne = (a) => h('li', {},
    h('div', { className: 'txt' },
      h('b', {}, `${a.auteurNom || ''} · ${M.libelleRole(a.auteurRole)}`),
      h('p', { style: 'white-space: pre-wrap; overflow-wrap: anywhere' }, a.texte),
      h('small', {}, `${M.libellePageAvis(a.page)} · ${Quand(a.creeLe)}${a.traiteLe ? ` · Traité le ${jour(a.traiteLe)}${a.traiteParNom ? ` par ${a.traiteParNom}` : ''}` : ''}`),
      h('small', {}, a.navigateur)),
    a.traiteLe ? pastille('accepte', 'Traité') : bouton('Marquer comme traité', {
      id: `traiter-${a.id}`, genre: 'contour', clic: (ev) => essayer(async () => {
        ev.currentTarget.disabled = true;
        await api.marquerAvisTraite(a.id);
        dire('Avis marqué comme traité.');
        actualiser();
      }),
    }));

  return [h('h1', {}, 'Donner mon avis'),
    h('p', { className: 'doux' }, 'Dites en moins d\'une minute ce qui marche et ce qui bloque.'),
    h('div', { className: 'colonnes' },
      carte('Votre avis', formulaire),
      carte('Ce qui part avec votre texte',
        h('ul', { className: 'lignes', id: 'avisInfos' }, infos.map((i) => h('li', {}, h('span', { className: 'txt' }, h('b', {}, i.libelle), h('small', {}, i.valeur))))),
        h('p', { className: 'doux' }, 'Rien d\'autre ne part : ni capture d\'écran, ni enregistrement de voix. Seul le responsable de votre espace lit les avis.'))),
    moi.role === 'responsable' && h('section', { className: 'carte', id: 'avisRecus' },
      h('h2', {}, `Avis reçus${recus.length ? ` (${recus.length})` : ''}`),
      recus.length
        ? [h('p', { className: 'doux' }, 'Du plus récent au plus ancien. Seul le responsable de l\'espace les voit.'),
          h('ul', { className: 'lignes' }, recus.map(ligne))]
        : h('p', { className: 'doux' }, 'Aucun avis pour l\'instant. Les avis des testeurs de votre espace apparaîtront ici.'))];
}
