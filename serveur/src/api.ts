// Crée l'application : protections, erreurs, interface et santé, puis branche les routes de chaque métier.
// Chaque route vérifie le rôle, puis la règle métier, dans une transaction quand elle écrit.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import Fastify, { type FastifyRequest } from 'fastify';
import { creerExiger } from './acces.ts';
import { affecterAutomatiquement } from './affectation.ts';
import { transaction, type Client } from './base.ts';
import type { Membre } from './comptes.ts';
import { creerEnvoyeur, type Envoyeur } from './courriel.ts';
import { creerLimiteur, LIMITES, type Action, type Surcharges } from './limites.ts';
import { Refus, type Outils, type Services } from './outils.ts';
import { routesCampagnes } from './routes/campagnes.ts';
import { routesComptes } from './routes/comptes.ts';
import { routesDonnees } from './routes/donnees.ts';
import { routesEquipe } from './routes/equipe.ts';
import { routesPaiements } from './routes/paiements.ts';
import { routesRecours } from './routes/recours.ts';
import { routesRevue } from './routes/revue.ts';
import { routesVoix } from './routes/voix.ts';
import * as M from '../../interface/js/domaine.js';

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
  + "media-src 'self' blob:; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

type Fichier = { contenu: Buffer; type: string; etag: string; cache: string };

