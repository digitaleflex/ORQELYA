// Règles du parcours, communes au navigateur et au serveur. Aucun accès à l'écran ni au stockage.
//
// Vocabulaire repris de docs/02-domain/DOMAIN_SPECIFICATION.md :
//   campagne -> tâche (une phrase à lire) -> contribution -> élément (une prise) -> révision (une version immuable)
// L'élément est l'unité que l'on valide, que l'on paie et que l'on exporte ; chaque correction crée une révision.

/** Erreur dont le message peut être montré tel quel à la personne. */
export class ErreurMetier extends Error {}

/** Une adresse e-mail seule, sans rien qui puisse ajouter un champ à un lien `mailto:`. */
export const estCourriel = (texte) => /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(texte);

export const DUREE_MIN_MS = 700;
export const DUREE_MAX_MS = 20000;
export const MOTIFS = ['Bruit de fond', 'Voix trop faible', 'Phrase incomplète', 'Mauvaise phrase', 'Mauvaise prononciation'];
export const RESULTATS = ['accepte', 'rejete', 'a_corriger'];

// ---------- Affectations des reviewers ----------
export const ETATS_AFFECTATION = ['assigned', 'in_progress', 'completed', 'recused'];
export const LIBELLES_AFFECTATION = { assigned: 'Affecté', in_progress: 'En cours', completed: 'Terminé', recused: 'Récusé' };
export const libelleAffectation = (etat) => LIBELLES_AFFECTATION[etat] || etat;
/** Nombre de voix en attente à qui il manque au moins un reviewer. */
export const voixSansReviewer = (elements, affectations, requis = 1) => elements.filter((e) => e.statut === 'envoye' && !e.retireLe && !e.effaceLe
  && affectations.filter((a) => a.revisionId === e.revisionId && ['initial', 'second_reviewer'].includes(a.tour) && affectationActive(a)).length < requis).length;
/** Une affectation récusée ne donne plus accès à la voix. */
export const affectationActive = (affectation) => Boolean(affectation) && !['recused'].includes(affectation.etat);

export const TOURS_REVUE = ['initial', 'second_reviewer', 'tie_breaker', 'appel'];
export const LIBELLES_TOUR = {
  initial: 'Premier avis', second_reviewer: 'Second avis', tie_breaker: 'Troisième avis', appel: 'Recours',
};
export const libelleTour = (tour) => LIBELLES_TOUR[tour] || tour || '';

/** Nombre de reviewers d'une campagne : un par défaut, deux pour une double revue. */
export const REVIEWERS_REQUIS = [1, 2];
export const verifierReviewersRequis = (valeur) => {
  const n = Number(valeur);
  if (!Number.isInteger(n) || !REVIEWERS_REQUIS.includes(n)) throw new ErreurMetier('Le nombre de reviewers doit être 1 ou 2.');
  return n;
};

// ---------- Recours (#10, #34) ----------
export const DELAI_RECOURS_JOURS = 14;
export const DELAI_RECOURS_MAX_JOURS = 30;
export const PLAFOND_RECOURS_EXCEPTION_JOURS = 60;
const JOUR_MS = 24 * 60 * 60 * 1000;
export const TYPES_MOTIF_RECOURS = ['erreur_de_fait', 'mauvaise_application_des_regles',
  'irregularite_de_procedure', 'conflit_interets', 'element_nouveau', 'autre'];
export const LIBELLES_MOTIF_RECOURS = {
  erreur_de_fait: 'Erreur de fait',
  mauvaise_application_des_regles: 'Mauvaise application des règles',
  irregularite_de_procedure: 'Irrégularité de procédure',
  conflit_interets: 'Conflit d\'intérêts non traité',
  element_nouveau: 'Élément nouveau et pertinent',
  autre: 'Autre motif',
};
export const libelleMotifRecours = (motif) => LIBELLES_MOTIF_RECOURS[motif] || motif || '';
export const MOTIFS_RECOURS_EXCEPTION = ['conflit_interets', 'element_nouveau'];
export const STATUTS_RECOURS = ['soumis', 'en_examen', 'decide', 'irrecevable'];
export const LIBELLES_STATUTS_RECOURS = {
  soumis: 'Déposé', en_examen: 'En examen', decide: 'Décidé', irrecevable: 'Irrecevable',
};
export const libelleStatutRecours = (statut) => LIBELLES_STATUTS_RECOURS[statut] || statut || '';
export const RESULTATS_RECOURS = ['confirme', 'infirme', 'renvoie'];
export const LIBELLES_RESULTATS_RECOURS = { confirme: 'Confirmée', infirme: 'Infirmée', renvoie: 'Renvoyée' };
export const libelleResultatRecours = (resultat) => LIBELLES_RESULTATS_RECOURS[resultat] || resultat || '';
export const verifierDelaiRecoursJours = (valeur) => {
  const n = Number(valeur);
  if (!Number.isInteger(n) || n < 1 || n > DELAI_RECOURS_MAX_JOURS) {
    throw new ErreurMetier(`Le délai de recours doit être compris entre 1 et ${DELAI_RECOURS_MAX_JOURS} jours.`);
  }
  return n;
};

/**
 * Date limite de dépôt d'un recours. Le délai part de la décision (14 jours par défaut,
 * réglable jusqu'à 30). Pour un conflit non déclaré ou un élément nouveau, il part de la
 * découverte, sans jamais dépasser 60 jours après la décision.
 */
/**
 * @param {{ decisionLe: string, jours?: number, typeMotif?: string, decouvertLe?: string | null, maintenant?: number }} options
 */
