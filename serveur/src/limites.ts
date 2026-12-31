// Limites d'usage : pour chaque type d'action, une limite par compte (ou par adresse IP pour
// les actions publiques) et une limite globale. Les compteurs vivent en mémoire : ils suffisent
// pour l'instance unique d'aujourd'hui et se remettent à zéro au redémarrage.
export type Action =
  | 'inscription' | 'session' | 'invitation' | 'compte' | 'equipe' | 'campagne'
  | 'affectation' | 'accord' | 'envoi' | 'decision' | 'recours' | 'lecture' | 'audio' | 'controle' | 'paiement' | 'avis' | 'identite';

export type Limite = { compte: number; global: number; fenetreMs: number };
export type Surcharges = Partial<Record<Action, Partial<Limite>>>;

const MINUTE = 60_000;

/** Valeurs par défaut, pensées pour un téléphone qui envoie quelques phrases et relit ses données. */
export const LIMITES: Record<Action, Limite> = {
  inscription: { compte: 5, global: 50, fenetreMs: 10 * MINUTE },
  session: { compte: 10, global: 100, fenetreMs: 5 * MINUTE },
  invitation: { compte: 20, global: 200, fenetreMs: 5 * MINUTE },
  compte: { compte: 10, global: 100, fenetreMs: 5 * MINUTE },
  equipe: { compte: 30, global: 300, fenetreMs: 5 * MINUTE },
  campagne: { compte: 60, global: 500, fenetreMs: 5 * MINUTE },
  affectation: { compte: 60, global: 500, fenetreMs: 5 * MINUTE },
  accord: { compte: 20, global: 200, fenetreMs: 5 * MINUTE },
  envoi: { compte: 60, global: 600, fenetreMs: 5 * MINUTE },
  decision: { compte: 120, global: 1000, fenetreMs: 5 * MINUTE },
  recours: { compte: 60, global: 500, fenetreMs: 5 * MINUTE },
  lecture: { compte: 120, global: 2000, fenetreMs: 5 * MINUTE },
  audio: { compte: 300, global: 3000, fenetreMs: 5 * MINUTE },
  controle: { compte: 120, global: 1000, fenetreMs: 5 * MINUTE },
  paiement: { compte: 600, global: 5000, fenetreMs: 5 * MINUTE },
  avis: { compte: 10, global: 100, fenetreMs: 5 * MINUTE },
  identite: { compte: 5, global: 50, fenetreMs: 10 * MINUTE },
};

/** Le début du message est propre à l'action ; le délai restant est ajouté par le limiteur. */
const MESSAGES: Record<Action, string> = {
  inscription: 'Trop de créations de compte en peu de temps.',
  session: 'Trop d\'essais de connexion.',
  invitation: 'Trop de demandes d\'invitation.',
  compte: 'Trop de modifications de votre compte.',
  equipe: 'Trop de modifications de l\'équipe.',
  campagne: 'Trop de modifications de campagne.',
  affectation: 'Trop d\'affectations ou de récusations en peu de temps.',
  accord: 'Trop de demandes d\'accord en peu de temps.',
  envoi: 'Trop d\'envois en peu de temps. Votre enregistrement reste gardé sur ce téléphone.',
  decision: 'Trop de décisions en peu de temps. La voix reste dans la file.',
  recours: 'Trop d\'opérations de recours en peu de temps.',
  lecture: 'Trop de consultations des données en peu de temps.',
  audio: 'Trop d\'écoutes ou de téléchargements en peu de temps.',
  controle: 'Trop de demandes de contrôle du son en peu de temps.',
  paiement: 'Trop d\'opérations de paiement en peu de temps.',
  avis: 'Trop d\'avis envoyés en peu de temps.',
  identite: 'Trop de demandes de lien par e-mail en peu de temps.',
};

export type RefusLimite = { message: string; attenteSecondes: number };

export function creerLimiteur(surcharges: Surcharges = {}) {
  const regles = Object.fromEntries(
    (Object.keys(LIMITES) as Action[]).map((action) => [action, { ...LIMITES[action], ...(surcharges[action] ?? {}) }]),
  ) as Record<Action, Limite>;
  const compteurs = new Map<string, { debut: number; n: number }>();

  /** Vérifie les deux limites de l'action, puis compte la demande. Renvoie un refus, ou null si elle passe. */
  function verifier(action: Action, cleCompte: string, maintenant = Date.now()): RefusLimite | null {
    const regle = regles[action];
    const cleParCompte = `${action}:compte:${cleCompte}`;
    const cleGlobale = `${action}:global`;
    const lire = (cle: string) => {
      const c = compteurs.get(cle);
      return c && maintenant - c.debut < regle.fenetreMs ? c : null;
    };
    const compte = lire(cleParCompte);
    const global = lire(cleGlobale);
    const attente = Math.max(
      compte && compte.n >= regle.compte ? compte.debut + regle.fenetreMs - maintenant : 0,
      global && global.n >= regle.global ? global.debut + regle.fenetreMs - maintenant : 0,
    );
    if (attente > 0) {
      const secondes = Math.max(1, Math.ceil(attente / 1000));
      const delai = attente >= MINUTE
        ? `${Math.ceil(attente / MINUTE)} minute${Math.ceil(attente / MINUTE) > 1 ? 's' : ''}`
        : `${secondes} seconde${secondes > 1 ? 's' : ''}`;
      return { message: `${MESSAGES[action]} Réessayez dans ${delai}.`, attenteSecondes: secondes };
    }
    const ajouter = (cle: string, c: { debut: number; n: number } | null) => {
      if (c) c.n += 1;
      else compteurs.set(cle, { debut: maintenant, n: 1 });
    };
    ajouter(cleParCompte, compte);
    ajouter(cleGlobale, global);
    if (compteurs.size > 5000) { // évite de garder indéfiniment des fenêtres expirées
      for (const [cle, c] of compteurs) {
        if (maintenant - c.debut >= regles[cle.split(':')[0] as Action].fenetreMs) compteurs.delete(cle);
      }
    }
    return null;
  }

  return { verifier, regles };
}
