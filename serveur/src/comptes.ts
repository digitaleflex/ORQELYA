// Comptes et sessions, confiés à Better Auth. L'inscription publique n'existe pas : il faut une invitation.
import { randomBytes } from 'node:crypto';
import { betterAuth } from 'better-auth';
import type { Base, Client } from './base.ts';
import type { Config } from './config.ts';
import { creerEnvoyeur, type Envoyeur } from './courriel.ts';

export type Role = 'responsable' | 'reviewer' | 'contributeur';
export type EspaceMembre = { id: string; nom: string; role: Role };
export type Membre = { id: string; nom: string; role: Role; espaceId: string; espaces: EspaceMembre[] };
export const MOT_DE_PASSE_MIN = 12;
/** Durée de vie des liens de vérification et de nouveau mot de passe : 30 minutes (#25). */
export const DUREE_JETON_SECONDES = 30 * 60;

const texteVerification = (nom: string, lien: string) => `Bonjour ${nom},

Pour vérifier l'adresse e-mail de votre compte ORQELYA, ouvrez ce lien dans les 30 minutes :
${lien}

Si vous n'avez pas demandé ce message, ignorez-le : votre adresse reste inchangée.`;

const texteNouveauMotDePasse = (nom: string, lien: string) => `Bonjour ${nom},

Quelqu'un a demandé un nouveau mot de passe pour votre compte ORQELYA. Ouvrez ce lien dans les 30 minutes :
${lien}

Ce lien ne sert qu'une fois. En choisissant un nouveau mot de passe, vos autres sessions sont fermées.
Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.`;

export const creerComptes = (base: Base, config: Config, courriel: Envoyeur | null = creerEnvoyeur(config.smtp)) => betterAuth({
  baseURL: config.urlPublique,
  secret: config.secretSession,
  database: base,
  emailAndPassword: {
    enabled: true, minPasswordLength: MOT_DE_PASSE_MIN, maxPasswordLength: 128,
    ...(courriel && {
      requireEmailVerification: true,
      resetPasswordTokenExpiresIn: DUREE_JETON_SECONDES,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const lien = `${config.urlPublique}/#mot-de-passe/${encodeURIComponent(token)}`;
        await courriel.envoyer({ a: user.email, sujet: 'ORQELYA — Nouveau mot de passe', texte: texteNouveauMotDePasse(user.name || '', lien) });
      },
    }),
  },
  ...(courriel && {
    emailVerification: {
      expiresIn: DUREE_JETON_SECONDES,
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, token }) => {
        const lien = `${config.urlPublique}/#verifier-courriel/${encodeURIComponent(token)}`;
        await courriel.envoyer({ a: user.email, sujet: 'ORQELYA — Vérifiez votre adresse e-mail', texte: texteVerification(user.name || '', lien) });
      },
    },
  }),
  session: { modelName: 'auth_session', expiresIn: 30 * 24 * 3600, updateAge: 24 * 3600 },
  user: { modelName: 'auth_user' },
  account: { modelName: 'auth_account' },
  verification: { modelName: 'auth_verification' },
  telemetry: { enabled: false },
  logger: { level: 'error' },
});
export type Comptes = ReturnType<typeof creerComptes>;

/**
 * Membre actif et son rôle dans l'espace choisi. Sans espace demandé, le premier espace rejoint
 * sert de choix par défaut ; un même compte peut avoir des rôles différents selon l'espace.
 */
export async function trouverMembre(base: Base, id: string, espaceId: string | null = null): Promise<Membre | null> {
  const { rows } = await base.query(
    `select m.id, m.nom, a.role, a.espace_id as "espaceId",
        (select json_agg(json_build_object('id', e2.id, 'nom', e2.nom, 'role', a2.role) order by e2.cree_le, e2.id)
         from appartenances a2 join espaces e2 on e2.id = a2.espace_id where a2.membre_id = m.id) as espaces
      from membres m join appartenances a on a.membre_id = m.id join espaces e on e.id = a.espace_id
      where m.id = $1 and m.desactive_le is null and ($2::uuid is null or a.espace_id = $2::uuid)
      order by e.cree_le, a.espace_id limit 1`, [id, espaceId]);
  const membre = rows[0];
  return membre ? { ...membre, espaces: membre.espaces ?? [] } : null;
}

export async function creerInvitation(base: Base | Client, i: { espaceId: string; role: Role; places: number; auteur: string | null }) {
  const code = randomBytes(18).toString('base64url');
  await base.query(
    `insert into invitations (code, espace_id, role, places, expire_le, cree_par) values ($1, $2, $3, $4, now() + interval '14 days', $5)`,
    [code, i.espaceId, i.role, i.places, i.auteur]);
  return code;
}

/** Le lien du premier responsable vient de la configuration : l'hébergeur ne donne pas toujours de terminal. */
export async function preparerPremierResponsable(base: Base, code: string | null) {
  const { rowCount } = await base.query("select 1 from membres m join appartenances a on a.membre_id = m.id where a.role = 'responsable' and m.desactive_le is null");
  if (rowCount || !code) return Boolean(rowCount);
  await base.query(`insert into invitations (code, espace_id, role, places, expire_le)
    select $1, id, 'responsable', 1, now() + interval '14 days' from espaces order by cree_le limit 1
    on conflict (code) do update set expire_le = excluded.expire_le`, [code]);
  return false;
}

/** Change le mot de passe dans la transaction reçue, pour que la trace et l'action soient liées. */
export async function changerMotDePasse(c: Client, comptes: Comptes, id: string) {
  const motDePasse = randomBytes(12).toString('base64url');
  const contexte = await comptes.$context;
  await c.query(`update auth_account set password = $2, "updatedAt" = now()
    where "userId" = $1 and "providerId" = 'credential'`, [id, await contexte.password.hash(motDePasse)]);
  await c.query('delete from auth_session where "userId" = $1', [id]);
  return motDePasse;
}