export function calculerDelaiRecours({ decisionLe, jours = DELAI_RECOURS_JOURS, typeMotif = 'autre', decouvertLe = null, maintenant = Date.now() }) {
  const decision = new Date(decisionLe).getTime();
  if (!Number.isFinite(decision)) throw new ErreurMetier('La date de la décision est invalide.');
  const delai = Math.min(DELAI_RECOURS_MAX_JOURS, Math.max(1, Number.isFinite(Number(jours)) ? Math.round(Number(jours)) : DELAI_RECOURS_JOURS));
  const ordinaire = decision + delai * JOUR_MS;
  if (!MOTIFS_RECOURS_EXCEPTION.includes(typeMotif)) return new Date(ordinaire).toISOString();
  const decouverte = decouvertLe === null || decouvertLe === undefined || decouvertLe === ''
    ? Number(maintenant) : new Date(decouvertLe).getTime();
  if (!Number.isFinite(decouverte)) throw new ErreurMetier('Indiquez la date de découverte de l\'élément.');
  const etendu = Math.max(decision, decouverte) + delai * JOUR_MS;
  const plafond = decision + PLAFOND_RECOURS_EXCEPTION_JOURS * JOUR_MS;
  return new Date(Math.min(plafond, Math.max(ordinaire, etendu))).toISOString();
}

export const recoursDansLeDelai = (recours, maintenant = Date.now()) =>
  Boolean(recours?.delaiLe) && new Date(recours.delaiLe).getTime() >= new Date(maintenant).getTime();

/** Un contributeur peut contester une décision finale, une seule fois par décision, dans le délai absolu, tant que sa voix peut être réécoutée. */
export function peutContesterDecision(element, recours = [], maintenant = Date.now()) {
  const decision = element?.decision;
  if (element?.retireLe || element?.effaceLe) return false;
  if (!decision || element.statut === 'envoye' || !['accepte', 'rejete', 'a_corriger'].includes(element.statut)) return false;
  if (decision.tour === 'appel') return false;
  if (recours.some((r) => r.elementId === element.id && (r.decisionId === decision.decisionId || r.decisionId === undefined))) return false;
  const decisionLe = new Date(decision.le).getTime();
  if (!Number.isFinite(decisionLe)) return false;
  return new Date(maintenant).getTime() <= decisionLe + PLAFOND_RECOURS_EXCEPTION_JOURS * JOUR_MS;
}

// ---------- États d'une campagne ----------
export const ETATS_CAMPAGNE = ['draft', 'configured', 'open', 'paused', 'completed', 'cancelled', 'archived'];
export const LIBELLES_ETATS_CAMPAGNE = {
  draft: 'Brouillon', configured: 'Configurée', open: 'Ouverte', paused: 'En pause',
  completed: 'Terminée', cancelled: 'Annulée', archived: 'Archivée',
};
export const libelleEtatCampagne = (etat) => LIBELLES_ETATS_CAMPAGNE[etat] || etat;

/** Transitions permises entre les états d'une campagne. */
export const TRANSITIONS_CAMPAGNE = {
  draft: ['configured', 'cancelled'],
  configured: ['open', 'cancelled'],
  open: ['paused', 'completed', 'cancelled'],
  paused: ['open', 'completed', 'cancelled'],
  completed: ['archived'],
  cancelled: ['archived'],
  archived: [],
};
export const transitionCampagnePermise = (de, vers) => Boolean(TRANSITIONS_CAMPAGNE[de]?.includes(vers));
export function verifierTransitionCampagne(de, vers) {
  if (!transitionCampagnePermise(de, vers)) {
    throw new ErreurMetier(`Une campagne ${libelleEtatCampagne(de).toLowerCase()} ne peut pas passer à « ${libelleEtatCampagne(vers)} ».`);
  }
  return vers;
}

/** Une campagne se modifie tant qu'elle n'a pas été ouverte. */
export const campagneModifiable = (etat) => etat === 'draft' || etat === 'configured';
export const campagneOuverte = (etat) => etat === 'open';

// ---------- Versions des règles d'une campagne ----------
export const STATUTS_VERSION = ['draft', 'pending_approval', 'approved', 'active', 'superseded'];
export const LIBELLES_STATUTS_VERSION = {
  draft: 'Brouillon', pending_approval: 'En attente d\'approbation', approved: 'Approuvée',
  active: 'Active', superseded: 'Remplacée',
};
export const libelleStatutVersion = (statut) => LIBELLES_STATUTS_VERSION[statut] || statut;

/** Une date d'effet doit être dans le futur : une règle ne s'applique pas dans le passé. */
export function verifierDateEffet(date, maintenant = Date.now()) {
  const temps = new Date(date).getTime();
  if (!Number.isFinite(temps)) throw new ErreurMetier('Indiquez une date d\'effet valide.');
  if (temps <= maintenant) throw new ErreurMetier('La date d\'effet doit être dans le futur.');
  return new Date(temps).toISOString();
}

/** L'auteur d'une version ne peut pas l'approuver : un autre responsable le fait. */
export const peutApprouverVersion = (version, moi) =>
  Boolean(version && moi && version.statut === 'pending_approval' && version.auteurId !== moi.id && moi.role === 'responsable');

/** Version approuvée (ou active) dont la date d'effet est atteinte, la plus récente. */
export function versionApplicable(versions, campagneId, maintenant = Date.now()) {
  const temps = new Date(maintenant).getTime();
  return (versions || [])
    .filter((v) => v.campagneId === campagneId && ['approved', 'active'].includes(v.statut) && new Date(v.dateEffet).getTime() <= temps)
    .sort((a, b) => (new Date(b.dateEffet) - new Date(a.dateEffet)) || (b.numero - a.numero))[0] || null;
}

