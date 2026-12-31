// Pages du reviewer : file, poste d'écoute, décisions passées.
import * as M from './domaine.js';
import { $, affiche, attente, bouton, couleurDe, dire, essayer, fcfa, fon, h, icone, pastille, Quand, quand, secondes, tableau } from './dom.js';
import { arreterLecture, lecteur } from './lecteur.js';

const phraseDe = (d, e) => M.campagneDe(d, e.campagneId)?.taches.find((t) => t.id === e.tacheId);
const enAttente = (d, campagneId) => d.elements.filter((e) => e.statut === 'envoye' && !e.retireLe && e.affectationEtat !== 'completed' && (!campagneId || e.campagneId === campagneId)).sort((a, b) => (a.creeLe < b.creeLe ? -1 : 1));
const jouer = (href, texte) => h('a', { className: 'jouer', href, 'aria-label': `Écouter ${texte}` }, icone('lire'));
const carteRecours = (donnees, moi) => {
  const liste = (donnees.recours || []).filter((r) => r.reviewerId === moi?.id && r.statut === 'en_examen');
  if (!liste.length) return null;
  return h('section', { className: 'carte' }, h('h2', {}, 'Recours à examiner'),
    h('ul', { className: 'lignes' }, liste.map((r) => h('li', {}, h('span', { className: 'txt' },
      h('b', {}, `Recours ${M.libelleStatutRecours(r.statut).toLowerCase()}`),
      h('small', {}, `Déposé le ${Quand(r.deposeLe)} · ${M.libelleMotifRecours(r.typeMotif)}`)),
      bouton('Examiner', { href: `#recours/${r.id}`, genre: 'encre' })))));
};

export function file({ donnees, moi }) {
  const liste = enAttente(donnees);
  const recours = carteRecours(donnees, moi);
  if (!liste.length) return recours || affiche('soleil', 'soleil', 'Tout est vérifié', 'Les nouvelles voix apparaîtront ici dès leur envoi.', bouton('Voir mes décisions', { href: '#decisions', genre: 'encre grand' }));
  const parCampagne = donnees.campagnes.map((c) => ({ c, liste: enAttente(donnees, c.id) })).filter((x) => x.liste.length);
  return [h('section', { className: 'reprise f-cobalt' }, h('div', {}, h('h1', {}, `${liste.length} voix à écouter`), h('p', {}, `La plus ancienne attend depuis ${attente(liste[0].creeLe)}.`)),
    bouton('Commencer l\'écoute', { id: 'commencer', href: `#ecoute/${liste[0].id}`, genre: 'orange grand', i: 'casque' })),
  parCampagne.length > 1 && h('div', { className: 'grille deux' }, parCampagne.map(({ c, liste: l }) => h('a', { className: `lot f-${couleurDe(donnees.campagnes, c.id)}`, href: `#ecoute/${l[0].id}/${c.id}` }, h('b', {}, c.titre), h('strong', {}, String(l.length)), icone('fleche')))),
  h('section', { className: 'carte' }, h('h2', {}, 'Dernières arrivées'), tableau(['Phrase attendue', { titre: 'Campagne', classe: 'pc' }, { titre: 'Durée', classe: 'pc' }, { titre: 'Arrivée', classe: 'pc' }, h('span', { className: 'cache' }, 'Écouter')],
    [...liste].reverse().slice(0, 20).map((e) => { const c = M.campagneDe(donnees, e.campagneId); const t = phraseDe(donnees, e); return h('tr', {}, h('th', { scope: 'row' }, fon(c, t.texte), t.traduction && h('small', {}, t.traduction), h('small', { className: 'tel' }, `${secondes(e.dureeMs)}, ${quand(e.creeLe)}`)),
      h('td', { className: 'pc' }, c.titre), h('td', { className: 'pc' }, secondes(e.dureeMs)), h('td', { className: 'pc' }, Quand(e.creeLe)), h('td', { className: 'fin' }, jouer(`#ecoute/${e.id}`, t.texte))); }))),
  ...(recours ? [recours] : [])];
}

