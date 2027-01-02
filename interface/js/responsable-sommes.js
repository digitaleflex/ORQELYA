// Sommes dues et lots de paiement.
import * as M from './domaine.js';
import { $, avatar, bouton, carte, champ, essayer, fcfa, h, montant, nombre, pluriel, Quand, tableau } from './dom.js';

let lotMoyen = 'Mobile Money';
let lotDevise = '';
export function sommes({ donnees, api, actualiser }) {
  const sommes = donnees.sommesDues || [];
  const dues = M.aPayer(sommes);
  const total = M.totalDe(dues);
  const reglements = donnees.reglements || [];
  const corrections = donnees.correctionsReglement || [];
  const lots = donnees.lotsPaiement || [];
  const items = donnees.lotsPaiementItems || [];
  const tentatives = donnees.tentativesPaiement || [];
  const rapprochements = donnees.rapprochementsPaiement || [];
  const eligibles = sommes.filter((s) => s.statut === 'du');
  const devises = [...new Set(eligibles.map((s) => s.devise))];
  if (!devises.includes(lotDevise)) lotDevise = devises[0] || '';
  const regleNet = sommes.reduce((t, s) => t + M.montantRegle(s.id, reglements, corrections), 0);
  const agir = (action) => (ev) => essayer(async () => {
    const b = ev.currentTarget;
    b.disabled = true;
    try { await action(); actualiser(); } finally { b.disabled = false; }
  });
  const valeur = (id) => ($(id)?.value || '').trim();
  const petitChamp = (id, placeholder, props = {}) => h('input', { id, type: 'text', placeholder, maxLength: 500, autocomplete: 'off', ...props });
  const actionsLot = (lot) => {
    if (lot.statut !== 'ouvert') return [];
    return [
      bouton('Clôturer le lot', { id: `clore-${lot.id}`, genre: 'encre', clic: agir(() => api.cloreLot(lot.id)) }),
      bouton('Annuler le lot', { genre: 'texte danger', clic: agir(() => api.annulerLot(lot.id)) }),
    ];
  };
  const actionsItem = (lot, item) => {
    if (lot.statut !== 'ouvert') return h('p', { className: 'doux' }, M.libelleStatutItemLot(item.statut));
    const siennes = tentatives.filter((t) => t.itemId === item.id);
    const inconnue = M.tentativeEnAttente(siennes, rapprochements);
    const derniere = M.derniereTentative(item.id, tentatives, rapprochements);
    const reglement = reglements.find((r) => r.sommeDueId === item.sommeDueId);
    if (item.statut === 'regle' && reglement) {
      const corrige = corrections.filter((c) => c.reglementId === reglement.id).reduce((t, c) => t + c.montant, 0);
      const reste = Math.max(0, reglement.montantRegle - corrige);
      const formCorrection = reste > 0 && h('div', { className: 'rang' },
        petitChamp(`cor-montant-${reglement.id}`, 'Montant', { value: String(reste), inputMode: 'numeric', 'aria-label': 'Montant de la correction' }),
        petitChamp(`cor-motif-${reglement.id}`, 'Motif', { 'aria-label': 'Motif de la correction' }),
        petitChamp(`cor-preuve-${reglement.id}`, 'Preuve', { 'aria-label': 'Preuve de la correction' }),
        bouton('Corriger', { genre: 'contour', clic: agir(() => api.corrigerReglement(reglement.id, {
          montant: Number(valeur(`cor-montant-${reglement.id}`)), motif: valeur(`cor-motif-${reglement.id}`), preuve: valeur(`cor-preuve-${reglement.id}`),
        })) }));
      return h('div', {}, h('small', {}, `Réglé le ${Quand(reglement.confirmeLe)} · ${reglement.referenceExterne} · preuve : ${reglement.preuve}`),
        corrige > 0 && h('small', {}, `Correction : ${fcfa(corrige)} (net ${fcfa(reste)})`), formCorrection);
    }
    if (item.statut !== 'en_attente') return h('p', { className: 'doux' }, M.libelleStatutItemLot(item.statut));
    if (inconnue) {
      return h('div', {},
        h('small', {}, 'Résultat inconnu : rapprochement requis avant toute nouvelle tentative.'),
        h('div', { className: 'rang' },
          h('select', { id: `rapp-res-${item.id}`, 'aria-label': 'Résultat du rapprochement' },
            h('option', { value: 'reussi' }, 'Réussi'), h('option', { value: 'echoue' }, 'Échoué')),
          petitChamp(`rapp-ref-${item.id}`, 'Référence', { 'aria-label': 'Référence du rapprochement' }),
          petitChamp(`rapp-preuve-${item.id}`, 'Preuve', { 'aria-label': 'Preuve du rapprochement' }),
          bouton('Rapprocher', { genre: 'contour', clic: agir(() => api.rapprocherTentative(lot.id, item.id, {
            resultat: valeur(`rapp-res-${item.id}`), reference: valeur(`rapp-ref-${item.id}`), preuve: valeur(`rapp-preuve-${item.id}`),
          })), })));
    }
    if (derniere?.resultatEffectif === 'reussi') {
      return h('div', {},
        h('small', {}, `Tentative réussie le ${Quand(derniere.creeLe)} ; notez le règlement avec sa preuve.`),
        h('div', { className: 'rang' },
          petitChamp(`reg-ref-${item.id}`, 'Référence externe', { 'aria-label': 'Référence du règlement' }),
          petitChamp(`reg-preuve-${item.id}`, 'Preuve', { 'aria-label': 'Preuve du règlement' }),
          bouton('Noter le règlement', { genre: 'encre', clic: agir(() => api.noterReglement(lot.id, item.id, {
            reference: valeur(`reg-ref-${item.id}`), preuve: valeur(`reg-preuve-${item.id}`),
          })), })));
    }
    return h('div', {},
      h('div', { className: 'rang' },
        h('select', { id: `tent-res-${item.id}`, 'aria-label': 'Résultat de la tentative' },
          h('option', { value: 'reussi' }, 'Réussi'), h('option', { value: 'echoue' }, 'Échoué'), h('option', { value: 'inconnu' }, 'Inconnu')),
        petitChamp(`tent-ref-${item.id}`, 'Référence', { 'aria-label': 'Référence de la tentative' }),
        petitChamp(`tent-preuve-${item.id}`, 'Preuve', { 'aria-label': 'Preuve de la tentative' }),
        bouton('Noter la tentative', { id: `tent-${item.id}`, genre: 'contour', clic: agir(() => api.noterTentative(lot.id, item.id, {
          resultat: valeur(`tent-res-${item.id}`), reference: valeur(`tent-ref-${item.id}`), preuve: valeur(`tent-preuve-${item.id}`),
        })), })),
      bouton('Annuler l\'élément', { genre: 'texte danger', clic: agir(() => api.annulerItemLot(lot.id, item.id)) }));
  };
  const historiqueItem = (item) => {
    const siennes = tentatives.filter((t) => t.itemId === item.id);
    if (!siennes.length) return null;
    return h('ul', { className: 'lignes' }, siennes.map((t) => {
      const r = rapprochements.find((x) => x.tentativeId === t.id);
      const effectif = M.resultatTentative(t, rapprochements);
      return h('li', {}, h('span', { className: 'txt' }, h('b', {}, `Tentative ${t.numero} : ${M.libelleStatutTentative(effectif)}`),
        h('small', {}, [t.referenceExterne, `preuve : ${t.preuve}`, r && `rapprochée : ${r.preuve}`, Quand(t.creeLe)].filter(Boolean).join(' · '))));
    }));
  };
  const formulaireLot = eligibles.length > 0 && carte('Créer un lot de paiement',
    h('p', { className: 'doux' }, 'Un lot réunit des sommes dues d\'une seule devise, payées par un seul moyen. Un élément n\'est jamais dans deux lots actifs.'),
    h('div', { className: 'duo' },
      champ('lotMoyen', 'Moyen de paiement', { value: lotMoyen, maxLength: 60, autocomplete: 'off', onchange: (ev) => { lotMoyen = ev.target.value; } }),
      h('div', { className: 'champ' }, h('label', { htmlFor: 'lotDevise' }, 'Devise'),
        h('select', { id: 'lotDevise', onchange: (ev) => { lotDevise = ev.target.value; } }, devises.map((d) => h('option', { value: d, selected: d === lotDevise }, d))))),
    h('p', { className: 'doux' }, `${pluriel(eligibles.filter((s) => s.devise === lotDevise).length, 'somme due prête')} pour ${lotDevise || 'cette devise'}.`),
    bouton('Créer le lot', { id: 'creerLot', genre: 'encre grand', i: 'plus', disabled: !lotDevise,
      clic: agir(() => api.creerLot({ moyen: valeur('lotMoyen') || lotMoyen, devise: valeur('lotDevise') || lotDevise })) }));
  const listeLots = lots.length ? lots.map((lot) => {
    const siennes = items.filter((i) => i.lotId === lot.id);
    const regles = siennes.filter((i) => i.statut === 'regle').length;
    return carte(`Lot ${lot.moyen} · ${lot.devise} · ${M.libelleStatutLot(lot.statut)}`,
      h('p', { className: 'doux' }, `${pluriel(siennes.length, 'élément')}, ${regles} réglé${regles > 1 ? 's' : ''} · créé le ${Quand(lot.creeLe)}${lot.referenceExterne ? ` · ${lot.referenceExterne}` : ''}`),
      h('div', { className: 'rang' }, actionsLot(lot)),
      siennes.length ? h('ul', { className: 'lignes' }, siennes.map((item) => h('li', {},
        h('div', { className: 'txt' }, h('b', {}, `${item.beneficiaireNom} · ${fcfa(item.montant)}`),
          h('small', {}, M.libelleStatutItemLot(item.statut)), actionsItem(lot, item), historiqueItem(item))))) : null);
  }) : [carte('Aucun lot de paiement', h('p', { className: 'doux' }, 'Créez un lot pour regrouper les sommes dues par moyen et par devise.'))];
  return [h('section', { className: 'bandeau f-mangue' }, h('div', {}, h('h1', { className: 'petit' }, 'À payer'), montant(total)), h('p', { className: 'etroit' }, 'Les sommes des voix acceptées qui ne sont pas encore réglées. ORQELYA n\'envoie pas encore l\'argent : les tentatives et les règlements sont notés à la main.')),
    h('section', { className: 'carte' }, dues.length ? tableau(['Contributeur', { titre: 'Part du total', classe: 'pc large' }, { titre: 'Voix à payer', classe: 'num pc' }, { titre: 'À payer', classe: 'num' }], [...dues.map((d) => h('tr', {},
      h('th', { scope: 'row' }, h('span', { className: 'personne' }, avatar(d.nom), h('span', {}, d.nom, h('small', { className: 'tel' }, `${d.nombre} voix à payer`)))), h('td', { className: 'pc large' }, h('div', { className: 'barre part' }, h('i', { className: 's-accepte', style: `width:${total ? (d.total / dues[0].total) * 100 : 0}%` }))),
      h('td', { className: 'num pc' }, nombre(d.nombre)), h('td', { className: 'num' }, h('b', {}, fcfa(d.total))))),
    h('tr', { className: 'total' }, h('th', { scope: 'row' }, 'Total'), h('td', { className: 'pc large' }), h('td', { className: 'num pc' }, h('b', {}, nombre(dues.reduce((t, d) => t + d.nombre, 0)))), h('td', { className: 'num' }, h('b', {}, fcfa(total))))])
      : h('p', { className: 'doux' }, 'Rien à payer pour le moment.'),
    sommes.length > 0 && h('p', { className: 'doux' }, `Réglé net : ${fcfa(regleNet)} sur ${fcfa(sommes.filter((s) => s.statut !== 'annule').reduce((t, s) => t + s.montant, 0))}.`)),
    formulaireLot, ...listeLots];
}