/** Message montré à la personne quand la campagne n'accepte plus d'accord ni de voix. */
export function messageCampagneNonOuverte(etat) {
  if (etat === 'paused') return 'Cette campagne est en pause. Aucune nouvelle voix n\'est acceptée pour le moment.';
  if (etat === 'completed') return 'Cette campagne est terminée. Aucune nouvelle voix n\'est acceptée.';
  if (etat === 'cancelled') return 'Cette campagne est annulée. Aucune nouvelle voix n\'est acceptée.';
  if (etat === 'archived') return 'Cette campagne est archivée. Aucune nouvelle voix n\'est acceptée.';
  return 'Cette campagne n\'est pas encore ouverte.';
}

export function exigerCampagneOuverte(campagne) {
  if (!campagneOuverte(campagne?.etat)) throw new ErreurMetier(messageCampagneNonOuverte(campagne?.etat));
}

export const MODELE_ACCORD = "J'accepte que [nom de l'organisation] enregistre ma voix pour cette campagne. "
  + "Mes enregistrements seront écoutés par un reviewer. S'ils sont acceptés, ils pourront être transmis dans un jeu de données "
  + "avec la phrase lue et un identifiant à la place de mon nom, pour [usage prévu]. "
  + "Je peux retirer mon accord à tout moment. Mes enregistrements seront alors effacés de la plateforme, "
  + "mais pas des copies déjà transmises. Pour toute question : [contact].";

/** Modèle quand la plateforme efface chaque voix après la revue. */
export const MODELE_ACCORD_COURT = "J'accepte que [nom de l'organisation] enregistre ma voix pour cette campagne. "
  + "Mes enregistrements seront écoutés par un reviewer, puis effacés peu après sa décision. "
  + "La phrase lue, la durée, la décision et la somme due seront gardées, pour [usage prévu]. "
  + "Je peux retirer mon accord à tout moment. Pour toute question : [contact].";

/** Le modèle doit être complété : les parties entre crochets bloquent la création. */
export function verifierTexteAccord(texte) {
  const propre = String(texte).trim();
  if (propre.length < 40) throw new ErreurMetier('Écrivez le texte de l\'accord que les contributeurs devront accepter.');
  if (/\[[^\]]*\]/.test(propre)) throw new ErreurMetier('Complétez les parties entre crochets dans le texte de l\'accord.');
  return propre;
}

/** Une phrase par ligne, avec une traduction facultative après « | ». */
export function lirePhrases(texte) {
  const vues = new Set();
  const taches = [];
  for (const ligne of String(texte).split('\n')) {
    const [phrase, ...reste] = ligne.split('|');
    const propre = phrase.trim().normalize('NFC');
    if (!propre || vues.has(propre)) continue;
    vues.add(propre);
    taches.push({ id: `t${taches.length + 1}`, texte: propre, traduction: reste.join('|').trim() });
  }
  return taches;
}

export function creerCampagne({ titre, langue, prix, phrases, textesRelus, accordTexte,
  reviewersRequis = 1, delaiRecoursJours = DELAI_RECOURS_JOURS }, { id, maintenant }) {
  const taches = lirePhrases(phrases);
  const montant = Number(prix);
  if (!String(titre).trim()) throw new ErreurMetier('Donnez un titre à la campagne.');
  if (!String(langue).trim()) throw new ErreurMetier('Indiquez la langue.');
  if (String(prix).trim() === '' || !Number.isInteger(montant) || montant < 0) {
    throw new ErreurMetier('Le prix doit être un nombre entier de FCFA.');
  }
  if (!taches.length) throw new ErreurMetier('Ajoutez au moins une phrase à lire.');
  if (taches.length > 200) throw new ErreurMetier('Une campagne accepte 200 phrases au maximum.');
  return {
    id, titre: titre.trim(), langue: langue.trim(), prix: montant, devise: 'XOF',
    textesRelus: Boolean(textesRelus), taches, etat: 'draft', creeLe: maintenant,
    reviewersRequis: verifierReviewersRequis(reviewersRequis),
    delaiRecoursJours: verifierDelaiRecoursJours(delaiRecoursJours),
    ...(accordTexte && { accordTexte }),
  };
}

export const idAccord = (campagneId, contributeurId) => `${campagneId}~${contributeurId}`;

export function creerAccord(campagne, contributeur, maintenant) {
  exigerCampagneOuverte(campagne);
  return {
    id: idAccord(campagne.id, contributeur.id), campagneId: campagne.id,
    contributeurId: contributeur.id, contributeurNom: contributeur.nom,
    version: '1', texte: campagne.accordTexte, donneLe: maintenant,
    ...(campagne.versionId !== undefined && { versionId: campagne.versionId }),
  };
}

