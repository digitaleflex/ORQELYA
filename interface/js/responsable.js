// Pages du responsable : vue d'ensemble, campagnes, sommes dues, équipe, historique.
import * as M from './domaine.js';
import { $, affiche, alerte, attente, avatar, barre, bouton, carte, champ, couleurDe, dire, essayer, fcfa, fon, h, icone, jour, joursDepuis, legende, memoire, montrerErreur, motif, nombre, pastille, pluriel, Quand, tableau } from './dom.js';

const nouvelle = () => bouton('Nouvelle campagne', { href: '#campagnes/nouvelle', genre: 'encre', i: 'plus', id: 'ouvrir' });
const tete = (titre, ...actions) => h('div', { className: 'tete' }, h('h1', {}, titre), h('div', { className: 'rang' }, actions));
const aucune = () => affiche('soleil', 'soleil', 'Lancez votre première campagne', 'Écrivez les phrases à lire et fixez un prix. Les contributeurs font le reste depuis leur téléphone.', bouton('Créer une campagne', { href: '#campagnes/nouvelle', genre: 'encre grand', i: 'plus', id: 'ouvrir' }));
const deCampagne = (d, c) => d.elements.filter((e) => e.campagneId === c.id);
const montant = (n, unite = 'FCFA') => h('p', { className: 'montant' }, nombre(n), h('small', {}, unite));

export function apercu({ donnees, moi }) {
  if (!donnees.campagnes.length) return aucune();
  const n = M.compter(donnees.elements);
  const personnes = M.sommesDues(donnees.elements).length;
  const attendent = donnees.elements.filter((e) => e.statut === 'envoye' && !e.retireLe).map((e) => e.creeLe).sort();
  const jours = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return { nom: date.toLocaleDateString('fr-FR', { weekday: 'short' }), combien: donnees.elements.filter((e) => joursDepuis(e.creeLe) === 6 - i).length };
  });
  const max = Math.max(1, ...jours.map((j) => j.combien));
  const total = jours.reduce((t, j) => t + j.combien, 0);
  return [tete(`Bonjour ${moi.nom}`, nouvelle()),
    h('div', { className: 'grille deux' },
      h('a', { className: 'bloc f-mangue', href: '#sommes' }, h('p', { className: 'fort' }, 'À payer aux contributeurs', icone('fleche')), montant(n.du), h('p', {}, `${pluriel(personnes, 'personne')}, ${n.accepte} voix acceptée${n.accepte > 1 ? 's' : ''}`)),
      h('a', { className: 'bloc f-soleil', href: '#campagnes' }, h('p', { className: 'fort' }, 'En attente de vérification', icone('fleche')), montant(n.envoye, 'voix'), h('p', {}, attendent.length ? `La plus ancienne attend depuis ${attente(attendent[0])}.` : 'Tout est vérifié.')),
      carte('Campagnes en cours', h('div', { className: 'avancees' }, [...donnees.campagnes].reverse().slice(0, 6).map((c) => { const k = M.compter(deCampagne(donnees, c)); return h('a', { href: `#campagnes/${c.id}` }, h('span', {}, h('b', {}, c.titre), h('small', {}, `${k.accepte + k.envoye + k.rejete + k.a_corriger} voix`)), barre(k)); })), legende(n)),
      carte(`${nombre(total)} voix reçue${total > 1 ? 's' : ''} en sept jours`, h('div', { className: 'jours', role: 'img', 'aria-label': jours.map((j) => `${j.nom} ${j.combien}`).join(', ') },
        jours.map((j) => h('div', { className: j.combien === max && total ? 'fort' : '' }, h('b', {}, String(j.combien)), h('i', { style: `height:${Math.max(3, (j.combien / max) * 100)}%` }), h('small', {}, j.nom))))))];
}

