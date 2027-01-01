// Toute la configuration vient de variables d'environnement. Le démarrage échoue si une valeur manque.
export type Smtp = { url: string; expediteur: string };
export type Config = {
  urlPublique: string;
  baseDeDonnees: string;
  secretSession: string;
  dossierVoix: string;
  port: number;
  /** Nombre de relais HTTPS devant l'application (Caddy, ou celui de l'hébergeur). */
  relais: number;
  /** Code à usage unique du premier responsable. Ignoré dès qu'un responsable existe. */
  codeInstallation: string | null;
  /** Faux : une voix est effacée après la revue. Rien n'est conservé durablement. */
  conserverVoix: boolean;
  /** Vrai : chacun peut créer un compte contributeur, sans invitation. */
  inscriptionOuverte: boolean;
  /** Vrai : chaque nouvelle voix reçoit un reviewer. Faux : un responsable les affecte à la main. */
  affectationAuto: boolean;
  /** Adresse ou numéro montré sur la page « Mot de passe oublié ». */
  contact: string | null;
  /** Refuse de démarrer si les voix seraient perdues à la prochaine mise à jour. */
  volumeObligatoire: boolean;
  /** En dessous de cet espace libre sur le volume des voix, les envois sont refusés proprement. */
  espaceDisqueMinOctets: number;
  /** Copie chiffrée des voix hors du serveur. Facultative. */
  copie: { url: string; region: string; cleId: string; cleSecrete: string; motDeChiffrement: string } | null;
  /** Envoi de courriels par SMTP. Absent : aucune fonctionnalité d'e-mail n'est proposée. */
  smtp: Smtp | null;
};

export function lireConfig(env = process.env): Config {
  const lire = (nom: string) => {
    const valeur = env[nom];
    if (!valeur) throw new Error(`Variable d'environnement manquante : ${nom}`);
    return valeur;
  };
  const longue = (nom: string, minimum: number) => {
    const valeur = lire(nom);
    if (valeur.length < minimum) throw new Error(`${nom} doit contenir au moins ${minimum} caractères.`);
    return valeur;
  };
  const ouiNon = (nom: string, defaut: boolean) => {
    const valeur = env[nom];
    if (!valeur) return defaut;
    if (valeur !== 'oui' && valeur !== 'non') throw new Error(`${nom} doit valoir oui ou non.`);
    return valeur === 'oui';
  };
  const conserverVoix = ouiNon('CONSERVER_VOIX', true);
  const espaceDisqueMinMo = env.ESPACE_DISQUE_MIN_MO ? Number(env.ESPACE_DISQUE_MIN_MO) : 200;
  if (!Number.isFinite(espaceDisqueMinMo) || espaceDisqueMinMo < 0) {
    throw new Error('ESPACE_DISQUE_MIN_MO doit être un nombre positif ou nul de mégaoctets.');
  }
  const secretSession = longue('SECRET_SESSION', 32);
  const codeInstallation = env.CODE_INSTALLATION ? longue('CODE_INSTALLATION', 24) : null;
  if (codeInstallation && !/^[\w-]{24,64}$/.test(codeInstallation)) throw new Error('CODE_INSTALLATION accepte de 24 à 64 lettres, chiffres, tirets.');
  let smtp: Smtp | null = null;
  const smtpUrl = env.SMTP_URL?.trim();
  const smtpExpediteur = env.SMTP_EXPEDITEUR?.trim();
  if (smtpUrl || smtpExpediteur) {
    if (!smtpUrl || !smtpExpediteur) throw new Error('SMTP_URL et SMTP_EXPEDITEUR doivent être réglés ensemble.');
    let smtpAdresse: URL;
    try { smtpAdresse = new URL(smtpUrl); } catch { throw new Error('SMTP_URL doit être une adresse smtp:// ou smtps:// valide.'); }
    if (!['smtp:', 'smtps:'].includes(smtpAdresse.protocol)) throw new Error('SMTP_URL doit commencer par smtp:// ou smtps://.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtpExpediteur)) throw new Error('SMTP_EXPEDITEUR doit être une adresse e-mail valide.');
    smtp = { url: smtpUrl, expediteur: smtpExpediteur };
  }
  return {
    urlPublique: new URL(lire('URL_PUBLIQUE')).origin,
    baseDeDonnees: lire('DATABASE_URL'),
    secretSession,
    dossierVoix: lire('DOSSIER_VOIX'),
    port: Number(env.PORT || 3000),
    relais: Number(env.RELAIS || 1),
    codeInstallation,
    conserverVoix,
    contact: env.CONTACT_RESPONSABLE || null,
    inscriptionOuverte: ouiNon('INSCRIPTION_OUVERTE', false),
    affectationAuto: ouiNon('AFFECTATION_AUTOMATIQUE', true),
    volumeObligatoire: conserverVoix && env.VOLUME_OBLIGATOIRE === '1',
    espaceDisqueMinOctets: Math.round(espaceDisqueMinMo * 1024 * 1024),
    copie: env.COPIE_S3_URL ? {
      url: lire('COPIE_S3_URL').replace(/\/+$/, ''),
      region: env.COPIE_S3_REGION || 'auto',
      cleId: lire('COPIE_S3_CLE_ID'),
      cleSecrete: lire('COPIE_S3_CLE_SECRETE'),
      motDeChiffrement: longue('COPIE_MOT_DE_CHIFFREMENT', 32),
    } : null,
    smtp,
  };
}