/** L'accord est obligatoire et le prix est figé au moment de l'envoi. */
export function creerElement({ campagne, tacheId, contributeur, accord, audio }, { id, maintenant, revisionId = id }) {
  exigerCampagneOuverte(campagne);
  if (!accord || accord.retireLe || accord.campagneId !== campagne.id || accord.contributeurId !== contributeur.id) {
    throw new ErreurMetier('L\'accord du contributeur est obligatoire avant tout envoi.');
  }
  if (!campagne.taches.some((t) => t.id === tacheId)) throw new ErreurMetier('Cette phrase ne fait pas partie de la campagne.');
  if (audio.dureeMs < DUREE_MIN_MS) throw new ErreurMetier('L\'enregistrement est trop court.');
  return {
    id, contributionId: id, revisionId, revisionNumero: 1, revisions: [],
    campagneId: campagne.id, tacheId, contributeurId: contributeur.id, contributeurNom: contributeur.nom,
    accordId: accord.id, prix: campagne.prix, devise: campagne.devise, statut: 'envoye', motif: null,
    ...(campagne.versionId !== undefined && { versionId: campagne.versionId, versionNumero: campagne.versionNumero }),
    source: audio.source, mime: audio.mime, dureeMs: Math.round(audio.dureeMs), octets: audio.octets,
    sha256: audio.sha256, cretes: audio.cretes, creeLe: maintenant, effaceLe: null, decision: null,
  };
}

/** Une correction ou une nouvelle prise après rejet crée une révision : la fiche précédente est conservée. */
export function nouvelleRevision(element, audio, { revisionId, maintenant }) {
  if (element.retireLe) throw new ErreurMetier('Cette voix a été retirée.');
  if (!['rejete', 'a_corriger'].includes(element.statut)) {
    throw new ErreurMetier('Cette voix n\'est pas à corriger.');
  }
  if (audio.dureeMs < DUREE_MIN_MS) throw new ErreurMetier('L\'enregistrement est trop court.');
  const { revisions = [], ...fiche } = element;
  const numero = (element.revisionNumero || 1) + 1;
  return {
    ...element, revisionId: revisionId || `${element.id}-r${numero}`, revisionNumero: numero,
    source: audio.source, mime: audio.mime, dureeMs: Math.round(audio.dureeMs), octets: audio.octets,
    sha256: audio.sha256, cretes: audio.cretes, statut: 'envoye', motif: null, decision: null,
    creeLe: maintenant, effaceLe: null, revisions: [...revisions, fiche],
  };
}

export function decider(element, { resultat, accepte, aCorriger = false, motif = '' }, maintenant) {
  if (resultat === undefined && accepte === undefined && !aCorriger) throw new ErreurMetier('Décision inconnue.');
  const choix = resultat ?? (aCorriger ? 'a_corriger' : accepte === false ? 'rejete' : 'accepte');
  if (!RESULTATS.includes(choix)) throw new ErreurMetier('Décision inconnue.');
  if (element.statut !== 'envoye') throw new ErreurMetier('Cet enregistrement a déjà reçu une décision.');
  if (choix !== 'accepte' && !motif) {
    throw new ErreurMetier(choix === 'a_corriger' ? 'Une demande de correction doit avoir un motif.' : 'Un rejet doit avoir un motif.');
  }
  return {
    ...element, statut: choix, motif: choix === 'accepte' ? null : motif,
    decision: { resultat: choix, motif: choix === 'accepte' ? '' : motif, le: maintenant },
  };
}

export const annulerDecision = (element) => ({ ...element, statut: 'envoye', motif: null, decision: null });

/** L'état d'une contribution se calcule depuis ses éléments ; ce n'est jamais une décision. */
export function etatContribution(elements) {
  const uniques = [...new Map((elements || []).map((e) => [e.id, e])).values()];
  if (!uniques.length) return 'vide';
  const n = (statut) => uniques.filter((e) => e.statut === statut).length;
  const accepte = n('accepte'); const rejete = n('rejete'); const aCorriger = n('a_corriger'); const envoye = n('envoye');
  if (accepte === uniques.length) return 'acceptee';
  if (rejete === uniques.length) return 'rejetee';
  if (aCorriger === uniques.length) return 'a_corriger';
  if (envoye === uniques.length) return 'en_verification';
  if (accepte > 0) return 'partiellement_acceptee';
  if (aCorriger > 0) return 'a_corriger';
  if (envoye > 0) return 'en_verification';
  return 'rejetee';
}

/** Phrases que ce contributeur peut encore lire : jamais envoyées, rejetées ou à corriger, sans recours ouvert. */
export function tachesRestantes(campagne, elements, contributeurId) {
  const prises = new Set(elements
    .filter((e) => e.campagneId === campagne.id && e.contributeurId === contributeurId && !e.retireLe
      && (e.suspendu || !['rejete', 'a_corriger'].includes(e.statut)))
    .map((e) => e.tacheId));
  return campagne.taches.filter((t) => !prises.has(t.id));
}

export const campagneDe = (donnees, id) => donnees.campagnes.find((c) => c.id === id);

/**
 * L'accord actif de cette personne pour cette campagne, valable pour la version des règles
 * si elle est connue, ou pour un texte d'accord identique : changer le texte redemande l'accord.
 */
export const accordActif = (accords, campagneId, contributeurId, versionId, accordTexte) => accords
  .find((a) => a.campagneId === campagneId && a.contributeurId === contributeurId && !a.retireLe
    && (versionId === undefined || a.versionId === versionId || (accordTexte !== undefined && a.texte === accordTexte)));

/** Ce qu'il reste à payer à chaque personne, d'après les sommes dues du serveur. Une somme réglée, annulée ou suspendue n'y est pas. */
export function aPayer(sommes = []) {
  const personnes = new Map();
  for (const { statut, beneficiaireId, beneficiaireNom, montant } of sommes) {
    if (!['du', 'en_lot'].includes(statut)) continue;
    const ligne = personnes.get(beneficiaireId) ?? { beneficiaireId, nom: beneficiaireNom, nombre: 0, total: 0 };
    ligne.nombre += 1;
    ligne.total += montant;
    personnes.set(beneficiaireId, ligne);
  }
  return [...personnes.values()].sort((a, b) => b.total - a.total);
}
export const totalDe = (lignes) => lignes.reduce((t, l) => t + l.total, 0);