export function campagnes({ donnees }) {
  if (!donnees.campagnes.length) return aucune();
  return [tete('Campagnes', nouvelle()), h('div', { className: 'grille' }, [...donnees.campagnes].reverse().map((c) => {
    const n = M.compter(deCampagne(donnees, c));
    const couleur = couleurDe(donnees.campagnes, c.id);
    return h('a', { className: 'dossier', href: `#campagnes/${c.id}` }, h('div', { className: `vignette f-${couleur}` }, motif(couleur)), h('div', {}, h('h2', {}, c.titre),
      h('p', { className: 'doux' }, `${M.libelleEtatCampagne(c.etat)} · ${pluriel(c.taches.length, 'phrase')} en ${c.langue}, ${fcfa(c.prix)} par voix`), barre(n), h('p', { className: 'bouts' }, h('span', {}, `${n.accepte} acceptée${n.accepte > 1 ? 's' : ''}`), h('b', {}, `${fcfa(n.du)} dus`))));
  }))];
}

const sonsGardes = (d) => (d.conserverVoix ? 'Un fichier ZIP avec les sons acceptés, les phrases, les durées, les accords et les décisions.' : 'Un fichier ZIP avec les phrases, les durées, les accords et les décisions. Les sons y sont seulement s\'ils n\'ont pas encore été effacés, une heure après la décision.');
let tousVisibles = false;
export function campagne({ donnees, api, args, actualiser, moi }) {
  const c = M.campagneDe(donnees, args[0]);
  if (!c) return null;
  const miens = deCampagne(donnees, c);
  const n = M.compter(miens);
  const recues = n.accepte + n.envoye + n.a_corriger + n.rejete;
  const dues = M.sommesDues(miens);
  const retires = donnees.accords.filter((a) => a.campagneId === c.id && a.retireLe);
  const versions = (donnees.versions || []).filter((v) => v.campagneId === c.id);
  const affectations = donnees.affectations.filter((a) => a.campagneId === c.id);
  const reviewers = donnees.membres.filter((m) => m.role === 'reviewer');
  const choixReviewer = h('select', { id: 'reviewerAChoisir', 'aria-label': 'Reviewer à affecter' },
    reviewers.map((m) => h('option', { value: m.id }, m.nom)));
  const boutonAffecter = bouton('Affecter les voix en attente', {
    id: 'affecterReviewer', genre: 'encre', i: 'plus', disabled: !reviewers.length,
    clic: (ev) => essayer(async () => {
      const b = ev.currentTarget;
      b.disabled = true;
      try {
        const r = await api.affecterReviewer(c.id, choixReviewer.value);
        dire(`${pluriel(r.affectations.length, 'voix')} affectée${r.affectations.length > 1 ? 's' : ''}.`);
      } finally { b.disabled = false; }
    }),
  });
  // En automatique, le choix à la main ne reste que pour les voix qu'aucun reviewer ne peut recevoir seul.
  const sansReviewer = donnees.affectationAuto ? M.voixSansReviewer(miens, affectations, c.reviewersRequis) : 0;
  const carteAffectations = carte('Reviewers',
    !reviewers.length
      ? h('p', { className: 'doux' }, donnees.affectationAuto ? 'Invitez un reviewer dans l\'équipe. Les voix en attente lui seront affectées dès son arrivée.' : 'Invitez un reviewer dans l\'équipe pour affecter les voix.')
      : [donnees.affectationAuto && h('p', { className: 'doux', id: 'affectationAuto' }, 'Chaque nouvelle voix va automatiquement au reviewer qui a le moins de voix à écouter.'),
         sansReviewer > 0 && h('p', { className: 'avis' }, icone('alerte'), h('span', {}, `${pluriel(sansReviewer, 'voix')} sans reviewer disponible. Invitez un autre reviewer, ou choisissez-le ici.`)),
         (!donnees.affectationAuto || sansReviewer > 0) && h('div', { className: 'rang' }, choixReviewer, boutonAffecter),
         affectations.length
           ? h('ul', { className: 'lignes' }, affectations.map((a) => {
             const tache = c.taches.find((t) => t.id === a.tacheId);
             return h('li', {},
               h('span', { className: 'txt' },
                 h('b', {}, `${a.reviewerNom} — ${M.libelleAffectation(a.etat)}${a.tour && a.tour !== 'initial' ? ` · ${M.libelleTour(a.tour)}` : ''}`),
                 h('small', {}, `${tache?.texte || a.tacheId}, révision ${a.revisionNumero}${a.motifRecusation ? ` — ${a.motifRecusation}` : ''}`),
                 h('small', {}, a.historique.map((ev) => `${M.libelleAffectation(ev.etat)} : ${jour(ev.le)}`).join(' • '))));
           }))
           : h('p', { className: 'doux' }, 'Aucune voix affectée pour le moment.')]);
  const elementsTie = miens.filter((e) => e.tieBreakerRequis);
  const carteTie = elementsTie.length > 0 && carte('Troisième avis nécessaire',
    h('p', { className: 'doux' }, 'Deux reviewers ont rendu des avis différents. Un reviewer indépendant tranche.'),
    h('ul', { className: 'lignes' }, elementsTie.map((e) => {
      const tache = c.taches.find((t) => t.id === e.tacheId);
      const choix = h('select', { id: `tie-${e.id}`, 'aria-label': 'Reviewer pour le troisième avis' },
        reviewers.map((m) => h('option', { value: m.id }, m.nom)));
      return h('li', {}, h('span', { className: 'txt' }, h('b', {}, tache?.texte || e.tacheId), h('small', {}, `révision ${e.revisionNumero}`)),
        h('div', { className: 'rang' }, choix, bouton('Demander le troisième avis', { id: `tie-bouton-${e.id}`, genre: 'encre', disabled: !reviewers.length,
          clic: (ev) => essayer(async () => {
            const b = ev.currentTarget; b.disabled = true;
            try { await api.affecterReviewer(c.id, choix.value, { tour: 'tie_breaker', revisionId: e.revisionId }); dire('Troisième avis affecté.'); }
            finally { b.disabled = false; }
          }) })));
    })));
  const recoursCampagne = (donnees.recours || []).filter((r) => miens.some((e) => e.id === r.elementId));
  const carteRecours = recoursCampagne.length > 0 && carte('Recours',
    h('ul', { className: 'lignes' }, recoursCampagne.map((r) => {
      const e = miens.find((x) => x.id === r.elementId);
      const tache = e && c.taches.find((t) => t.id === e.tacheId);
      const initiale = (donnees.decisions || []).find((d) => d.id === r.decisionId);
      const choix = h('select', { id: `recours-reviewer-${r.id}`, 'aria-label': 'Reviewer du recours' },
        reviewers.map((m) => h('option', { value: m.id }, m.nom)));
      return h('li', {}, h('span', { className: 'txt' },
        h('b', {}, `${tache?.texte || r.elementId} — ${M.libelleStatutRecours(r.statut)}`),
        h('small', {}, `${r.appelantNom || 'Contributeur'} · ${M.libelleMotifRecours(r.typeMotif)} · ${r.motif}`),
        h('small', {}, [
          initiale && `Décision initiale : ${initiale.resultat}${initiale.motif ? ` (${initiale.motif})` : ''}`,
          r.reviewerNom && `reviewer : ${r.reviewerNom}`,
          r.resultat && `recours ${M.libelleResultatRecours(r.resultat).toLowerCase()}${r.motifDecision ? ` : ${r.motifDecision}` : ''}`,
        ].filter(Boolean).join(' · '))),
        r.statut === 'soumis' && h('div', { className: 'rang' }, choix,
          bouton('Affecter', { id: `affecter-recours-${r.id}`, genre: 'encre', disabled: !reviewers.length,
            clic: (ev) => essayer(async () => {
              const b = ev.currentTarget; b.disabled = true;
              try { await api.affecterRecours(r.id, choix.value); dire('Recours affecté.'); }
              finally { b.disabled = false; }
            }) })));
    })));
  const libelle = M.libelleEtatCampagne(c.etat);
  const actionEtat = (vers, texte, genre = 'contour') => bouton(texte, {
    id: `etat-${vers}`, genre,
    clic: (ev) => essayer(async () => {
      const b = ev.currentTarget;
      b.disabled = true;
      try {
        await api.changerEtatCampagne(c.id, vers);
        dire(`Campagne ${M.libelleEtatCampagne(vers).toLowerCase()}.`);
      } finally { b.disabled = false; }
    }),
  });
  const actions = [];
  if (M.campagneModifiable(c.etat)) actions.push(bouton('Modifier', { href: `#campagnes/modifier/${c.id}`, genre: 'contour', i: 'refaire', id: 'modifier' }));
  if (['open', 'paused'].includes(c.etat)) actions.push(bouton('Nouvelle version', { href: `#campagnes/version/${c.id}`, genre: 'contour', i: 'plus', id: 'nouvelle-version' }));
  if (c.etat === 'draft') actions.push(actionEtat('configured', 'Marquer comme configurée', 'encre'));
  if (c.etat === 'configured') actions.push(actionEtat('open', 'Ouvrir la campagne', 'encre'));
  if (c.etat === 'open') { actions.push(actionEtat('paused', 'Mettre en pause')); actions.push(actionEtat('completed', 'Terminer')); }
  if (c.etat === 'paused') { actions.push(actionEtat('open', 'Reprendre', 'encre')); actions.push(actionEtat('completed', 'Terminer')); }
  if (M.TRANSITIONS_CAMPAGNE[c.etat]?.includes('cancelled')) actions.push(actionEtat('cancelled', 'Annuler la campagne', 'texte danger'));
  if (c.etat === 'completed' || c.etat === 'cancelled') actions.push(actionEtat('archived', 'Archiver'));
  const historique = (c.historique || []).map((ev) => {
    const changement = ev.precedent
      ? `${M.libelleEtatCampagne(ev.precedent)} → ${M.libelleEtatCampagne(ev.etat)}`
      : ev.etat === 'open' ? 'Ouverte (campagne existante)' : `Créée en ${M.libelleEtatCampagne(ev.etat).toLowerCase()}`;
    return h('li', {}, h('span', { className: 'txt' }, h('b', {}, changement), h('small', {}, `${ev.auteurNom || 'Système'} · ${jour(ev.le)}`)));
  });
  return [h('a', { className: 'retour', href: '#campagnes' }, icone('retour'), 'Campagnes'),
    h('section', { className: `bandeau gestion f-${couleurDe(donnees.campagnes, c.id)}` }, h('div', {}, h('h1', {}, c.titre),
      h('p', { className: 'fort', id: 'etatCampagne' }, libelle),
      h('p', {}, `${pluriel(c.taches.length, 'phrase')} en ${c.langue}, ${fcfa(c.prix)} par voix acceptée`),
      h('p', { className: 'doux' }, `${c.reviewersRequis === 2 ? 'Double revue' : 'Revue simple'} · délai de recours ${c.delaiRecoursJours ?? 14} jours`),
      c.etat !== 'open' && h('p', {}, M.messageCampagneNonOuverte(c.etat)),
      !c.textesRelus && pastille('prudence', 'Phrases non relues par un locuteur')),
    h('div', { className: 'rang' }, ...actions, bouton('Inviter', { href: '#equipe', genre: 'blanc', i: 'plus', id: 'equipe' }), bouton('Exporter', { id: 'exporter', i: 'export', disabled: !M.exportables(c, miens).length, clic: (ev) => essayer(() => exporter(ev.currentTarget, c, miens, donnees, api)) }))),
    h('div', { className: 'grille deux' },
      carte(`${n.accepte} voix acceptée${n.accepte > 1 ? 's' : ''} sur ${recues} reçue${recues > 1 ? 's' : ''}`, barre(n), legende(n), h('p', { className: 'bouts total' }, h('span', {}, 'Somme due'), h('b', { id: 'montant' }, fcfa(n.du)))),
      carte('Contributeurs', dues.length ? h('ul', { className: 'lignes' }, dues.slice(0, tousVisibles ? undefined : 4).map((d) => h('li', {}, avatar(d.nom), h('b', { className: 'txt' }, d.nom), h('span', { className: 'doux' }, `${d.nombre} voix`), h('b', { className: 'num' }, fcfa(d.total)))))
        : h('p', { className: 'doux' }, 'Les sommes dues apparaîtront ici dès la première voix acceptée.'),
      dues.length > 4 && !tousVisibles && bouton(`Voir les ${dues.length} contributeurs`, { genre: 'texte', clic: () => { tousVisibles = true; actualiser(); } }))),
    carte('Avancement par phrase', tableau(['Phrase', { titre: 'Voix reçues', classe: 'pc large' }, { titre: 'Acceptées', classe: 'num' }, { titre: 'À vérifier', classe: 'num pc' }, { titre: 'À corriger', classe: 'num pc' }, { titre: 'Rejetées', classe: 'num pc' }], M.couverture(c, miens).map((t) => h('tr', {},
      h('th', { scope: 'row' }, fon(c, t.texte), h('small', {}, t.traduction), h('span', { className: 'tel' }, barre(t))), h('td', { className: 'pc large' }, barre(t)), h('td', { className: 'num' }, h('b', {}, String(t.accepte))), h('td', { className: 'num pc' }, String(t.envoye)), h('td', { className: 'num pc' }, String(t.a_corriger)), h('td', { className: 'num pc' }, String(t.rejete)))))),
    retires.length > 0 && h('section', { className: 'carte', id: 'retraits' }, h('h2', {}, 'Accords retirés'), h('p', { className: 'doux' }, 'Ces voix sont effacées de la plateforme et sortent des prochains exports. Supprimez-les aussi des exports déjà transmis.'),
      h('ul', { className: 'lignes' }, retires.map((a) => h('li', {}, h('span', { className: 'txt' }, h('b', {}, a.contributeurNom), h('small', {}, `contributeur_id : ${a.contributeurId}`)), h('span', { className: 'doux' }, jour(a.retireLe)))))),
    carte('Règles et versions', versions.length ? h('ul', { className: 'lignes', id: 'versions' }, versions.map((v) => h('li', {},
      h('span', { className: 'txt' }, h('b', {}, `Version ${v.numero} · ${M.libelleStatutVersion(v.statut)}`),
        h('small', {}, `${v.auteurNom || 'Système'} · effet le ${jour(v.dateEffet)}${v.approuveParNom ? ` · approuvée par ${v.approuveParNom}` : ''}${v.motif ? ` · ${v.motif}` : ''}`)),
      M.peutApprouverVersion(v, moi) && bouton('Approuver', { genre: 'encre', id: `approuver-${v.id}`, clic: (ev) => essayer(async () => {
        const b = ev.currentTarget; b.disabled = true;
        try { await api.approuverVersion(c.id, v.id); dire(`Version ${v.numero} approuvée.`); } finally { b.disabled = false; }
      }) })))) : h('p', { className: 'doux' }, 'Les versions des règles apparaîtront ici.')),
    carte('Historique', historique.length ? h('ul', { className: 'lignes', id: 'historique' }, historique) : h('p', { className: 'doux' }, 'Aucun changement enregistré.')),
    carteRecours,
    carteTie,
    carteAffectations,
    carte('L\'export', h('p', { className: 'doux' }, sonsGardes(donnees)), !retires.length && h('p', { className: 'doux' }, 'Aucun accord retiré sur cette campagne.'))];
}

