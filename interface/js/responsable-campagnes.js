// Liste des campagnes, et une campagne.
import * as M from './domaine.js';
import { aucune, avatar, barre, bouton, carte, couleurDe, deCampagne, dire, essayer, fcfa, fon, h, icone, jour, legende, motif, nouvelle, pastille, pluriel, tableau, tete } from './dom.js';

const duesDe = (d, c) => M.aPayer(d.sommesDues.filter((s) => s.campagneId === c.id));

export function campagnes({ donnees }) {
  if (!donnees.campagnes.length) return aucune();
  return [tete('Campagnes', nouvelle()), h('div', { className: 'grille' }, [...donnees.campagnes].reverse().map((c) => {
    const n = M.compter(deCampagne(donnees, c));
    const couleur = couleurDe(donnees.campagnes, c.id);
    return h('a', { className: 'dossier', href: `#campagnes/${c.id}` }, h('div', { className: `vignette f-${couleur}` }, motif(couleur)), h('div', {}, h('h2', {}, c.titre),
      h('p', { className: 'doux' }, `${M.libelleEtatCampagne(c.etat)} · ${pluriel(c.taches.length, 'phrase')} en ${c.langue}, ${fcfa(c.prix)} par voix`), barre(n), h('p', { className: 'bouts' }, h('span', {}, `${n.accepte} acceptée${n.accepte > 1 ? 's' : ''}`), h('b', {}, `${fcfa(M.totalDe(duesDe(donnees, c)))} à payer`))));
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
  const dues = duesDe(donnees, c);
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
      carte(`${n.accepte} voix acceptée${n.accepte > 1 ? 's' : ''} sur ${recues} reçue${recues > 1 ? 's' : ''}`, barre(n), legende(n), h('p', { className: 'bouts total' }, h('span', {}, 'À payer'), h('b', { id: 'montant' }, fcfa(M.totalDe(dues))))),
      carte('Contributeurs', dues.length ? h('ul', { className: 'lignes' }, dues.slice(0, tousVisibles ? undefined : 4).map((d) => h('li', {}, avatar(d.nom), h('b', { className: 'txt' }, d.nom), h('span', { className: 'doux' }, `${d.nombre} voix`), h('b', { className: 'num' }, fcfa(d.total)))))
        : h('p', { className: 'doux' }, 'Rien à payer pour le moment.'),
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
