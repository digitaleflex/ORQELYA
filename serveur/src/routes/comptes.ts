// Compte de la personne : session, inscription, profil, mot de passe et adresse e-mail.
import type { FastifyInstance, FastifyReply } from 'fastify';
import { entetes } from '../acces.ts';
import { tracer } from '../audit.ts';
import { MOT_DE_PASSE_MIN, trouverMembre } from '../comptes.ts';
import { corps, Refus, texte, type Outils } from '../outils.ts';

export function routesComptes(app: FastifyInstance, { base, comptes, config, envoyeur, affecterNouvelles, ecrire, exiger, verifierLimite }: Outils) {
  const poserCookies = (rep: FastifyReply, h: Headers) => { for (const c of h.getSetCookie()) rep.header('set-cookie', c); };

  app.get('/api/reglages', async () => ({ inscriptionOuverte: config.inscriptionOuverte, contact: config.contact, envoiCourriel: Boolean(envoyeur) }));
  app.get('/api/moi', async (req) => {
    const { id, nom, role, espaceId, espaces } = await exiger(req, undefined, 'lecture');
    const { rows: [{ email, emailVerified }] } = await base.query('select email, "emailVerified" from auth_user where id = $1', [id]);
    return { id, nom, role, espaceId, espaces, courriel: email, courrielVerifie: emailVerified };
  });
  app.patch<{ Body: { nom: string; courriel: string; motDePasse?: string } }>('/api/moi', {
    schema: { body: corps({ nom: texte(40), courriel: texte(200), motDePasse: texte(128, 0) }, ['nom', 'courriel']) },
  }, async (req) => {
    const moi = await exiger(req, undefined, 'compte');
    const nom = req.body.nom.trim();
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!nom) throw new Refus(400, 'Écrivez un nom ou un pseudonyme.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    const { rows: [compte] } = await base.query(`select u.email, a.password from auth_user u join auth_account a on a."userId" = u.id and a."providerId" = 'credential' where u.id = $1`, [moi.id]);
    if (courriel !== compte.email) { // l'adresse sert à se connecter : une session volée ne suffit pas pour la changer
      const { password } = await comptes.$context;
      if (!req.body.motDePasse || !await password.verify({ hash: compte.password, password: req.body.motDePasse })) {
        throw new Refus(400, 'Écrivez votre mot de passe actuel pour changer d\'adresse e-mail.');
      }
    }
    const courrielChange = courriel !== compte.email;
    try {
      await ecrire(async (c) => {
        await c.query(`update auth_user set name = $2, email = $3,
            "emailVerified" = case when $3 = email then "emailVerified" else $4 end, "updatedAt" = now() where id = $1`,
        [moi.id, nom, courriel, !envoyeur]);
        await c.query('update membres set nom = $2 where id = $1', [moi.id, nom]);
        await tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'compte.modifie', ressource: `membre:${moi.id}`,
          details: { courrielModifie: courrielChange } });
      });
    } catch (e: any) {
      if (e.code === '23505') throw new Refus(400, 'Cette adresse e-mail a déjà un compte.');
      throw e;
    }
    // Avec SMTP, la nouvelle adresse doit être vérifiée : un lien y est envoyé.
    if (courrielChange && envoyeur) {
      try { await comptes.api.sendVerificationEmail({ body: { email: courriel }, headers: entetes(req) }); }
      catch (e: any) {
        req.log.error(e);
        await base.query('update auth_user set "emailVerified" = true where id = $1 and email = $2', [moi.id, courriel]).catch(() => {});
      }
    }
    return { ok: true };
  });
  app.post<{ Body: { actuel: string; nouveau: string } }>('/api/moi/mot-de-passe', {
    schema: { body: corps({ actuel: texte(128), nouveau: texte(128) }) },
  }, async (req, rep) => {
    const moi = await exiger(req, undefined, 'compte');
    const { actuel, nouveau } = req.body;
    if (nouveau.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    try {
      const { headers } = await comptes.api.changePassword({
        body: { currentPassword: actuel, newPassword: nouveau, revokeOtherSessions: true }, headers: entetes(req), returnHeaders: true,
      });
      await ecrire((c) => tracer(c, { espaceId: moi.espaceId, acteurId: moi.id, action: 'compte.mot_de_passe', ressource: `membre:${moi.id}` }));
      poserCookies(rep, headers);
      return { ok: true };
    } catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Le mot de passe actuel est incorrect.');
      throw e;
    }
  });
  app.post<{ Body: { courriel: string; motDePasse: string } }>('/api/session', {
    schema: { body: corps({ courriel: texte(200), motDePasse: texte(128) }) },
  }, async (req, rep) => {
    verifierLimite('session', req);
    const { courriel, motDePasse } = req.body;
    try {
      const { headers, response } = await comptes.api.signInEmail({
        body: { email: courriel.trim().toLowerCase(), password: motDePasse }, headers: entetes(req), returnHeaders: true,
      });
      if (!await trouverMembre(base, response.user.id)) {
        await comptes.api.signOut({ headers, returnHeaders: true }).catch(() => {}); // ne pas laisser une session de compte désactivé
        throw new Refus(403, 'Ce compte n\'est plus actif.');
      }
      poserCookies(rep, headers);
      return { ok: true };
    } catch (e: any) {
      if (e?.body?.code === 'EMAIL_NOT_VERIFIED') throw new Refus(403, 'Vérifiez votre adresse e-mail avant de vous connecter. Un lien vous a été envoyé.');
      if (e?.name === 'APIError' || e?.statusCode === 401) throw new Refus(401, 'L\'adresse ou le mot de passe ne correspond pas. Vérifiez-les, puis réessayez.');
      throw e;
    }
  });
  app.delete('/api/session', async (req, rep) => {
    verifierLimite('session', req);
    const { headers } = await comptes.api.signOut({ headers: entetes(req), returnHeaders: true });
    poserCookies(rep, headers);
    return { ok: true };
  });

  // ---------- Identité : vérification du courriel et nouveau mot de passe (#25) ----------
  const REPONSE_OUVERTE = 'Si cette adresse correspond à un compte, un lien pour choisir un nouveau mot de passe vient d\'être envoyé. Il est valable 30 minutes.';
  const LIEN_INVALIDE = 'Ce lien n\'est plus valable ou a déjà servi. Demandez un nouveau lien.';
  // La réponse est toujours la même, que l'adresse ait un compte ou non.
  app.post<{ Body: { courriel: string } }>('/api/mot-de-passe/oublie', {
    schema: { body: corps({ courriel: texte(200) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    if (envoyeur) {
      try { await comptes.api.requestPasswordReset({ body: { email: courriel } }); }
      catch (e: any) { req.log.error(e); } // une panne d'envoi ne révèle pas si l'adresse a un compte
    }
    return { ok: true, message: REPONSE_OUVERTE };
  });
  app.post<{ Body: { jeton: string; motDePasse: string } }>('/api/mot-de-passe/nouveau', {
    schema: { body: corps({ jeton: texte(500), motDePasse: texte(128) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const { jeton, motDePasse } = req.body;
    if (motDePasse.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    if (!envoyeur) throw new Refus(400, LIEN_INVALIDE);
    const { rows: [jetonConnu] } = await base.query(
      'select value as "userId" from auth_verification where identifier = $1 and "expiresAt" > now()', [`reset-password:${jeton}`]);
    try {
      // Better Auth consomme le jeton (usage unique) et ferme les autres sessions.
      await comptes.api.resetPassword({ body: { token: jeton, newPassword: motDePasse } });
    } catch (e: any) {
      if (e?.name === 'APIError' || e?.statusCode === 400) throw new Refus(400, LIEN_INVALIDE);
      throw e;
    }
    if (jetonConnu) {
      try {
        const { rows: [m] } = await base.query(`select a.espace_id as "espaceId" from appartenances a
          join membres m on m.id = a.membre_id where m.id = $1 and m.desactive_le is null order by a.espace_id limit 1`, [jetonConnu.userId]);
        if (m) await ecrire((c) => tracer(c, { espaceId: m.espaceId, acteurId: jetonConnu.userId, action: 'compte.mot_de_passe_retrouve', ressource: `membre:${jetonConnu.userId}` }));
      } catch (e: any) { req.log.error(e); }
    }
    return { ok: true };
  });
  app.post<{ Body: { jeton: string } }>('/api/verifier-courriel', {
    schema: { body: corps({ jeton: texte(2000) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    if (!envoyeur) throw new Refus(400, LIEN_INVALIDE);
    try { await comptes.api.verifyEmail({ query: { token: req.body.jeton } }); }
    catch (e: any) {
      if (e?.name === 'APIError' || e?.statusCode === 400 || e?.statusCode === 401) throw new Refus(400, LIEN_INVALIDE);
      throw e;
    }
    return { ok: true };
  });
  // Renvoyer un lien de vérification à une adresse, sans dire si elle a un compte.
  const REPONSE_VERIFICATION = 'Si cette adresse correspond à un compte non vérifié, un nouveau lien de vérification vient d\'être envoyé.';
  app.post<{ Body: { courriel: string } }>('/api/renvoyer-verification', {
    schema: { body: corps({ courriel: texte(200) }) },
  }, async (req) => {
    verifierLimite('identite', req);
    const courriel = req.body.courriel.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) throw new Refus(400, 'Cette adresse e-mail n\'est pas valide.');
    if (envoyeur) {
      try { await comptes.api.sendVerificationEmail({ body: { email: courriel } }); }
      catch (e: any) { req.log.error(e); }
    }
    return { ok: true, message: REPONSE_VERIFICATION };
  });
  // Renvoyer le lien de vérification à son propre compte.
  app.post('/api/moi/verifier-courriel', async (req) => {
    const moi = await exiger(req, undefined, 'identite');
    if (!envoyeur) throw new Refus(400, 'L\'envoi de courriel n\'est pas réglé.');
    const { rows: [compte] } = await base.query('select email, "emailVerified" from auth_user where id = $1', [moi.id]);
    if (!compte) throw new Refus(404, 'Ce compte n\'existe pas.');
    if (compte.emailVerified) throw new Refus(400, 'Cette adresse e-mail est déjà vérifiée.');
    try { await comptes.api.sendVerificationEmail({ body: { email: compte.email }, headers: entetes(req) }); }
    catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Le lien n\'a pas pu être envoyé. Réessayez.');
      throw e;
    }
    return { ok: true };
  });

  const invitationValable = 'code = $1 and expire_le > now() and utilisees < places';
  const PERIMEE = 'Cette invitation n\'est plus valable. Demandez un nouveau lien.';
  app.post<{ Body: { code: string } }>('/api/invitation', { schema: { body: corps({ code: texte(64) }) } }, async (req) => {
    verifierLimite('invitation', req);
    const { rows } = await base.query(`select role, (select nom from membres where id = cree_par) as de from invitations where ${invitationValable}`, [req.body.code]);
    if (!rows[0]) throw new Refus(404, PERIMEE);
    return rows[0];
  });
  app.post<{ Body: { code?: string; nom: string; courriel: string; motDePasse: string } }>('/api/inscription', {
    schema: { body: corps({ code: texte(64), nom: texte(40), courriel: texte(200), motDePasse: texte(128) }, ['nom', 'courriel', 'motDePasse']) },
  }, async (req, rep) => {
    verifierLimite('inscription', req);
    const { code, motDePasse } = req.body;
    const nom = req.body.nom.trim();
    if (!nom) throw new Refus(400, 'Écrivez un nom ou un pseudonyme.');
    if (motDePasse.length < MOT_DE_PASSE_MIN) throw new Refus(400, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
    if (!code && !config.inscriptionOuverte) throw new Refus(403, 'Il faut une invitation pour créer un compte.');
    if (code && !(await base.query(`select 1 from invitations where ${invitationValable}`, [code])).rowCount) throw new Refus(404, PERIMEE);
    let compte;
    try {
      compte = await comptes.api.signUpEmail({
        body: { email: req.body.courriel.trim().toLowerCase(), password: motDePasse, name: nom }, headers: entetes(req), returnHeaders: true,
      });
    } catch (e: any) {
      if (e?.name === 'APIError') throw new Refus(400, 'Cette adresse e-mail n\'est pas valide ou a déjà un compte.');
      throw e;
    }
    const id = compte.response.user.id;
    if (!(await base.query('select 1 from auth_user where id = $1', [id])).rowCount) {
      // Avec vérification obligatoire, Better Auth répond la même chose pour une adresse déjà prise.
      throw new Refus(400, 'Cette adresse e-mail n\'est pas valide ou a déjà un compte.');
    }
    let espaceDuReviewer: string | null = null;
    try {
      espaceDuReviewer = await ecrire(async (c) => {
        // Sans invitation, on ne peut devenir que contributeur.
        const { rows } = code ? await c.query(`update invitations set utilisees = utilisees + 1 where ${invitationValable} returning role, espace_id`, [code])
          : await c.query("select 'contributeur' as role, id as espace_id from espaces order by cree_le limit 1");
        if (!rows[0]) throw new Refus(404, PERIMEE); // la dernière place vient d'être prise
        // Sans SMTP, l'adresse est utilisée comme avant ; avec SMTP, elle reste à vérifier.
        if (!envoyeur) await c.query('update auth_user set "emailVerified" = true where id = $1', [id]);
        await c.query('insert into membres (id, nom) values ($1, $2)', [id, nom]);
        await c.query('insert into appartenances (membre_id, espace_id, role) values ($1, $2, $3)', [id, rows[0].espace_id, rows[0].role]);
        await tracer(c, { espaceId: rows[0].espace_id, acteurId: id, action: 'compte.inscription', ressource: `membre:${id}`,
          details: { role: rows[0].role, parInvitation: Boolean(code) } });
        if (code) await tracer(c, { espaceId: rows[0].espace_id, acteurId: id, action: 'invitation.utilisee', ressource: 'invitation', details: { role: rows[0].role } });
        return rows[0].role === 'reviewer' ? rows[0].espace_id : null;
      });
    } catch (e) {
      await base.query('delete from auth_user where id = $1', [id]);
      throw e;
    }
    if (espaceDuReviewer) await affecterNouvelles(espaceDuReviewer);
    if (envoyeur) return rep.code(201).send({ ok: true, verificationRequise: true });
    poserCookies(rep, compte.headers);
    return rep.code(201).send({ ok: true });
  });
}