async function exporter(b, c, elements, donnees, api) {
  b.disabled = true;
  try {
    const fichiers = await M.preparerExport({ campagne: c, elements, accords: donnees.accords, versions: donnees.versions || [] }, api.lireAudio, new Date().toISOString());
    await api.signalerExport(c.id); // le serveur garde la trace de chaque export
    const slug = c.titre.normalize('NFD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
    const lien = h('a', { href: URL.createObjectURL(new Blob([M.creerZip(fichiers)], { type: 'application/zip' })), download: `orqelya-${slug || 'export'}.zip` });
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 10000);
    dire('Jeu de données exporté.');
  } finally { b.disabled = false; }
}

// ---------- Nouvelle campagne et modification ----------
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

let lotMoyen = 'Mobile Money';
let lotDevise = '';
export function sommes({ donnees, api, actualiser }) {
  const dues = M.sommesDues(donnees.elements);
  const total = dues.reduce((t, d) => t + d.total, 0);
  const sommes = donnees.sommesDues || [];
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
  return [h('section', { className: 'bandeau f-mangue' }, h('div', {}, h('h1', { className: 'petit' }, 'Sommes dues'), montant(total)), h('p', { className: 'etroit' }, 'Calculées sur les voix acceptées, au prix de chaque campagne. ORQELYA n\'envoie pas encore l\'argent : les tentatives et les règlements sont notés à la main.')),
    h('section', { className: 'carte' }, dues.length ? tableau(['Contributeur', { titre: 'Part du total', classe: 'pc large' }, { titre: 'Voix acceptées', classe: 'num pc' }, { titre: 'Somme due', classe: 'num' }], [...dues.map((d) => h('tr', {},
      h('th', { scope: 'row' }, h('span', { className: 'personne' }, avatar(d.nom), h('span', {}, d.nom, h('small', { className: 'tel' }, `${d.nombre} voix acceptée${d.nombre > 1 ? 's' : ''}`)))), h('td', { className: 'pc large' }, h('div', { className: 'barre part' }, h('i', { className: 's-accepte', style: `width:${total ? (d.total / dues[0].total) * 100 : 0}%` }))),
      h('td', { className: 'num pc' }, nombre(d.nombre)), h('td', { className: 'num' }, h('b', {}, fcfa(d.total))))),
    h('tr', { className: 'total' }, h('th', { scope: 'row' }, 'Total'), h('td', { className: 'pc large' }), h('td', { className: 'num pc' }, h('b', {}, nombre(dues.reduce((t, d) => t + d.nombre, 0)))), h('td', { className: 'num' }, h('b', {}, fcfa(total))))])
      : h('p', { className: 'doux' }, 'Les sommes dues apparaîtront ici dès la première voix acceptée.'),
    sommes.length > 0 && h('p', { className: 'doux' }, `Réglé net : ${fcfa(regleNet)} sur ${fcfa(sommes.filter((s) => s.statut !== 'annule').reduce((t, s) => t + s.montant, 0))}.`)),
    formulaireLot, ...listeLots];
}