// ---------- Sommes dues, lots, tentatives et règlements (#35) ----------
export const STATUTS_SOMME_DUE = ['du', 'en_lot', 'regle', 'annule', 'suspendu'];
export const LIBELLES_STATUTS_SOMME_DUE = {
  du: 'À payer', en_lot: 'Dans un lot', regle: 'Réglée', annule: 'Annulée', suspendu: 'Suspendue par un recours',
};
export const libelleStatutSommeDue = (statut) => LIBELLES_STATUTS_SOMME_DUE[statut] || statut;

export const STATUTS_LOT = ['ouvert', 'termine', 'partiellement_termine', 'echoue', 'annule'];
export const LIBELLES_STATUTS_LOT = {
  ouvert: 'Ouvert', termine: 'Terminé', partiellement_termine: 'Partiellement terminé', echoue: 'Échoué', annule: 'Annulé',
};
export const libelleStatutLot = (statut) => LIBELLES_STATUTS_LOT[statut] || statut;
export const lotActif = (lot) => Boolean(lot) && lot.statut === 'ouvert';

export const STATUTS_ITEM_LOT = ['en_attente', 'regle', 'echoue', 'annule'];
export const LIBELLES_STATUTS_ITEM_LOT = {
  en_attente: 'En attente', regle: 'Réglé', echoue: 'Échoué', annule: 'Annulé',
};
export const libelleStatutItemLot = (statut) => LIBELLES_STATUTS_ITEM_LOT[statut] || statut;

export const STATUTS_TENTATIVE = ['reussi', 'echoue', 'inconnu'];
export const LIBELLES_STATUTS_TENTATIVE = { reussi: 'Réussi', echoue: 'Échoué', inconnu: 'Résultat inconnu' };
export const libelleStatutTentative = (statut) => LIBELLES_STATUTS_TENTATIVE[statut] || statut;

/** Un lot est homogène : un seul moyen de paiement et une seule devise, au moins une somme due. */
export function verifierLot({ moyen, devise, sommes }) {
  if (!String(moyen || '').trim()) throw new ErreurMetier('Indiquez le moyen de paiement du lot.');
  if (String(moyen).trim().length > 60) throw new ErreurMetier('Le moyen de paiement est trop long.');
  if (!String(devise || '').trim()) throw new ErreurMetier('Indiquez la devise du lot.');
  if (!sommes?.length) throw new ErreurMetier('Aucune somme due à regrouper pour cette devise.');
  if (sommes.some((s) => s.devise !== devise)) throw new ErreurMetier('Un lot ne regroupe qu\'une seule devise.');
  if (sommes.some((s) => s.statut !== 'du')) throw new ErreurMetier('Une somme due est déjà dans un lot ou réglée.');
  return { moyen: String(moyen).trim(), devise: String(devise).trim() };
}

/** Rapprochement éventuel d'une tentative au résultat inconnu. */
export const rapprochementDe = (tentativeId, rapprochements) =>
  (rapprochements || []).find((r) => r.tentativeId === tentativeId) || null;

/** Résultat effectif d'une tentative : le rapprochement tranche un résultat inconnu. */
export function resultatTentative(tentative, rapprochements = []) {
  if (tentative?.resultat !== 'inconnu') return tentative?.resultat;
  return rapprochementDe(tentative.id, rapprochements)?.resultat || 'inconnu';
}

/** Une tentative inconnue non rapprochée bloque toute nouvelle tentative. */
export const tentativeEnAttente = (tentatives = [], rapprochements = []) =>
  (tentatives || []).find((t) => resultatTentative(t, rapprochements) === 'inconnu') || null;

/** Dernière tentative effective pour un élément de lot. */
export const derniereTentative = (itemId, tentatives = [], rapprochements = []) => {
  const siennes = (tentatives || []).filter((t) => t.itemId === itemId).sort((a, b) => a.numero - b.numero);
  const derniere = siennes.at(-1) || null;
  return derniere ? { ...derniere, resultatEffectif: resultatTentative(derniere, rapprochements) } : null;
};

/** Montant net réglé pour une somme due : règlements moins corrections, sans modifier les écritures. */
export function montantRegle(sommeDueId, reglements = [], corrections = []) {
  const regs = (reglements || []).filter((r) => r.sommeDueId === sommeDueId);
  const ids = new Set(regs.map((r) => r.id));
  const regle = regs.reduce((t, r) => t + r.montantRegle, 0);
  const corrige = (corrections || []).filter((c) => ids.has(c.reglementId)).reduce((t, c) => t + c.montant, 0);
  return regle - corrige;
}

/** Ce qui reste dû sur une somme due, une fois les règlements et corrections comptés. */
export function resteAPayer(somme, reglements = [], corrections = []) {
  if (!somme || somme.statut === 'annule') return 0;
  return Math.max(0, somme.montant - montantRegle(somme.id, reglements, corrections));
}

export function compter(elements) {
  const n = { envoye: 0, accepte: 0, rejete: 0, a_corriger: 0 };
  for (const e of elements) {
    if (e.retireLe && e.statut !== 'accepte') continue; // une voix acceptée puis retirée reste comptée
    if (e.statut in n) n[e.statut] += 1;
  }
  return n;
}