let ecoute = null; // { id, revisionId, entendu, mode: null | 'rejeter' | 'corriger' }
let recusation = null; // { id, motif } pendant la déclaration d'un conflit d'intérêts
let recoursDecision = null; // { id, decision, resultat, motif }
addEventListener('hashchange', () => { recusation = null; recoursDecision = null; });
export function poste({ donnees, api, args, aller, actualiser }) {
  const e = donnees.elements.find((x) => x.id === args[0] && !x.retireLe && !x.effaceLe);
  const c = e && M.campagneDe(donnees, e.campagneId);
  if (!c) return affiche('ciel', 'ciel', 'Cette voix n\'est plus là', 'Elle a été effacée ou retirée par la personne qui l\'a envoyée.', bouton('Revenir à la file', { href: '#a-verifier', genre: 'encre grand' }));
  if (ecoute?.id !== e.id || ecoute?.revisionId !== e.revisionId) {
    arreterLecture();
    ecoute = { id: e.id, revisionId: e.revisionId, entendu: false, mode: null };
    recusation = null;
  }
  const t = phraseDe(donnees, e);
  const file1 = enAttente(donnees, args[1]);
  const ouverte = e.statut === 'envoye';
  const trancher = (choix) => essayer(async () => {
    if (ecoute.occupe) return;
    ecoute.occupe = true;
    try {
      const suivante = file1.find((x) => x.id !== e.id); // choisie avant la décision : la file change ensuite
      const reponse = await api.decider(e.id, { ...choix, revision: e.revisionId });
      arreterLecture();
      const message = reponse?.enAttente ? 'Avis enregistré. Un deuxième reviewer doit se prononcer.'
        : choix.resultat === 'accepte' ? `Voix acceptée, ${fcfa(e.prix)}.`
          : choix.resultat === 'a_corriger' ? `Correction demandée : ${choix.motif.toLowerCase()}.`
            : `Voix rejetée : ${choix.motif.toLowerCase()}.`;
      dire(message, { libelle: 'Annuler', faire: () => essayer(async () => { await api.annuler(e.id); aller(`ecoute/${e.id}`); }) });
      aller(suivante ? `ecoute/${suivante.id}${args[1] ? `/${args[1]}` : ''}` : 'a-verifier');
    } finally { if (ecoute) ecoute.occupe = false; }
  });
  const confirmerRecusation = (ev) => essayer(async () => {
    if (!recusation?.motif.trim()) { dire('Expliquez le conflit d\'intérêts.'); return; }
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      await api.recuserAffectation(e.affectationId, recusation.motif);
      ecoute = null;
      recusation = null;
      arreterLecture();
      dire('Vous êtes récusé pour cette voix. Elle est libre pour un autre reviewer.');
      aller('a-verifier');
    } finally { b.disabled = false; }
  });
  const { entendu, mode } = ecoute;
  return h('section', { className: 'poste' },
    h('div', { className: 'haut' }, h('a', { href: ouverte ? '#a-verifier' : '#decisions', className: 'croix', 'aria-label': 'Quitter l\'écoute' }, icone('non')), h('span', {}, c.titre), h('span', {}, ouverte ? `${file1.length} restante${file1.length > 1 ? 's' : ''}` : '')),
    h('div', { className: 'attendue' }, h('p', { className: 'doux' }, 'Phrase attendue'), h('h1', { className: t.texte.length > 45 ? 'longue' : '' }, fon(c, t.texte)), t.traduction && h('p', {}, t.traduction), M.alertes(e).map((a) => pastille('prudence', a)),
      e.revisionNumero > 1 && pastille('refaire', `Nouvelle prise, révision ${e.revisionNumero}`),
      e.controle?.statut === 'termine' && h('p', { className: 'doux' }, `Contrôles du son (version ${e.controle.versionControles}) : ${secondes(e.controle.dureeMs)}, volume ${Math.round(e.controle.volumeDb)} dB${e.controle.sature ? ', saturation' : ''}.`)),
    lecteur({
      cle: `${e.id}-${e.revisionId}`, id: 'ecouter', cretes: e.cretes, dureeMs: e.dureeMs, mime: e.mime, lireOctets: () => api.lireAudio(e.id), entendu,
      surFin: () => { if (ecoute?.id === e.id && ecoute?.revisionId === e.revisionId) { ecoute.entendu = true; actualiser(); } },
    }),
    !ouverte ? h('div', { className: 'decision' }, pastille(e.statut, e.decision.motif))
      // La décision est bloquée tant que l'enregistrement n'a pas été écouté jusqu'au bout.
      : h('div', { className: 'decision' }, h('p', { className: 'fort' }, mode === 'rejeter' ? 'Pourquoi rejeter cette voix ?' : mode === 'corriger' ? 'Que faut-il corriger ?' : entendu ? 'La voix dit-elle bien cette phrase ?' : 'Écoutez jusqu\'au bout pour décider'),
        mode ? h('div', { className: 'motifs' },
          M.MOTIFS.map((motif, i) => h('button', { type: 'button', id: `motif-${i}`, clic: () => trancher({ resultat: mode === 'rejeter' ? 'rejete' : 'a_corriger', motif }) }, motif)),
          bouton('Retour', { id: 'retour', genre: 'texte', clic: () => { ecoute.mode = null; actualiser(); } }))
          : [h('div', { className: 'paire' }, bouton('Rejeter', { id: 'rejeter', genre: 'contour grand', i: 'non', disabled: !entendu, clic: () => { ecoute.mode = 'rejeter'; actualiser(); $('motif-0')?.focus({ preventScroll: true }); } }),
            bouton('Accepter', { id: 'accepter', genre: 'grand', i: 'oui', disabled: !entendu, clic: () => trancher({ resultat: 'accepte' }) })),
            bouton('À corriger', { id: 'corriger', genre: 'contour', i: 'refaire', disabled: !entendu, clic: () => { ecoute.mode = 'corriger'; actualiser(); $('motif-0')?.focus({ preventScroll: true }); } })],
        h('p', { className: 'doux pc' }, 'Au clavier : Espace pour écouter, A pour accepter, R pour rejeter, C pour demander une correction')),
    ouverte && e.affectationId && e.affectationEtat !== 'completed' && h('div', { className: 'recusation' },
      recusation?.id === e.id
        ? h('div', { className: 'pile' },
          h('label', { htmlFor: 'motifRecusation' }, 'Conflit d\'intérêts'),
          h('textarea', { id: 'motifRecusation', rows: 2, maxLength: 500, placeholder: 'Décrivez le lien qui vous empêche de juger cette voix.',
            oninput: (ev) => { recusation = { id: e.id, motif: ev.currentTarget.value }; } }, recusation.motif),
          h('div', { className: 'rang' },
            bouton('Confirmer la récusation', { id: 'confirmerRecusation', genre: 'encre', clic: confirmerRecusation }),
            bouton('Annuler', { id: 'annulerRecusation', genre: 'texte', clic: () => { recusation = null; actualiser(); } })))
        : bouton('Me récuser pour conflit d\'intérêts', { id: 'recuser', genre: 'texte', clic: () => { recusation = { id: e.id, motif: '' }; actualiser(); } })));
}
addEventListener('keydown', (ev) => {
  if (!location.hash.startsWith('#ecoute/') || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const cible = { a: 'accepter', r: 'rejeter', c: 'corriger', ' ': 'ecouter' }[ev.key.toLowerCase()];
  if (!cible || (ev.key === ' ' && ev.target.closest?.('button,a'))) return;
  ev.preventDefault();
  $(cible)?.click();
});

const LIBELLES_RESULTAT = { accepte: 'Acceptée', rejete: 'Rejetée', a_corriger: 'À corriger' };

export function recours({ donnees, api, args, aller, actualiser, moi }) {
  const r = (donnees.recours || []).find((x) => x.id === args[0]);
  if (!r) return affiche('ciel', 'ciel', 'Ce recours n\'est plus là', 'Revenez à votre file de revue.', bouton('Revenir à la file', { href: '#a-verifier', genre: 'encre grand' }));
  const e = donnees.elements.find((x) => x.id === r.elementId);
  const c = e && M.campagneDe(donnees, e.campagneId);
  const t = e && phraseDe(donnees, e);
  const initiale = (donnees.decisions || []).find((d) => d.id === r.decisionId);
  const retour = h('a', { className: 'retour', href: '#a-verifier' }, icone('retour'), 'Retour');
  if (r.reviewerId !== moi.id || r.statut !== 'en_examen' || !e || !c || !t) {
    return [retour, h('h1', {}, 'Recours'), h('p', { className: 'doux' }, M.libelleStatutRecours(r.statut))];
  }
  if (recoursDecision?.id !== r.id) recoursDecision = { id: r.id, decision: 'confirme', resultat: '', motif: '' };
  const etat = recoursDecision;
  const envoyer = (ev) => essayer(async () => {
    const b = ev.currentTarget;
    if (!etat.motif.trim()) { dire('Motivez la décision du recours.'); return; }
    if (etat.decision !== 'confirme' && !etat.resultat) { dire('Indiquez le nouveau résultat de la voix.'); return; }
    b.disabled = true;
    try {
      await api.deciderRecours(r.id, {
        decision: etat.decision, motif: etat.motif.trim(),
        ...(etat.decision !== 'confirme' && { resultat: etat.resultat }),
      });
      dire('Décision du recours enregistrée.');
      aller('a-verifier');
    } finally { b.disabled = false; }
  });
  const libelle = (res) => LIBELLES_RESULTAT[res] || res;
  return [retour, h('h1', {}, 'Recours à examiner'),
    h('section', { className: 'carte' },
      h('p', {}, h('strong', {}, `${c.titre} · ${t.texte}`)),
      h('p', { className: 'doux' }, `Déposé le ${Quand(r.deposeLe)} · ${M.libelleMotifRecours(r.typeMotif)}`),
      h('p', {}, r.motif),
      h('p', { className: 'doux' }, `Décision initiale : ${initiale ? libelle(initiale.resultat) : libelle(e.statut)}${initiale?.motif ? ` — ${initiale.motif}` : ''}`),
      bouton('Écouter la voix', { href: `#ecoute/${e.id}`, genre: 'contour', i: 'casque' })),
    h('section', { className: 'carte' },
      h('label', { htmlFor: 'decisionRecours' }, 'Décision du recours'),
      h('select', { id: 'decisionRecours', onchange: (ev) => { etat.decision = ev.currentTarget.value; actualiser(); } },
        h('option', { value: 'confirme', selected: etat.decision === 'confirme' }, 'Confirmer la décision initiale'),
        h('option', { value: 'infirme', selected: etat.decision === 'infirme' }, 'Infirmer la décision initiale'),
        h('option', { value: 'renvoie', selected: etat.decision === 'renvoie' }, 'Renvoyer avec une nouvelle décision')),
      etat.decision !== 'confirme' && h('div', {}, h('label', { htmlFor: 'resultatRecours' }, 'Nouveau résultat'),
        h('select', { id: 'resultatRecours', onchange: (ev) => { etat.resultat = ev.currentTarget.value; } },
          h('option', { value: '' }, 'Choisir…'),
          M.RESULTATS.map((res) => h('option', { value: res, selected: etat.resultat === res }, libelle(res))))),
      h('label', { htmlFor: 'motifRecoursDecision' }, 'Motivation'),
      h('textarea', { id: 'motifRecoursDecision', rows: 3, maxLength: 2000, value: etat.motif,
        oninput: (ev) => { etat.motif = ev.currentTarget.value; } }),
      bouton('Enregistrer la décision', { id: 'enregistrerRecours', genre: 'encre grand', clic: envoyer }))];
}

export function decisions({ donnees, api }) {
  const liste = donnees.elements.filter((e) => e.decision?.parMoi && !e.retireLe && phraseDe(donnees, e)).sort((a, b) => (a.decision.le < b.decision.le ? 1 : -1));
  if (!liste.length) return affiche('ciel', 'ciel', 'Aucune décision', 'Vos décisions apparaîtront ici après votre première écoute.', bouton('Voir la file', { href: '#a-verifier', genre: 'encre grand' }));
  return [h('div', {}, h('h1', {}, 'Mes décisions'), h('p', { className: 'doux' }, donnees.conserverVoix ? 'Vous pouvez réécouter une voix et annuler votre décision.' : 'Vous pouvez réécouter et annuler pendant une heure. Ensuite, le son est effacé.')),
    h('section', { className: 'carte' }, tableau(['Phrase', { titre: 'Campagne', classe: 'pc' }, { titre: 'Décision', classe: 'pc' }, { titre: 'Quand', classe: 'pc' }, h('span', { className: 'cache' }, 'Actions')], liste.slice(0, 100).map((e) => {
      const c = M.campagneDe(donnees, e.campagneId);
      const { texte } = phraseDe(donnees, e);
      return h('tr', {}, h('th', { scope: 'row' }, fon(c, texte), h('small', { className: 'tel' }, Quand(e.decision.le)), h('span', { className: 'tel' }, pastille(e.statut, e.decision.motif))), h('td', { className: 'pc' }, c.titre), h('td', { className: 'pc' }, pastille(e.statut, e.decision.motif)), h('td', { className: 'pc' }, Quand(e.decision.le)),
        h('td', { className: 'fin' }, e.effaceLe ? h('span', { className: 'doux' }, 'Son effacé') : h('span', { className: 'rang' }, jouer(`#ecoute/${e.id}`, texte),
          bouton('Annuler', { id: `annuler-${e.id}`, genre: 'contour', 'aria-label': `Annuler la décision pour ${texte}`, clic: (ev) => essayer(async () => { const b = ev.target; b.disabled = true; try { await api.annuler(e.id); dire('Décision annulée. La voix revient dans la file.'); } finally { b.disabled = false; } }) }))));
    })))];
}