// ---------- Historique ----------
export function historique({ donnees }) {
  const evenements = donnees.audit || [];
  return [tete('Historique'),
    evenements.length
      ? carte(`${pluriel(evenements.length, 'action')} enregistrée${evenements.length > 1 ? 's' : ''}`,
        h('p', { className: 'doux' }, 'Invitations, comptes, accords, campagnes, décisions et exports.'),
        h('ul', { className: 'lignes', id: 'historiqueActions' }, evenements.map((a) => {
          const detail = M.resumeAudit(a);
          return h('li', {},
            h('span', { className: 'txt' },
              h('b', {}, M.libelleActionAudit(a.action)),
              detail && h('small', {}, detail),
              h('small', {}, `${a.acteurNom || 'Système'} · ${Quand(a.le)} · ${a.resultat === 'refus' ? 'Refusé' : 'Succès'}`)));
        })))
      : carte('Aucune action enregistrée', h('p', { className: 'doux' }, 'Les actions sensibles apparaîtront ici dès qu\'elles auront lieu.'))];
}

// ---------- Équipe ----------
const ROLES = { reviewer: 'Reviewer', contributeur: 'Contributeur', responsable: 'Responsable' };
const PLACES = 100; // un lien de contributeur se partage dans un groupe
let role = 'contributeur';
let secret = null; // lien ou mot de passe à transmettre, affiché une fois
let gere = null; // compte dont les actions sont ouvertes
let confirme = false;
const lienDe = (code) => `${location.origin}/#invitation=${code}`;
async function copier(texte) { try { await navigator.clipboard.writeText(texte); dire('Copié.'); } catch { dire('La copie a échoué. Sélectionnez le texte à la main.'); } }

