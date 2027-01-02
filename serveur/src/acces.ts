// Qui a le droit de faire quoi : session, rôle dans l'espace actif, mandats et autorisations d'accès.
import type { FastifyRequest } from 'fastify';
import type { Base, Client } from './base.ts';
import { trouverMembre, type Membre, type Role } from './comptes.ts';
import type { Action } from './limites.ts';
import { Refus, UUID_RE, type Outils } from './outils.ts';

export const EQUIPE: Role[] = ['reviewer', 'responsable'];

export const entetes = (req: FastifyRequest) => {
  const h = new Headers();
  if (req.headers.cookie) h.set('cookie', req.headers.cookie);
  if (req.headers['user-agent']) h.set('user-agent', req.headers['user-agent']);
  return h;
};

export function creerExiger({ base, comptes, verifierLimite }: Pick<Outils, 'base' | 'comptes' | 'verifierLimite'>) {
  return async function exiger(req: FastifyRequest, roles: Role | Role[] | undefined, action: Action): Promise<Membre> {
    const session = await comptes.api.getSession({ headers: entetes(req), query: { disableRefresh: true } });
    if (!session) throw new Refus(401, 'Connectez-vous pour continuer.');
    // L'espace actif se choisit par l'en-tête X-Espace (ou ?espace=) ; sinon le premier espace rejoint.
    const brut: unknown = req.headers['x-espace'] ?? (req.query as { espace?: unknown } | undefined)?.espace;
    const demande = Array.isArray(brut) ? brut[0] : brut;
    if (demande !== undefined && demande !== '' && (typeof demande !== 'string' || !UUID_RE.test(demande))) {
      throw new Refus(400, 'Cet espace est invalide.');
    }
    const espaceId = typeof demande === 'string' && demande ? demande : null;
    const membre = await trouverMembre(base, session.user.id, espaceId);
    if (!membre) {
      if (espaceId) throw new Refus(403, 'Cet espace ne vous appartient pas.');
      throw new Refus(401, 'Connectez-vous pour continuer.');
    }
    const permises = roles === undefined ? null : Array.isArray(roles) ? roles : [roles];
    if (permises && !permises.includes(membre.role)) throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    verifierLimite(action, req, membre);
    return membre;
  };
}

/** Un gestionnaire de campagne est mandaté explicitement, pour une durée éventuellement limitée. */
export async function estGestionnaireCampagne(c: Base | Client, campagneId: string, membreId: string, espaceId: string) {
  const { rowCount } = await c.query(`select 1 from gestionnaires_campagne g join campagnes c on c.id = g.campagne_id
    where g.campagne_id = $1 and g.membre_id = $2 and c.espace_id = $3
      and g.revoque_le is null and (g.expire_le is null or g.expire_le > now()) limit 1`, [campagneId, membreId, espaceId]);
  return Boolean(rowCount);
}

/** Le rôle de responsable de l'espace, ou un mandat actif, autorise la gestion d'une campagne. */
export async function autoriserGestionCampagne(c: Base | Client, moi: Membre, campagneId: string) {
  if (moi.role !== 'responsable' && !await estGestionnaireCampagne(c, campagneId, moi.id, moi.espaceId)) {
    throw new Refus(403, 'Votre rôle ne permet pas cette action.');
  }
  const { rows: [camp] } = await c.query('select id, espace_id, cree_par, titre, etat, initiateur_type from campagnes where id = $1 and espace_id = $2', [campagneId, moi.espaceId]);
  if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
  return camp;
}

/** Un commanditaire lié à un compte n'obtient aucun droit de revue ni d'accès aux résultats. */
export async function estCommanditaireMembre(c: Base | Client, campagneId: string, membreId: string) {
  const { rowCount } = await c.query(`select 1 from campagne_commanditaires cc join commanditaires co on co.id = cc.commanditaire_id
    where cc.campagne_id = $1 and co.membre_id = $2 limit 1`, [campagneId, membreId]);
  return Boolean(rowCount);
}

/** Autorisation explicite, non révoquée et non expirée, vérifiée à chaque demande. */
async function accesAccorde(c: Base | Client, campagneId: string, moi: Membre, permission: string) {
  const { rowCount } = await c.query(`select 1 from autorisations_acces a
    where a.campagne_id = $1 and a.revoque_le is null and a.expire_le > now() and $3 = any(a.permissions)
      and ((a.beneficiaire_type = 'membre' and a.beneficiaire_membre_id = $2)
        or (a.beneficiaire_type = 'espace' and exists (
          select 1 from appartenances ap where ap.membre_id = $2 and ap.espace_id = a.beneficiaire_espace_id)))
    limit 1`, [campagneId, moi.id, permission]);
  return Boolean(rowCount);
}

/** L'espace responsable de la campagne, ou une autorisation explicite, ouvre les résultats. */
export async function autoriserResultats(c: Base | Client, moi: Membre, campagneId: string, permission: string) {
  const { rows: [camp] } = await c.query('select id, espace_id, titre, etat, cree_par from campagnes where id = $1', [campagneId]);
  if (!camp) {
    if (moi.role !== 'responsable') throw new Refus(403, 'Votre rôle ne permet pas cette action.');
    throw new Refus(404, 'Cette campagne n\'existe pas.');
  }
  const parEspace = camp.espace_id === moi.espaceId && moi.role === 'responsable';
  if (parEspace || await accesAccorde(c, campagneId, moi, permission)) return camp;
  if (moi.role === 'responsable') throw new Refus(404, 'Cette campagne n\'existe pas.');
  throw new Refus(403, 'Votre rôle ne permet pas cette action.');
}