/** Seuls ces fichiers sont servis : ni les tests, ni le reste du dépôt. */
async function chargerInterface() {
  const racine = new URL('../../interface/', import.meta.url);
  const noms = [
    'index.html', 'style.css',
    ...(await readdir(new URL('js/', racine))).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...(await readdir(new URL('police/', racine))).filter((f) => f.endsWith('.woff2') || f === 'OFL.txt').map((f) => `police/${f}`),
  ];
  const fichiers = new Map<string, Fichier>();
  for (const nom of noms) {
    const contenu = await readFile(new URL(nom, racine));
    const type = nom.endsWith('.html') ? 'text/html' : nom.endsWith('.css') ? 'text/css'
      : nom.endsWith('.woff2') ? 'font/woff2' : nom.endsWith('.txt') ? 'text/plain' : 'text/javascript';
    const police = nom.startsWith('police/');
    fichiers.set(nom === 'index.html' ? '/' : `/${nom}`, {
      contenu, type: type.startsWith('text/') ? `${type}; charset=utf-8` : type,
      etag: `"${createHash('sha256').update(contenu).digest('hex').slice(0, 20)}"`,
      cache: police ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
  }
  return fichiers;
}

export async function creerApi({ config, base, comptes, voix, copies, controles, courriel }: Services & { courriel?: Envoyeur | null }, options: { journal?: boolean; limite?: number; limites?: Surcharges } = {}) {
  const envoyeur = courriel === undefined ? creerEnvoyeur(config.smtp) : courriel;
  const app = Fastify({
    logger: options.journal ? { redact: ['req.headers.cookie', 'req.headers.authorization'] } : false,
    trustProxy: (_adresse, saut) => saut < config.relais, // l'adresse du visiteur vient du relais HTTPS placé devant
    bodyLimit: 300_000,
    disableRequestLogging: true,
  });
  // Les tests qui passent `limite` relèvent toutes les limites ; `limites` affine ensuite par action.
  const surcharges: Surcharges = {};
  if (options.limite !== undefined) {
    for (const action of Object.keys(LIMITES) as Action[]) {
      surcharges[action] = { compte: options.limite, global: Math.max(LIMITES[action].global, options.limite * 10) };
    }
  }
  for (const [action, valeurs] of Object.entries(options.limites ?? {})) {
    surcharges[action as Action] = { ...surcharges[action as Action], ...valeurs };
  }
  const limiteur = creerLimiteur(surcharges);
  const verifierLimite = (action: Action, req: FastifyRequest, membre?: Membre) => {
    const refus = limiteur.verifier(action, membre ? membre.id : req.ip);
    if (refus) throw new Refus(429, refus.message, refus.attenteSecondes);
  };

  app.addHook('onRequest', async (req) => {
    // Une page d'un autre site ne peut pas agir avec la session de la personne.
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== config.urlPublique) throw new Refus(403, 'Origine de la demande refusée.');
  });
  app.addHook('onSend', async (_req, rep) => {
    rep.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'no-referrer').header('Content-Security-Policy', CSP)
      .header('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()')
      .header('X-Frame-Options', 'DENY').header('Cross-Origin-Resource-Policy', 'same-origin');
    if (config.urlPublique.startsWith('https://')) rep.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    if (!rep.hasHeader('Cache-Control')) rep.header('Cache-Control', 'no-store');
  });
  app.setErrorHandler((e: any, req, rep) => {
    if (e instanceof Refus) {
      if (e.delai) rep.header('Retry-After', String(e.delai));
      return rep.code(e.code).send({ message: e.message });
    }
    if (e instanceof M.ErreurMetier) return rep.code(400).send({ message: e.message });
    if (e.validation) return rep.code(400).send({ message: 'Des informations manquent ou sont invalides.' });
    if (e.statusCode === 413) return rep.code(413).send({ message: 'Le fichier est trop lourd.' });
    if (e.statusCode === 429) return rep.code(429).send({ message: 'Trop d\'essais. Attendez quelques minutes.' });
    if (e.statusCode >= 400 && e.statusCode < 500) return rep.code(e.statusCode).send({ message: 'Demande refusée.' });
    req.log.error(e);
    return rep.code(500).send({ message: 'Le serveur a rencontré un problème. Réessayez.' });
  });
  app.setNotFoundHandler((_req, rep) => rep.code(404).send({ message: 'Introuvable.' }));

  const exiger = creerExiger({ base, comptes, verifierLimite });

  /** Donne un reviewer aux voix en attente. Un échec ne fait jamais échouer l'action : l'entretien régulier le rattrape. */
  async function affecterNouvelles(espaceId: string) {
    if (!config.affectationAuto) return;
    try { await affecterAutomatiquement(base, espaceId); }
    catch (e: any) { app.log.error(`Affectation automatique reportée : ${e?.message ?? e}`); }
  }
  /** Écrit dans une transaction, puis signale aux pages ouvertes que les données ont changé. */
  async function ecrire<T>(action: (c: Client) => Promise<T>): Promise<T> {
    try {
      const resultat = await transaction(base, action);
      await base.query("select nextval('revision')");
      return resultat;
    } catch (e: any) {
      if (e.code === '23505') {
        if (e.constraint === 'elements_un_par_phrase') throw new Refus(409, 'Cette phrase a déjà un enregistrement en cours.');
        if (e.constraint === 'lots_paiement_items_un_actif') throw new Refus(409, 'Cette somme due est déjà engagée dans un lot actif.');
        if (['reglements_un_item', 'reglements_une_somme'].includes(e.constraint)) throw new Refus(409, 'Cette somme due est déjà réglée.');
        if (['tentatives_paiement_numero', 'tentatives_paiement_cle_idempotence_key', 'rapprochements_paiement_tentative_id_key'].includes(e.constraint)) throw new Refus(409, 'Cette tentative existe déjà. Rechargez la page.');
      }
      if (e.code === '23514') throw new Refus(400, 'Une valeur est hors des limites autorisées.');
      throw e;
    }
  }
  const outils: Outils = { config, base, comptes, voix, copies, controles, envoyeur, verifierLimite, exiger, ecrire, affecterNouvelles };

  // ---------- Interface et santé ----------
  for (const [url, f] of await chargerInterface()) {
    app.get(url, async (req, rep) => {
      rep.header('Cache-Control', f.cache).header('ETag', f.etag); // la page et les scripts suivent les mises à jour ; la police reste en cache long
      if (req.headers['if-none-match'] === f.etag) return rep.code(304).send();
      return rep.type(f.type).send(f.contenu);
    });
  }
  app.get('/api/sante', async () => { await base.query('select 1'); return { etat: 'ok' }; });

  // ---------- Routes par métier ----------
  routesComptes(app, outils);
  routesEquipe(app, outils);
  routesDonnees(app, outils);
  routesCampagnes(app, outils);
  routesRevue(app, outils);
  routesVoix(app, outils);
  routesRecours(app, outils);
  routesPaiements(app, outils);

  return app;
}