/** Nombre d'enregistrements par statut pour chaque phrase de la campagne. */
export function couverture(campagne, elements) {
  return campagne.taches.map((t) => ({ ...t, ...compter(elements.filter((e) => e.campagneId === campagne.id && e.tacheId === t.id)) }));
}

/** Alertes des contrôles du son mesurés sur le serveur (#27). */
export const LIBELLES_ALERTES_CONTROLE = {
  duree_hors_limites: 'Durée hors limites',
  duree_ecart: 'Durée différente de celle annoncée',
  silence: 'Silence important',
  volume_faible: 'Volume faible',
  saturation: 'Saturation possible',
};
export const libelleAlerteControle = (code) => LIBELLES_ALERTES_CONTROLE[code] || code;

/** Signale un problème probable au reviewer. La décision reste humaine. */
export function alertes(element) {
  const liste = [];
  if (element.source === 'synthetique') liste.push('Signal de test, pas une voix');
  if (element.cretes?.length && Math.max(...element.cretes) < 0.05) liste.push('Son très faible');
  for (const code of element.alertesControles ?? []) {
    const libelle = libelleAlerteControle(code);
    if (!liste.includes(libelle)) liste.push(libelle);
  }
  if (element.controle?.statut === 'illisible' && !liste.includes('Son illisible')) liste.push('Son illisible');
  if (element.controle?.statut === 'echec' && !liste.includes('Contrôle du son indisponible')) liste.push('Contrôle du son indisponible');
  return liste;
}

// ---------- Export ----------

export function extension(mime) {
  if (mime.includes('mp4') || mime.includes('aac')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav')) return 'wav';
  return 'webm';
}

export function cellule(valeur) {
  let v = String(valeur ?? '');
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`; // évite l'exécution d'une formule dans un tableur
  return /[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
}

/** Éléments acceptés dont la voix n'a pas été retirée et qui ne sont pas suspendus par un recours. */
export const exportables = (campagne, elements) => elements.filter((e) => e.campagneId === campagne.id && e.statut === 'accepte' && !e.retireLe && !e.suspendu);

/** Lignes du jeu de données, sans le nom du contributeur, avec la version des règles de chaque enregistrement. */
export function lignesExport(campagne, elements, accords, versions = []) {
  const tachesCampagne = new Map(campagne.taches.map((t) => [t.id, t]));
  const parVersion = new Map((versions || []).map((v) => [v.id, v]));
  const parId = new Map(accords.map((a) => [a.id, a]));
  return exportables(campagne, elements)
    .map((e) => {
      const accord = parId.get(e.accordId);
      const version = e.versionId ? parVersion.get(e.versionId) : null;
      const taches = version && version.taches ? new Map(version.taches.map((t) => [t.id, t])) : tachesCampagne;
      const tache = taches.get(e.tacheId);
      if (!accord || !tache) throw new ErreurMetier(`Origine incomplète pour l'enregistrement ${e.id}.`);
      const versionId = e.versionId || version?.id || '';
      const numeroVersion = e.versionNumero ?? version?.numero ?? campagne.versionNumero ?? 1;
      return {
        fichier: e.effaceLe ? '' : `audio/${e.id}.${extension(e.mime)}`, enregistrement_id: e.id, campagne_id: campagne.id,
        regles_version: numeroVersion, regles_version_id: versionId,
        phrase_id: tache.id, texte: tache.texte, traduction: tache.traduction,
        langue: version?.langue ?? campagne.langue,
        texte_relu: (version?.textesRelus ?? campagne.textesRelus) ? 'oui' : 'non', contributeur_id: e.contributeurId, source: e.source,
        duree_ms: e.dureeMs, type_audio: e.mime, sha256: e.sha256, enregistre_le: e.creeLe,
        accord_id: accord.id, accord_version: accord.version, accord_le: accord.donneLe,
        accepte_le: e.decision.le, prix: e.prix, devise: e.devise,
      };
    });
}

export function enCsv(lignes) {
  if (!lignes.length) return '';
  const colonnes = Object.keys(lignes[0]);
  return `\uFEFF${[colonnes, ...lignes.map((l) => colonnes.map((c) => l[c]))].map((l) => l.map(cellule).join(',')).join('\r\n')}\r\n`;
}

/** Fichiers de l'export. `lireAudio(id)` renvoie les octets de l'enregistrement. */
export async function preparerExport({ campagne, elements, accords, versions = [] }, lireAudio, maintenant) {
  const lignes = lignesExport(campagne, elements, accords, versions);
  if (!lignes.length) throw new ErreurMetier('Aucun enregistrement accepté à exporter.');
  const utiles = new Set(lignes.map((l) => l.accord_id));
  const versionsUtilisees = new Set(lignes.map((l) => l.regles_version_id).filter(Boolean));
  const fichiers = [];
  for (const l of lignes) if (l.fichier) fichiers.push({ nom: l.fichier, octets: await lireAudio(l.enregistrement_id) });
  const texte = (s) => new TextEncoder().encode(s);
  const manifeste = {
    format: 'orqelya/1', exporte_le: maintenant,
    ...(lignes.some((l) => !l.fichier) && { note: 'Les voix sans fichier ont été effacées après la revue, selon le mode choisi.' }),
    campagne: { id: campagne.id, titre: campagne.titre, langue: campagne.langue, textes_relus: campagne.textesRelus },
    ...(versionsUtilisees.size > 0 && {
      regles_versions: (versions || []).filter((v) => versionsUtilisees.has(v.id)).map((v) => ({
        id: v.id, numero: v.numero, date_effet: v.dateEffet, prix: v.prix, devise: v.devise,
        langue: v.langue, textes_relus: v.textesRelus, phrases: v.taches, accord_texte: v.accordTexte,
        motif: v.motif,
      })),
    }),
    accords: accords.filter((a) => utiles.has(a.id))
      .map((a) => ({ id: a.id, contributeur_id: a.contributeurId, version: a.version, texte: a.texte, donne_le: a.donneLe })),
    enregistrements: lignes,
  };
  return [
    { nom: 'manifeste.json', octets: texte(JSON.stringify(manifeste, null, 2)) },
    { nom: 'metadonnees.csv', octets: texte(enCsv(lignes)) },
    ...fichiers,
  ];
}

