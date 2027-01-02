// Campagnes : états, versions des règles, gestionnaires, commanditaires, accès, accords, résultats et export.
import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { libererAffectations } from '../affectation.ts';
import { autoriserGestionCampagne, autoriserResultats } from '../acces.ts';
import { tracer } from '../audit.ts';
import type { Base, Client } from '../base.ts';
import type { Membre } from '../comptes.ts';
import { effacerVoixRetirees } from '../copies.ts';
import { avecId, corps, Refus, texte, UUID, UUID_RE, type Outils } from '../outils.ts';
import { fermerRecours, MOTIF_RETRAIT } from '../recours.ts';
import * as M from '../../../interface/js/domaine.js';

type Initiateur = { type: 'plateforme' | 'membre' | 'espace'; membreId: string | null; espaceId: string | null };
async function verifierInitiateur(c: Base | Client, moi: Membre, type?: string, id?: string): Promise<Initiateur> {
  const genre = type ?? 'plateforme';
  if (!['plateforme', 'membre', 'espace'].includes(genre)) throw new Refus(400, 'Cet initiateur est invalide.');
  if (genre === 'plateforme') {
    if (id) throw new Refus(400, 'Un initiateur plateforme ne désigne ni membre ni espace.');
    return { type: 'plateforme', membreId: null, espaceId: null };
  }
  if (!id) throw new Refus(400, 'Indiquez qui est à l\'origine de la campagne.');
  if (genre === 'membre') {
    const { rowCount } = await c.query(`select 1 from membres m join appartenances a on a.membre_id = m.id
      where m.id = $1 and a.espace_id = $2 and m.desactive_le is null`, [id, moi.espaceId]);
    if (!rowCount) throw new Refus(400, 'Cet initiateur n\'est pas membre de cet espace.');
    return { type: 'membre', membreId: id, espaceId: null };
  }
  if (!UUID_RE.test(id)) throw new Refus(400, 'Cet espace initiateur est invalide.');
  const { rowCount } = await c.query('select 1 from espaces where id = $1', [id]);
  if (!rowCount) throw new Refus(400, 'Cet espace initiateur n\'existe pas.');
  return { type: 'espace', membreId: null, espaceId: id };
}