export function quitterEquipe() { secret = null; gere = null; confirme = false; }
export function equipe({ donnees, moi, api, actualiser, reglages }) {
  const { membres, invitations } = donnees;
  const agir = (action) => (ev) => essayer(async () => { const b = ev.currentTarget; b.disabled = true; try { await action(); } finally { b.disabled = false; } });
  const actions = (m) => {
    const choixRole = h('select', { id: `role-membre-${m.id}`, 'aria-label': `Nouveau rôle de ${m.nom}` },
      Object.entries(ROLES).filter(([k]) => k !== m.role).map(([k, nom]) => h('option', { value: k }, nom)));
    return h('div', { className: 'rang actions' }, m.role !== 'responsable' && bouton('Nouveau mot de passe', {
      genre: 'texte', clic: agir(async () => { secret = { titre: `Nouveau mot de passe de ${m.nom}, affiché une seule fois`, texte: await api.nouveauMotDePasse(m.id) }; gere = null; actualiser(); scrollTo(0, 0); }),
    }), choixRole, bouton('Changer le rôle', {
      genre: 'texte', id: `changer-role-${m.id}`, clic: agir(async () => { await api.changerRole(m.id, choixRole.value); dire(`Le rôle de ${m.nom} est maintenant ${ROLES[choixRole.value].toLowerCase()}.`); actualiser(); }),
    }), bouton(confirme ? 'Confirmer la désactivation' : 'Désactiver', { genre: 'texte danger', id: `desactiver-${m.id}`, clic: agir(async () => { if (!confirme) { confirme = true; actualiser(); return; } confirme = false; gere = null; await api.desactiver(m.id); dire(`Le compte de ${m.nom} est désactivé.`); actualiser(); }) }));
  };
  return [h('h1', {}, 'Équipe'),
    donnees.conserverVoix && !donnees.copieDeSecours && h('p', { className: 'avis' }, icone('alerte'), h('span', {}, 'Les voix n\'ont pas de copie de secours hors du serveur. Réglez-la avant une vraie collecte.')),
    h('section', { className: 'inviter f-hibiscus' },
      h('div', {},
        h('h2', {}, 'Inviter quelqu\'un'),
        h('fieldset', {}, h('legend', {}, 'Rôle'), Object.entries(ROLES).map(([k, nom]) => h('label', {}, h('input', { type: 'radio', name: 'role', id: `role-${k}`, value: k, checked: k === role, onchange: () => { role = k; secret = null; actualiser(); } }), nom))),
        h('p', {}, role === 'contributeur' ? `Un seul lien sert à ${PLACES} personnes.` : 'Un lien sert à une seule personne.'),
        reglages?.envoiCourriel && h('div', {}, champ('invitationCourriel', 'Adresse e-mail (facultatif)', {
          type: 'email', maxLength: 200, autocomplete: 'off', placeholder: 'personne@exemple.com',
          aide: 'Envoie le lien par e-mail. Le lien reste affiché pour le copier aussi.',
        }))),
      secret ? h('div', { className: 'lien' }, h('p', { className: 'fort' }, secret.titre), h('div', {}, h('code', { id: 'aTransmettre' }, secret.texte), bouton('Copier', { genre: 'encre', i: 'copie', clic: () => copier(secret.texte) })))
        : bouton('Créer le lien', { id: 'inviter', genre: 'encre grand', clic: agir(async () => {
          const courriel = $('invitationCourriel')?.value.trim() || undefined;
          const reponse = await api.inviter(role, role === 'contributeur' ? PLACES : 1, courriel);
          secret = { titre: reponse.envoye ? 'Lien envoyé par e-mail, à copier aussi' : 'Lien à envoyer, valable 14 jours', texte: lienDe(reponse.code) };
          actualiser();
        }) })),
    invitations.length > 0 && carte('Liens actifs', h('ul', { className: 'lignes' }, invitations.map((i) => h('li', {}, h('span', { className: 'txt' }, h('b', {}, ROLES[i.role]), h('small', {}, `${pluriel(i.places - i.utilisees, 'place')}, jusqu'au ${jour(i.expireLe)}`)),
      bouton('Copier', { genre: 'texte', clic: () => copier(lienDe(i.code)) }), bouton('Annuler', { genre: 'texte danger', clic: agir(() => api.annulerInvitation(i.code)) }))))),
    carte(pluriel(membres.length, 'membre'), tableau(['Nom', { titre: 'Rôle', classe: 'pc' }, { titre: 'Adresse e-mail', classe: 'pc' }, h('span', { className: 'cache' }, 'Actions')], membres.flatMap((m) => [h('tr', {},
      h('th', { scope: 'row' }, h('span', { className: 'personne' }, avatar(m.nom), h('span', {}, m.nom, h('small', { className: 'tel' }, ROLES[m.role])))), h('td', { className: 'pc' }, ROLES[m.role]), h('td', { className: 'pc' }, m.courriel),
      h('td', { className: 'fin' }, m.id === moi.id ? h('span', { className: 'doux' }, 'Vous') : bouton('Gérer', { genre: 'contour', id: `gerer-${m.id}`, 'aria-expanded': String(gere === m.id), 'aria-label': `Gérer le compte de ${m.nom}`, clic: () => { gere = gere === m.id ? null : m.id; confirme = false; actualiser(); } }))),
    gere === m.id && h('tr', { className: 'suite' }, h('td', { colSpan: 4 }, h('small', { className: 'tel' }, m.courriel), actions(m)))]).filter(Boolean)))];
}