const tableCrc = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(octets) {
  let c = 0xffffffff;
  for (const o of octets) c = tableCrc[(c ^ o) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Archive ZIP sans compression (l'audio est déjà compressé). */
export function creerZip(fichiers) {
  const morceaux = [];
  const index = [];
  let position = 0;
  const entete = (taille, champs) => {
    const vue = new DataView(new ArrayBuffer(taille));
    for (const [ou, bits, valeur] of champs) vue[`setUint${bits}`](ou, valeur, true);
    return new Uint8Array(vue.buffer);
  };
  const dateDos = (46 << 9) | (12 << 5) | 31; // date fixe : la vraie date est dans le manifeste
  for (const { nom, octets } of fichiers) {
    const n = new TextEncoder().encode(nom);
    const commun = (d) => [[d, 16, 20], [d + 2, 16, 0x0800], [d + 4, 16, 0], [d + 6, 16, 0], [d + 8, 16, dateDos],
      [d + 10, 32, crc32(octets)], [d + 14, 32, octets.length], [d + 18, 32, octets.length], [d + 22, 16, n.length]];
    morceaux.push(entete(30, [[0, 32, 0x04034b50], ...commun(4)]), n, octets);
    index.push(entete(46, [[0, 32, 0x02014b50], [4, 16, 20], ...commun(6), [42, 32, position]]), n);
    position += 30 + n.length + octets.length;
  }
  const tailleIndex = index.reduce((s, m) => s + m.length, 0);
  const fin = entete(22, [[0, 32, 0x06054b50], [8, 16, fichiers.length], [10, 16, fichiers.length], [12, 32, tailleIndex], [16, 32, position]]);
  const zip = new Uint8Array(position + tailleIndex + 22);
  let o = 0;
  for (const m of [...morceaux, ...index, fin]) { zip.set(m, o); o += m.length; }
  return zip;
}

// ---------- Historique des actions sensibles (#24) ----------

const LIBELLES_ROLES = { responsable: 'Responsable', reviewer: 'Reviewer', contributeur: 'Contributeur' };
export const libelleRole = (role) => LIBELLES_ROLES[role] || role || '';

export const LIBELLES_ACTIONS_AUDIT = {
  'invitation.creee': 'Invitation créée',
  'invitation.annulee': 'Invitation annulée',
  'invitation.utilisee': 'Invitation utilisée',
  'compte.inscription': 'Compte créé',
  'compte.modifie': 'Profil modifié',
  'compte.mot_de_passe': 'Mot de passe changé',
  'compte.mot_de_passe_retrouve': 'Mot de passe retrouvé par e-mail',
  'compte.courriel_verifie': 'Adresse e-mail vérifiée',
  'membre.mot_de_passe_reinitialise': 'Mot de passe réinitialisé',
  'membre.desactive': 'Compte désactivé',
  'membre.role_modifie': 'Rôle modifié',
  'accord.donne': 'Accord donné',
  'accord.retire': 'Accord retiré',
  'campagne.creee': 'Campagne créée',
  'campagne.modifiee': 'Campagne modifiée',
  'campagne.etat': 'État de campagne changé',
  'version.proposee': 'Version proposée',
  'version.approuvee': 'Version approuvée',
  'affectation.creee': 'Reviewer affecté',
  'affectation.recusee': 'Reviewer récusé',
  'decision.prise': 'Décision rendue',
  'decision.annulee': 'Décision annulée',
  'recours.depose': 'Recours déposé',
  'recours.affecte': 'Recours affecté',
  'recours.decide': 'Recours décidé',
  'export.effectue': 'Export effectué',
  'somme.creee': 'Somme due créée',
  'somme.annulee': 'Somme due annulée',
  'somme.suspendue': 'Somme due suspendue',
  'somme.reactivee': 'Somme due réactivée',
  'lot.cree': 'Lot de paiement créé',
  'lot.clos': 'Lot de paiement clôturé',
  'lot.annule': 'Lot de paiement annulé',
  'lot.item_annule': 'Élément de lot annulé',
  'tentative.enregistree': 'Tentative de paiement notée',
  'rapprochement.enregistre': 'Rapprochement noté',
  'reglement.enregistre': 'Règlement noté',
  'reglement.corrige': 'Règlement corrigé',
  'avis.envoye': 'Avis envoyé',
  'avis.traite': 'Avis traité',
};
export const libelleActionAudit = (action) => LIBELLES_ACTIONS_AUDIT[action] || action;

const LIBELLES_DECISIONS = { accepte: 'Acceptée', rejete: 'Rejetée', a_corriger: 'À corriger' };
const nombre = (n) => Number(n).toLocaleString('fr-FR');
const quantite = (n, mot) => {
  const accord = n > 1 && mot !== 'voix';
  if (accord && mot === 'somme due') return `${n} sommes dues`;
  return `${n} ${mot}${accord ? 's' : ''}`;
};

/** Résumé lisible d'un événement d'audit, à partir de ses seuls détails non sensibles. */
export function resumeAudit(evenement) {
  const d = evenement?.details || {};
  const campagne = d.campagne || '';
  const morceaux = (...parts) => parts.filter(Boolean).join(' · ');
  switch (evenement?.action) {
    case 'invitation.creee': return `${libelleRole(d.role)}, ${quantite(d.places, 'place')}${d.parCourriel ? ', par e-mail' : ''}`;
    case 'invitation.annulee':
    case 'invitation.utilisee': return libelleRole(d.role);
    case 'compte.inscription': return `${libelleRole(d.role)}${d.parInvitation ? ', par invitation' : ''}`;
    case 'compte.modifie': return d.courrielModifie ? 'Adresse e-mail changée' : '';
    case 'membre.desactive':
    case 'membre.mot_de_passe_reinitialise': return `${d.nom || ''} (${libelleRole(d.role)})`;
    case 'membre.role_modifie': return `${d.nom || ''} : ${libelleRole(d.de)} → ${libelleRole(d.vers)}`;
    case 'campagne.etat': return morceaux(campagne, `${libelleEtatCampagne(d.de)} → ${libelleEtatCampagne(d.vers)}`);
    case 'version.proposee':
    case 'version.approuvee': return morceaux(campagne, d.version ? `version ${d.version}` : '');
    case 'affectation.creee': return morceaux(campagne, d.reviewer, quantite(d.nombre, 'voix'));
    case 'decision.prise': return morceaux(campagne, LIBELLES_DECISIONS[d.resultat] || d.resultat);
    case 'recours.depose': return morceaux(campagne, libelleMotifRecours(d.motifType) || '');
    case 'recours.affecte': return morceaux(campagne, d.reviewer || '');
    case 'recours.decide': return morceaux(campagne, libelleResultatRecours(d.resultat));
    case 'export.effectue': return morceaux(campagne, quantite(d.enregistrements, 'enregistrement'));
    case 'accord.retire': return morceaux(campagne, d.voixRetirees ? quantite(d.voixRetirees, 'voix retirée') : '');
    case 'somme.creee':
    case 'somme.annulee':
    case 'somme.suspendue':
    case 'somme.reactivee': return morceaux(d.montant !== undefined ? `${nombre(d.montant)} ${d.devise || 'FCFA'}` : '', d.campagne || '');
    case 'lot.cree': return morceaux(d.moyen, d.devise, quantite(d.elements || 0, 'somme due'));
    case 'lot.clos':
    case 'lot.annule': return morceaux(d.moyen, d.devise, d.statut ? libelleStatutLot(d.statut) : '');
    case 'lot.item_annule': return morceaux(d.montant !== undefined ? `${nombre(d.montant)} ${d.devise || 'FCFA'}` : '', d.beneficiaire || '');
    case 'tentative.enregistree': return morceaux(d.montant !== undefined ? `${nombre(d.montant)} ${d.devise || 'FCFA'}` : '', LIBELLES_STATUTS_TENTATIVE[d.resultat] || d.resultat || '');
    case 'rapprochement.enregistre': return LIBELLES_STATUTS_TENTATIVE[d.resultat] || d.resultat || '';
    case 'reglement.enregistre': return morceaux(d.montant !== undefined ? `${nombre(d.montant)} ${d.devise || 'FCFA'}` : '', d.moyen || '');
    case 'reglement.corrige': return morceaux(d.montant !== undefined ? `${nombre(d.montant)} ${d.devise || 'FCFA'}` : '', 'correction');
    case 'avis.envoye': return morceaux(libellePageAvis(d.page), libelleRole(d.role));
    case 'accord.donne':
    case 'campagne.creee':
    case 'campagne.modifiee':
    case 'affectation.recusee':
    case 'decision.annulee': return campagne;
    default: return '';
  }
}

// ---------- Avis des testeurs (#17) ----------

export const AVIS_TEXTE_MAX = 2000;
export const PAGES_AVIS = ['compte', 'studio', 'avis'];
const LIBELLES_PAGES_AVIS = { compte: 'Compte', studio: 'Studio', avis: 'Avis' };
export const libellePageAvis = (page) => LIBELLES_PAGES_AVIS[page] || page || '';

/** Vérifie le texte et la page d'un avis, comme le serveur. */
export function verifierAvis({ texte = '', page = '' } = {}) {
  const t = String(texte).trim();
  const p = String(page).trim().toLowerCase();
  if (!t) throw new ErreurMetier('Écrivez votre avis avant de l\'envoyer.');
  if (t.length > AVIS_TEXTE_MAX) throw new ErreurMetier(`Un avis ne dépasse pas ${AVIS_TEXTE_MAX} caractères.`);
  if (!PAGES_AVIS.includes(p)) throw new ErreurMetier('Cette page ne peut pas envoyer d\'avis.');
  return { texte: t, page: p };
}

/** Ce que la personne voit avant d'envoyer : tout ce qui part avec son texte, sans capture ni voix. */
export function infosAvis({ page, role, navigateur = '' }) {
  return [
    { libelle: 'Votre texte', valeur: 'Le message écrit ci-dessus' },
    { libelle: 'La page', valeur: libellePageAvis(page) || 'Inconnue' },
    { libelle: 'Votre rôle', valeur: libelleRole(role) || 'Inconnu' },
    { libelle: 'Votre navigateur', valeur: String(navigateur).trim() || 'Inconnu' },
  ];
}