export function routesCampagnes(app: FastifyInstance, { base, copies, voix, ecrire, exiger }: Outils) {
  const champsInitiateur = { initiateurType: { enum: ['plateforme', 'membre', 'espace'] }, initiateurId: texte(100) };
  const champsPolitique = {
    reviewersRequis: { type: 'integer', minimum: 1, maximum: 2 },
    delaiRecoursJours: { type: 'integer', minimum: 1, maximum: 30 },
  };
  app.post<{ Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; initiateurType?: string; initiateurId?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes', {
    schema: { body: corps({ titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0), textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), ...champsInitiateur, ...champsPolitique }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: randomUUID(), maintenant: new Date().toISOString() });
    await ecrire(async (t) => {
      const initiateur = await verifierInitiateur(t, moi, req.body.initiateurType, req.body.initiateurId);
      await t.query(`insert into campagnes (id, espace_id, titre, langue, prix, devise, textes_relus, taches, accord_texte, cree_par, description, etat,
          initiateur_type, initiateur_membre_id, initiateur_espace_id)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [c.id, moi.espaceId, c.titre, c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, moi.id, req.body.description.trim(), c.etat,
        initiateur.type, initiateur.membreId, initiateur.espaceId]);
      await t.query('insert into campagne_etats (campagne_id, etat, auteur_id) values ($1, $2, $3)', [c.id, c.etat, moi.id]);
      await t.query(`insert into campagne_versions (campagne_id, numero, titre, description, langue, prix, devise, textes_relus,
          taches, accord_texte, auteur_id, motif, date_effet, statut, reviewers_requis, delai_recours_jours)
        values ($1, 1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'Version initiale', now(), 'draft', $11, $12)`,
      [c.id, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, moi.id,
        c.reviewersRequis, c.delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.creee', ressource: `campagne:${c.id}`, details: { campagne: c.titre } });
    });
    return rep.code(201).send({ id: c.id });
  });

  app.patch<{ Params: { id: string }; Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; initiateurType?: string; initiateurId?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes/:id', {
    schema: { params: avecId, body: corps({ titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0), textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), ...champsInitiateur, ...champsPolitique }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte']) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'campagne');
    const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: req.params.id, maintenant: new Date().toISOString() });
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const { rows: [camp] } = await t.query('select etat from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!M.campagneModifiable(camp.etat)) throw new Refus(409, 'Une campagne ne se modifie plus une fois ouverte.');
      await t.query(`update campagnes set titre = $3, langue = $4, prix = $5, devise = $6, textes_relus = $7, taches = $8, accord_texte = $9, description = $10
        where id = $1 and espace_id = $2`,
      [req.params.id, moi.espaceId, c.titre, c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte, req.body.description.trim()]);
      if (req.body.initiateurType !== undefined) {
        const initiateur = await verifierInitiateur(t, moi, req.body.initiateurType, req.body.initiateurId);
        await t.query(`update campagnes set initiateur_type = $3, initiateur_membre_id = $4, initiateur_espace_id = $5
          where id = $1 and espace_id = $2`, [req.params.id, moi.espaceId, initiateur.type, initiateur.membreId, initiateur.espaceId]);
      }
      const { rows: [actuelle] } = await t.query(`select reviewers_requis, delai_recours_jours from campagne_versions
        where campagne_id = $1 and numero = 1 and statut = 'draft'`, [req.params.id]);
      const reviewersRequis = req.body.reviewersRequis ?? actuelle?.reviewers_requis ?? c.reviewersRequis;
      const delaiRecoursJours = req.body.delaiRecoursJours ?? actuelle?.delai_recours_jours ?? c.delaiRecoursJours;
      await t.query(`update campagne_versions set titre = $2, description = $3, langue = $4, prix = $5, devise = $6,
          textes_relus = $7, taches = $8, accord_texte = $9, date_effet = now(),
          reviewers_requis = $10, delai_recours_jours = $11
        where campagne_id = $1 and numero = 1 and statut = 'draft'`,
      [req.params.id, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus, JSON.stringify(c.taches), c.accordTexte,
        reviewersRequis, delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.modifiee', ressource: `campagne:${req.params.id}`, details: { campagne: c.titre } });
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { etat: string } }>('/api/campagnes/:id/etat', {
    schema: { params: avecId, body: corps({ etat: { enum: M.ETATS_CAMPAGNE } }) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'campagne');
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const { rows: [camp] } = await t.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const vers = M.verifierTransitionCampagne(camp.etat, req.body.etat);
      await t.query('update campagnes set etat = $2 where id = $1 and espace_id = $3', [req.params.id, vers, moi.espaceId]);
      await t.query('insert into campagne_etats (campagne_id, precedent, etat, auteur_id) values ($1, $2, $3, $4)', [req.params.id, camp.etat, vers, moi.id]);
      if (vers === 'open' && camp.etat === 'configured') {
        await t.query(`update campagne_versions set statut = 'active', date_effet = now()
          where campagne_id = $1 and numero = 1 and statut = 'draft'`, [req.params.id]);
      }
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.etat', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, de: camp.etat, vers } });
    });
    return { ok: true, etat: req.body.etat };
  });

  // ---------- Versions des règles ----------
  app.post<{ Params: { id: string }; Body: { titre: string; description: string; langue: string; prix: string; phrases: string; textesRelus: boolean; accordTexte: string; motif: string; dateEffet?: string; effectiveFrom?: string; reviewersRequis?: number; delaiRecoursJours?: number } }>('/api/campagnes/:id/versions', {
    schema: { params: avecId, body: corps({
      titre: texte(100, 0), description: texte(160, 0), langue: texte(40, 0), prix: texte(20, 0), phrases: texte(200_000, 0),
      textesRelus: { type: 'boolean' }, accordTexte: texte(5000, 0), motif: texte(500), dateEffet: texte(40), effectiveFrom: texte(40),
      ...champsPolitique,
    }, ['titre', 'description', 'langue', 'prix', 'phrases', 'textesRelus', 'accordTexte', 'motif']) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'campagne');
    const id = randomUUID();
    await ecrire(async (t) => {
      await autoriserGestionCampagne(t, moi, req.params.id);
      const dateEffet = M.verifierDateEffet(req.body.dateEffet ?? req.body.effectiveFrom);
      const motif = req.body.motif.trim();
      if (!motif) throw new Refus(400, 'Indiquez le motif de la nouvelle version.');
      const c = M.creerCampagne({ ...req.body, accordTexte: M.verifierTexteAccord(req.body.accordTexte) }, { id: req.params.id, maintenant: new Date().toISOString() });
      const { rows: [camp] } = await t.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!['open', 'paused'].includes(camp.etat)) throw new Refus(409, 'Une nouvelle version s\'ajoute à une campagne ouverte ou en pause.');
      const { rows: [{ numero }] } = await t.query('select coalesce(max(numero), 0) + 1 as numero from campagne_versions where campagne_id = $1', [req.params.id]);
      const { rows: [actuelle] } = await t.query(`select reviewers_requis, delai_recours_jours from campagne_versions
        where campagne_id = $1 order by numero desc limit 1`, [req.params.id]);
      const reviewersRequis = req.body.reviewersRequis ?? actuelle?.reviewers_requis ?? c.reviewersRequis;
      const delaiRecoursJours = req.body.delaiRecoursJours ?? actuelle?.delai_recours_jours ?? c.delaiRecoursJours;
      await t.query(`insert into campagne_versions (id, campagne_id, numero, titre, description, langue, prix, devise, textes_relus,
          taches, accord_texte, auteur_id, motif, date_effet, statut, reviewers_requis, delai_recours_jours)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending_approval', $15, $16)`,
      [id, req.params.id, numero, c.titre, req.body.description.trim(), c.langue, c.prix, c.devise, c.textesRelus,
        JSON.stringify(c.taches), c.accordTexte, moi.id, motif, dateEffet, reviewersRequis, delaiRecoursJours]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'version.proposee', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, version: numero } });
    });
    return rep.code(201).send({ id });
  });

  app.post<{ Params: { id: string; versionId: string } }>('/api/campagnes/:id/versions/:versionId/approuver', {
    schema: { params: { type: 'object', required: ['id', 'versionId'], properties: { id: UUID, versionId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (t) => {
      const { rows: [v] } = await t.query(`select v.id, v.statut, v.auteur_id, v.date_effet, v.numero, c.titre as campagne_titre
        from campagne_versions v join campagnes c on c.id = v.campagne_id
        where v.id = $1 and v.campagne_id = $2 and c.espace_id = $3 for update of v`,
      [req.params.versionId, req.params.id, moi.espaceId]);
      if (!v) throw new Refus(404, 'Cette version n\'existe pas.');
      if (v.auteur_id === moi.id) throw new Refus(403, 'L\'auteur d\'une version ne peut pas l\'approuver lui-même.');
      if (v.statut !== 'pending_approval') throw new Refus(409, 'Cette version n\'attend pas d\'approbation.');
      if (new Date(v.date_effet).getTime() <= Date.now()) throw new Refus(400, 'La date d\'effet est passée. Proposez une nouvelle version.');
      await t.query("update campagne_versions set statut = 'approved', approuve_par = $2, approuve_le = now() where id = $1", [v.id, moi.id]);
      await tracer(t, { espaceId: moi.espaceId, acteurId: moi.id, action: 'version.approuvee', ressource: `campagne:${req.params.id}`,
        details: { campagne: v.campagne_titre, version: v.numero } });
    });
    return { ok: true };
  });

  // ---------- Gestionnaires mandatés, commanditaires et accès aux résultats ----------
  app.post<{ Params: { id: string }; Body: { membreId: string; perimetre?: string; expireLe?: string } }>('/api/campagnes/:id/gestionnaires', {
    schema: { params: avecId, body: corps({ membreId: texte(100), perimetre: texte(100), expireLe: texte(40) }, ['membreId']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const expireLe = req.body.expireLe ? new Date(req.body.expireLe) : null;
    if (req.body.expireLe && (expireLe === null || Number.isNaN(expireLe.getTime()) || expireLe.getTime() <= Date.now())) {
      throw new Refus(400, 'La fin du mandat doit être une date future.');
    }
    const id = await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [m] } = await c.query(`select m.id, m.nom from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null`, [req.body.membreId, moi.espaceId]);
      if (!m) throw new Refus(400, 'Ce gestionnaire n\'appartient pas à cet espace.');
      const { rowCount } = await c.query(`select 1 from gestionnaires_campagne
        where campagne_id = $1 and membre_id = $2 and revoque_le is null and (expire_le is null or expire_le > now())`, [camp.id, m.id]);
      if (rowCount) throw new Refus(409, 'Ce gestionnaire a déjà un mandat actif pour cette campagne.');
      const { rows: [g] } = await c.query(`insert into gestionnaires_campagne (campagne_id, membre_id, perimetre, mandat_par, expire_le)
        values ($1, $2, $3, $4, $5) returning id`,
      [camp.id, m.id, (req.body.perimetre || 'campagne').trim() || 'campagne', moi.id, expireLe ? expireLe.toISOString() : null]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.gestionnaire_mandate', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, membre: m.nom } });
      return g.id;
    });
    return rep.code(201).send({ id });
  });
  app.delete<{ Params: { id: string; gestionnaireId: string } }>('/api/campagnes/:id/gestionnaires/:gestionnaireId', {
    schema: { params: { type: 'object', required: ['id', 'gestionnaireId'], properties: { id: UUID, gestionnaireId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [g] } = await c.query(`update gestionnaires_campagne set revoque_le = now(), revoque_par = $3
        where id = $1 and campagne_id = $2 and revoque_le is null returning id, membre_id`, [req.params.gestionnaireId, camp.id, moi.id]);
      if (!g) throw new Refus(404, 'Ce mandat n\'existe pas ou n\'est plus actif.');
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.gestionnaire_revoque', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, mandat: g.id } });
    });
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: { nom: string; type?: string; role?: string; montantEngage?: number; devise?: string; contact?: string; membreId?: string; espaceId?: string } }>('/api/campagnes/:id/commanditaires', {
    schema: { params: avecId, body: corps({
      nom: texte(120), type: { enum: ['espace', 'organisation', 'personne'] }, role: { enum: ['financeur', 'porteur_de_besoin', 'les_deux'] },
      montantEngage: { type: 'integer', minimum: 0, maximum: 1_000_000_000 }, devise: texte(20), contact: texte(200),
      membreId: texte(100), espaceId: UUID,
    }, ['nom']) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'campagne');
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez le nom du commanditaire.');
    if (req.body.montantEngage !== undefined && !req.body.devise?.trim()) throw new Refus(400, 'Indiquez la devise du montant engagé.');
    const resultat = await ecrire(async (c) => {
      const camp = await autoriserGestionCampagne(c, moi, req.params.id);
      if (req.body.membreId) {
        const { rowCount } = await c.query('select 1 from membres where id = $1 and desactive_le is null', [req.body.membreId]);
        if (!rowCount) throw new Refus(400, 'Ce commanditaire ne correspond à aucun compte actif.');
      }
      if (req.body.espaceId) {
        const { rowCount } = await c.query('select 1 from espaces where id = $1', [req.body.espaceId]);
        if (!rowCount) throw new Refus(400, 'Cet espace commanditaire n\'existe pas.');
      }
      const type = req.body.type ?? (req.body.espaceId ? 'espace' : req.body.membreId ? 'personne' : 'organisation');
      const role = req.body.role ?? 'financeur';
      const { rows: [co] } = await c.query(`insert into commanditaires (type, nom, contact_ref, membre_id, espace_id)
        values ($1, $2, $3, $4, $5) returning id`,
      [type, nom, req.body.contact?.trim() || null, req.body.membreId || null, req.body.espaceId || null]);
      const { rows: [cc] } = await c.query(`insert into campagne_commanditaires (campagne_id, commanditaire_id, role, montant_engage, devise, conditions_ref, ajoute_par)
        values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [camp.id, co.id, role, req.body.montantEngage ?? null, req.body.devise?.trim() || null, null, moi.id]);
      await tracer(c, { espaceId: camp.espace_id, acteurId: moi.id, action: 'campagne.commanditaire_ajoute', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, commanditaire: nom, role } });
      return { id: cc.id, commanditaireId: co.id };
    });
    return rep.code(201).send(resultat);
  });

  app.post<{ Params: { id: string }; Body: { beneficiaireType: 'membre' | 'espace'; beneficiaireId: string; permissions?: string[]; expireLe: string; motif: string } }>('/api/campagnes/:id/acces', {
    schema: { params: avecId, body: corps({
      beneficiaireType: { enum: ['membre', 'espace'] }, beneficiaireId: texte(100),
      permissions: { type: 'array', minItems: 1, maxItems: 3, items: { enum: ['soumissions', 'resultats', 'exports'] } },
      expireLe: texte(40), motif: texte(500),
    }, ['beneficiaireType', 'beneficiaireId', 'expireLe', 'motif']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    const expireLe = new Date(req.body.expireLe);
    if (Number.isNaN(expireLe.getTime()) || expireLe.getTime() <= Date.now()) throw new Refus(400, 'La fin de l\'autorisation doit être une date future.');
    const motif = req.body.motif.trim();
    if (!motif) throw new Refus(400, 'Indiquez la raison de l\'autorisation.');
    const permissions = [...new Set(req.body.permissions ?? ['resultats'])];
    const id = await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      let beneficiaireMembreId: string | null = null;
      let beneficiaireEspaceId: string | null = null;
      if (req.body.beneficiaireType === 'membre') {
        const { rowCount } = await c.query('select 1 from membres where id = $1 and desactive_le is null', [req.body.beneficiaireId]);
        if (!rowCount) throw new Refus(400, 'Ce bénéficiaire ne correspond à aucun compte actif.');
        beneficiaireMembreId = req.body.beneficiaireId;
      } else {
        if (!UUID_RE.test(req.body.beneficiaireId)) throw new Refus(400, 'Cet espace bénéficiaire est invalide.');
        const { rowCount } = await c.query('select 1 from espaces where id = $1', [req.body.beneficiaireId]);
        if (!rowCount) throw new Refus(400, 'Cet espace bénéficiaire n\'existe pas.');
        beneficiaireEspaceId = req.body.beneficiaireId;
      }
      const { rows: [a] } = await c.query(`insert into autorisations_acces
          (campagne_id, beneficiaire_type, beneficiaire_membre_id, beneficiaire_espace_id, permissions, accorde_par, expire_le, motif)
        values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [camp.id, req.body.beneficiaireType, beneficiaireMembreId, beneficiaireEspaceId, permissions, moi.id, expireLe.toISOString(), motif]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.acces_accorde', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, beneficiaire: req.body.beneficiaireType, permissions: permissions.join(','), expireLe: expireLe.toISOString() } });
      return a.id;
    });
    return rep.code(201).send({ id });
  });
  app.delete<{ Params: { id: string; accesId: string } }>('/api/campagnes/:id/acces/:accesId', {
    schema: { params: { type: 'object', required: ['id', 'accesId'], properties: { id: UUID, accesId: UUID } } },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'campagne');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select id, titre from campagnes where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rows: [a] } = await c.query(`update autorisations_acces set revoque_le = now(), revoque_par = $3
        where id = $1 and campagne_id = $2 and revoque_le is null returning id`, [req.params.accesId, camp.id, moi.id]);
      if (!a) throw new Refus(404, 'Cette autorisation n\'existe pas ou n\'est plus active.');
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'campagne.acces_revoque', ressource: `campagne:${camp.id}`,
        details: { campagne: camp.titre, autorisation: a.id } });
    });
    return { ok: true };
  });

  // L'accès aux résultats exige le rôle de responsable de l'espace ou une autorisation explicite,
  // vérifiée en base à chaque demande (une révocation ou une expiration agit immédiatement).
  app.get<{ Params: { id: string } }>('/api/campagnes/:id/resultats', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, undefined, 'lecture');
    const camp = await autoriserResultats(base, moi, req.params.id, 'resultats');
    const { rows } = await base.query(`select e.id, e.campagne_id as "campagneId", e.tache_id as "tacheId", e.statut,
        r.numero as "revisionNumero", r.decide_le as "decideLe", e.prix, e.devise, e.duree_ms as "dureeMs", e.sha256,
        'Contributeur ' || left(md5(e.contributeur_id), 4) as contributeur
      from elements e join revisions r on r.id = e.revision_courante_id
      where e.campagne_id = $1 and e.statut = 'accepte' and e.retire_le is null
        and not exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen'))
      order by r.decide_le, e.id`, [req.params.id]);
    return { campagne: { id: camp.id, titre: camp.titre, etat: camp.etat }, elements: rows };
  });

  app.post<{ Params: { id: string } }>('/api/campagnes/:id/accord', { schema: { params: avecId } }, async (req, rep) => {
    const moi = await exiger(req, 'contributeur', 'accord');
    await ecrire(async (c) => {
      // Le texte enregistré vient de la version des règles applicable, pas du navigateur.
      const { rows: [camp] } = await c.query('select etat, titre from campagnes where id = $1 and espace_id = $2 for share', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (camp.etat === 'draft') throw new Refus(404, 'Cette campagne n\'existe pas.');
      if (!M.campagneOuverte(camp.etat)) throw new Refus(409, M.messageCampagneNonOuverte(camp.etat));
      const { rows: [v] } = await c.query(`select id, accord_texte from campagne_versions
        where campagne_id = $1 and statut in ('approved', 'active') and date_effet <= now()
        order by date_effet desc, numero desc limit 1 for share`, [req.params.id]);
      if (!v) throw new Refus(409, 'Aucune version des règles n\'est approuvée pour cette campagne.');
      const version = createHash('sha256').update(v.accord_texte).digest('hex').slice(0, 12);
      const { rowCount } = await c.query(`insert into accords (campagne_id, contributeur_id, version, texte, version_id) values ($1, $2, $3, $4, $5)
        on conflict (campagne_id, contributeur_id, version_id) where retire_le is null do nothing returning id`,
      [req.params.id, moi.id, version, v.accord_texte, v.id]);
      if (rowCount) await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'accord.donne', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre } });
    });
    return rep.code(201).send({ ok: true });
  });

  // Retrait : plus d'écoute ni d'export, et les fichiers sont effacés. Ce qui a déjà été accepté reste dû.
  app.delete<{ Params: { id: string } }>('/api/campagnes/:id/accord', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'contributeur', 'accord');
    await ecrire(async (c) => {
      const { rows: [camp] } = await c.query('select titre from campagnes where id = $1 and espace_id = $2', [req.params.id, moi.espaceId]);
      if (!camp) throw new Refus(404, 'Cette campagne n\'existe pas.');
      const { rowCount } = await c.query('update accords set retire_le = now() where campagne_id = $1 and contributeur_id = $2 and retire_le is null', [req.params.id, moi.id]);
      if (!rowCount) throw new Refus(404, 'Vous n\'avez pas d\'accord actif pour cette campagne.');
      const { rows: retirees } = await c.query('update elements set retire_le = now() where campagne_id = $1 and contributeur_id = $2 and retire_le is null returning id',
        [req.params.id, moi.id]);
      const voixRetirees = retirees.length;
      if (voixRetirees) {
        const elements = retirees.map((e) => e.id);
        await libererAffectations(c, { elements }, { motif: MOTIF_RETRAIT, acteurId: moi.id });
        await fermerRecours(c, elements, { motif: MOTIF_RETRAIT, acteurId: moi.id });
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'accord.retire', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp?.titre ?? '', voixRetirees } });
    });
    await effacerVoixRetirees({ base, voix, copies }).catch((e) => req.log.error(e)); // sera repris au prochain passage
    return { ok: true };
  });

  // L'export est préparé dans le navigateur du responsable ; le serveur en garde la trace.
  app.post<{ Params: { id: string } }>('/api/campagnes/:id/export', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, undefined, 'lecture');
    const enregistrements = await ecrire(async (c) => {
      const camp = await autoriserResultats(c, moi, req.params.id, 'exports');
      const { rows: [{ nombre }] } = await c.query(`select count(*)::int as nombre from elements e
        where e.campagne_id = $1 and e.statut = 'accepte' and e.retire_le is null
          and not exists (select 1 from recours rc where rc.element_id = e.id and rc.statut in ('soumis', 'en_examen'))`, [req.params.id]);
      if (!nombre) throw new Refus(409, 'Aucun enregistrement accepté à exporter.');
      await tracer(c, { espaceId: camp.espace_id, acteurId: moi.id, action: 'export.effectue', ressource: `campagne:${req.params.id}`,
        details: { campagne: camp.titre, enregistrements: nombre } });
      return nombre;
    });
    return { ok: true, enregistrements };
  });
}
