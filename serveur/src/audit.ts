// Trace des actions sensibles (#24). En ajout seul : la base refuse de la modifier ou de l'effacer.
import type { Client } from './base.ts';

export type ResultatAudit = 'succes' | 'refus';
export type DetailAudit = string | number | boolean | null;

/**
 * Événement d'audit. Les détails restent non sensibles : jamais de mot de passe,
 * de code d'invitation ni de contenu de voix.
 */
export type EvenementAudit = {
  espaceId: string;
  acteurId: string;
  action: string;
  ressource: string;
  resultat?: ResultatAudit;
  details?: Record<string, DetailAudit>;
};

/** Écrit la trace dans la transaction de l'action : pas d'action sans trace. */
export async function tracer(c: Client, e: EvenementAudit) {
  await c.query(
    `insert into audit (espace_id, acteur_id, action, ressource, resultat, details)
      values ($1, $2, $3, $4, $5, $6)`,
    [e.espaceId, e.acteurId, e.action, e.ressource, e.resultat ?? 'succes', e.details ? JSON.stringify(e.details) : null],
  );
}
