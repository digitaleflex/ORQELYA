// Ce que les fichiers de routes partagent : le refus métier, les schémas des demandes et les outils préparés par api.ts.
import type { FastifyRequest } from 'fastify';
import type { Base, Client } from './base.ts';
import type { Comptes, Membre, Role } from './comptes.ts';
import type { Config } from './config.ts';
import type { Controles } from './controles.ts';
import type { Copies } from './copies.ts';
import type { Envoyeur } from './courriel.ts';
import type { Action } from './limites.ts';
import type { StockageVoix } from './voix.ts';

export type Services = { config: Config; base: Base; comptes: Comptes; voix: StockageVoix; copies: Copies | null; controles?: Controles | null };
export type Outils = Services & {
  envoyeur: Envoyeur | null;
  verifierLimite: (action: Action, req: FastifyRequest, membre?: Membre) => void;
  exiger: (req: FastifyRequest, roles: Role | Role[] | undefined, action: Action) => Promise<Membre>;
  ecrire: <T>(action: (c: Client) => Promise<T>) => Promise<T>;
  affecterNouvelles: (espaceId: string) => Promise<void>;
};

export class Refus extends Error {
  code: number;
  delai: number | undefined;
  constructor(code: number, message: string, delai?: number) { super(message); this.code = code; this.delai = delai; }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const UUID = { type: 'string', format: 'uuid' } as const;
export const avecId = { type: 'object', required: ['id'], properties: { id: UUID } } as const;
export const corps = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({ type: 'object', additionalProperties: false, required, properties });
export const texte = (maxLength: number, minLength = 1) => ({ type: 'string', minLength, maxLength });
