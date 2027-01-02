// L'équipe d'un espace : espaces, invitations, membres, rôles et avis des testeurs.
import type { FastifyInstance } from 'fastify';
import { libererAffectations } from '../affectation.ts';
import { tracer } from '../audit.ts';
import { changerMotDePasse, creerInvitation, type Role } from '../comptes.ts';
import { avecId, corps, Refus, texte, type Outils } from '../outils.ts';
import * as M from '../../../interface/js/domaine.js';

const MOTIF_DEPART = 'Compte retiré de l\'équipe';

export function routesEquipe(app: FastifyInstance, { comptes, config, envoyeur, affecterNouvelles, ecrire, exiger }: Outils) {
  // Un même compte peut appartenir à plusieurs espaces, avec un rôle différent dans chacun.
  app.post<{ Body: { nom: string } }>('/api/espaces', {
    schema: { body: corps({ nom: texte(80) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'equipe');
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez le nom de l\'espace.');
    const id = await ecrire(async (c) => {
      const { rows: [{ id }] } = await c.query('insert into espaces (nom) values ($1) returning id', [nom]);
      await c.query("insert into appartenances (membre_id, espace_id, role) values ($1, $2, 'responsable')", [moi.id, id]);
      await tracer(c, { espaceId: id, acteurId: moi.id, action: 'espace.cree', ressource: `espace:${id}`, details: { nom } });
      return id;
    });
    return rep.code(201).send({ id, nom });
  });

  app.post<{ Body: { role: Role; places: number; courriel?: string } }>('/api/invitations', {
    schema: { body: corps({ role: { enum: ['responsable', 'reviewer', 'contributeur'] }, places: { type: 'integer', minimum: 1, maximum: 500 }, courriel: texte(200) }, ['role', 'places']) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'invitation');
    const { role, places } = req.body;
    if (role !== 'contributeur' && places !== 1) throw new Refus(400, 'Une invitation de responsable ou de reviewer ne sert qu\'une fois.');
    const courriel = req.body.courriel?.trim().toLowerCase() || null;
    if (courriel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    const code = await ecrire(async (c) => {
      const code = await creerInvitation(c, { espaceId: moi.espaceId, role, places, auteur: moi.id });
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'invitation.creee', ressource: 'invitation',
        details: { role, places, ...(courriel && { parCourriel: true }) } });
      return code; // le code n'est jamais écrit dans la trace
    });
    // Le lien reste renvoyé au responsable pour le copier, même quand un e-mail part.
    let envoye = false;
    if (courriel && envoyeur) {
      const lien = `${config.urlPublique}/#invitation=${encodeURIComponent(code)}`;
      const roleNom = role === 'responsable' ? 'responsable' : role === 'reviewer' ? 'reviewer' : 'contributeur';
      try {
        await envoyeur.envoyer({ a: courriel, sujet: 'ORQELYA — Invitation', texte: `Bonjour,

${moi.nom} vous invite sur ORQELYA comme ${roleNom}. Ouvrez ce lien dans les 14 jours :
${lien}

Vous pouvez aussi demander ce lien à ${moi.nom}.` });
        envoye = true;
      } catch (e: any) { req.log.error(e); }
    }
    return rep.code(201).send({ code, envoye });
  });
  app.delete<{ Params: { code: string } }>('/api/invitations/:code', async (req) => {
    const moi = await exiger(req, 'responsable', 'invitation');
    await ecrire(async (c) => {
      const { rows: [inv] } = await c.query('update invitations set expire_le = now() where code = $1 and espace_id = $2 returning role',
        [req.params.code, moi.espaceId]);
      if (inv) await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'invitation.annulee', ressource: 'invitation', details: { role: inv.role } });
    });
    return { ok: true };
  });
  // Ajouter un compte existant à l'espace actif, avec le rôle choisi. Un même compte garde ses
  // autres espaces et leurs rôles.
  app.post<{ Body: { membreId: string; role: Role } }>('/api/membres', {
    schema: { body: corps({ membreId: texte(100), role: { enum: ['responsable', 'reviewer', 'contributeur'] } }) },
  }, async (req, rep) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.body.membreId === moi.id) throw new Refus(400, 'Vous appartenez déjà à cet espace.');
    const id = await ecrire(async (c) => {
      const { rows: [m] } = await c.query('select id, nom from membres where id = $1 and desactive_le is null', [req.body.membreId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      const { rowCount } = await c.query('select 1 from appartenances where membre_id = $1 and espace_id = $2', [m.id, moi.espaceId]);
      if (rowCount) throw new Refus(409, 'Ce compte appartient déjà à cet espace.');
      await c.query('insert into appartenances (membre_id, espace_id, role) values ($1, $2, $3)', [m.id, moi.espaceId, req.body.role]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.ajoute', ressource: `membre:${m.id}`,
        details: { nom: m.nom, role: req.body.role } });
      return m.id;
    });
    if (req.body.role === 'reviewer') await affecterNouvelles(moi.espaceId);
    return rep.code(201).send({ ok: true, id });
  });
  app.delete<{ Params: { id: string } }>('/api/membres/:id', async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.params.id === moi.id) throw new Refus(400, 'Vous ne pouvez pas désactiver votre propre compte.');
    await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      await c.query('delete from appartenances where membre_id = $1 and espace_id = $2', [req.params.id, moi.espaceId]);
      // Ses voix encore à écouter se libèrent pour un autre reviewer ; ses recours en cours redeviennent à affecter.
      const { rows: ouvertes } = await c.query(`select a.id from affectations_reviewers a join campagnes ca on ca.id = a.campagne_id
        where a.reviewer_id = $1 and ca.espace_id = $2 and a.etat in ('assigned', 'in_progress') order by a.id for update of a`,
      [req.params.id, moi.espaceId]);
      if (ouvertes.length) await libererAffectations(c, { ids: ouvertes.map((a) => a.id) }, { motif: MOTIF_DEPART, acteurId: moi.id });
      const { rowCount: autres } = await c.query('select 1 from appartenances where membre_id = $1 limit 1', [req.params.id]);
      // Un compte qui n'appartient plus à aucun espace est désactivé ; ses autres espaces restent intacts.
      if (!autres) {
        await c.query('update membres set desactive_le = now() where id = $1', [req.params.id]);
        await c.query('delete from auth_session where "userId" = $1', [req.params.id]);
      }
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.desactive', ressource: `membre:${req.params.id}`,
        details: { nom: m.nom, role: m.role } });
    });
    await affecterNouvelles(moi.espaceId);
    return { ok: true };
  });

  // Changer le rôle d'un membre est une action sensible : elle est réservée au responsable et tracée.
  app.patch<{ Params: { id: string }; Body: { role: Role } }>('/api/membres/:id/role', {
    schema: { body: corps({ role: { enum: ['responsable', 'reviewer', 'contributeur'] } }) },
  }, async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    if (req.params.id === moi.id) throw new Refus(400, 'Vous ne pouvez pas changer votre propre rôle.');
    await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.id, m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m, a`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      if (m.role === req.body.role) return;
      if (m.role === 'reviewer') {
        // Seules les voix encore réellement à écouter bloquent : une voix retirée, expirée ou illisible est déjà libérée.
        const { rowCount } = await c.query(`select 1 from affectations_reviewers a
          join campagnes c on c.id = a.campagne_id join revisions r on r.id = a.revision_id join elements e on e.id = r.element_id
          where a.reviewer_id = $1 and c.espace_id = $2 and a.etat in ('assigned', 'in_progress')
            and r.est_courante and e.retire_le is null and r.fichier_efface_le is null
            and (a.tour = 'appel' or r.statut = 'envoye')
            and (a.tour <> 'appel' or exists (select 1 from recours rc
              where rc.affectation_id = a.id and rc.statut in ('soumis', 'en_examen'))) limit 1`, [m.id, moi.espaceId]);
        if (rowCount) throw new Refus(409, 'Ce reviewer a des voix en attente. Il doit d\'abord les terminer ou se récuser.');
      }
      await c.query('update appartenances set role = $3 where membre_id = $1 and espace_id = $2', [m.id, moi.espaceId, req.body.role]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.role_modifie', ressource: `membre:${m.id}`,
        details: { nom: m.nom, de: m.role, vers: req.body.role } });
    });
    if (req.body.role === 'reviewer') await affecterNouvelles(moi.espaceId);
    return { ok: true };
  });

  // Sans envoi de courriel, un responsable donne lui-même un nouveau mot de passe. Il n'est affiché qu'une fois.
  app.post<{ Params: { id: string } }>('/api/membres/:id/mot-de-passe', async (req) => {
    const moi = await exiger(req, 'responsable', 'equipe');
    const motDePasse = await ecrire(async (c) => {
      const { rows: [m] } = await c.query(`select m.id, m.nom, a.role from membres m join appartenances a on a.membre_id = m.id
        where m.id = $1 and a.espace_id = $2 and m.desactive_le is null for update of m`, [req.params.id, moi.espaceId]);
      if (!m) throw new Refus(404, 'Ce compte n\'existe pas ou n\'est plus actif.');
      if (m.role === 'responsable') throw new Refus(403, 'Le mot de passe d\'un responsable ne se change pas ici.');
      const motDePasse = await changerMotDePasse(c, comptes, m.id);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'membre.mot_de_passe_reinitialise', ressource: `membre:${m.id}`,
        details: { nom: m.nom, role: m.role } });
      return motDePasse; // jamais écrit dans la trace
    });
    return { motDePasse };
  });

  // ---------- Avis des testeurs (#17) ----------
  // Le rôle et l'espace viennent de l'appartenance vérifiée, jamais du navigateur.
  // Le navigateur est celui que l'appareil envoie déjà dans l'en-tête ; rien n'est capturé d'autre.
  app.post<{ Body: { texte: string; page: string } }>('/api/avis', {
    schema: { body: corps({ texte: texte(M.AVIS_TEXTE_MAX, 0), page: texte(120, 0) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'avis');
    const { texte: texteAvis, page } = M.verifierAvis({ texte: req.body.texte, page: req.body.page });
    const navigateur = (req.headers['user-agent'] || '').trim().slice(0, 300) || 'Inconnu';
    const id = await ecrire(async (c) => {
      const { rows: [{ id }] } = await c.query(`insert into avis (espace_id, auteur_id, auteur_role, texte, page, navigateur)
        values ($1, $2, $3, $4, $5, $6) returning id`, [moi.espaceId, moi.id, moi.role, texteAvis, page, navigateur]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'avis.envoye', ressource: `avis:${id}`,
        details: { page, role: moi.role } }); // le texte de l'avis n'est jamais recopié dans la trace
      return id;
    });
    return rep.code(201).send({ id });
  });
  // Seul le responsable de l'espace lit les avis (dans /api/donnees) et peut les marquer traités.
  app.post<{ Params: { id: string } }>('/api/avis/:id/traite', { schema: { params: avecId } }, async (req) => {
    const moi = await exiger(req, 'responsable', 'avis');
    await ecrire(async (c) => {
      const { rows: [a] } = await c.query('select id, traite_le from avis where id = $1 and espace_id = $2 for update', [req.params.id, moi.espaceId]);
      if (!a) throw new Refus(404, 'Cet avis n\'existe pas.');
      if (a.traite_le) return; // déjà traité : rien ne change
      await c.query('update avis set traite_le = now(), traite_par = $2 where id = $1', [a.id, moi.id]);
      await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'avis.traite', ressource: `avis:${a.id}` });
    });
    return { ok: true };
  });
}
