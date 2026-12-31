// Toutes les demandes au serveur ORQELYA.
class ErreurApi extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function demander(methode, chemin, corps) {
  const audio = corps instanceof Blob;
  let reponse;
  try {
    reponse = await fetch(`/api/${chemin}`, {
      method: methode, credentials: 'same-origin', signal: AbortSignal.timeout(60000),
      ...(corps && { body: audio ? corps : JSON.stringify(corps), headers: { 'Content-Type': audio ? corps.type : 'application/json' } }),
    });
  } catch {
    throw new ErreurApi(0, 'Pas de connexion. Vérifiez votre réseau puis réessayez.');
  }
  if (reponse.status === 204) return null;
  if (!reponse.ok) throw new ErreurApi(reponse.status, (await reponse.json().catch(() => null))?.message || 'Le serveur ne répond pas. Réessayez.');
  return reponse.headers.get('content-type')?.startsWith('application/json') ? reponse.json() : new Uint8Array(await reponse.arrayBuffer());
}

export function ouvrirApi() {
  let revision = '';
  let relire = async () => {};
  const ecrire = async (...demande) => {
    try { return await demander(...demande); } finally { await relire().catch(() => {}); } // même en cas de refus, l'écran relit l'état réel
  };
  return {
    observer(surDonnees, surErreur) {
      let recu = false;
      let enCours = null;
      const lire = async () => {
        const d = await demander('GET', `donnees?depuis=${encodeURIComponent(revision)}`);
        if (d) { revision = d.revision; recu = true; surDonnees(d); }
      };
      relire = async () => {
        await enCours?.catch(() => {}); // une lecture partie avant l'écriture ne suffit pas
        enCours = lire();
        try { await enCours; } catch (e) {
          if (e.code === 401) location.reload(); // session expirée ou compte désactivé : retour à la connexion
          else if (recu) console.error(e); // coupure de réseau : on garde ce qui est affiché et on réessaiera
          else surErreur(e, () => relire());
        } finally { enCours = null; }
      };
      relire();
      setInterval(() => { if (!document.hidden) relire(); }, 15000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) relire(); });
    },
    creerCampagne: async (champs) => (await ecrire('POST', 'campagnes', champs)).id,
    modifierCampagne: (id, champs) => ecrire('PATCH', `campagnes/${id}`, champs),
    proposerVersion: async (id, champs) => (await ecrire('POST', `campagnes/${id}/versions`, champs)).id,
    approuverVersion: (id, versionId) => ecrire('POST', `campagnes/${id}/versions/${versionId}/approuver`),
    changerEtatCampagne: (id, etat) => ecrire('POST', `campagnes/${id}/etat`, { etat }),
    affecterReviewer: (campagneId, reviewerId, options = {}) => ecrire('POST', `campagnes/${campagneId}/reviewers`, { reviewerId, ...options }),
    recuserAffectation: (affectationId, motif) => ecrire('POST', `affectations/${affectationId}/recuser`, { motif }),
    contesterDecision: (elementId, champs) => ecrire('POST', `elements/${elementId}/recours`, champs),
    affecterRecours: (recoursId, reviewerId) => ecrire('POST', `recours/${recoursId}/affecter`, { reviewerId }),
    deciderRecours: (recoursId, champs) => ecrire('POST', `recours/${recoursId}/decision`, champs),
    donnerAccord: (campagne) => ecrire('POST', `campagnes/${campagne.id}/accord`),
    retirerAccord: (campagneId) => ecrire('DELETE', `campagnes/${campagneId}/accord`),
    envoyer: ({ id, campagne, tacheId, audio }) => ecrire('PUT', `elements/${id}?${new URLSearchParams({
      campagne: campagne.id, tache: tacheId, dureeMs: Math.round(audio.dureeMs), cretes: audio.cretes.join(','),
    })}`, new Blob([audio.octets], { type: audio.mime.split(';')[0] })),
    corriger: ({ id, revisionId, audio }) => ecrire('PUT', `elements/${id}/revisions/${revisionId}?${new URLSearchParams({
      dureeMs: Math.round(audio.dureeMs), cretes: audio.cretes.join(','),
    })}`, new Blob([audio.octets], { type: audio.mime.split(';')[0] })),
    decider: (id, { resultat, accepte, motif = '', revision }) => ecrire('POST', `elements/${id}/decision`, {
      ...(resultat ? { resultat } : { accepte }), motif, ...(revision && { revision }),
    }),
    annuler: (id) => ecrire('DELETE', `elements/${id}/decision`),
    relancerControles: (id, revision) => ecrire('POST', `elements/${id}/controles`, { ...(revision && { revision }) }),
    lireAudio: (id) => demander('GET', `elements/${id}/audio`),

    reglages: () => demander('GET', 'reglages'),
    modifierProfil: (champs) => ecrire('PATCH', 'moi', champs),
    changerMotDePasse: (actuel, nouveau) => demander('POST', 'moi/mot-de-passe', { actuel, nouveau }),
    moi: () => demander('GET', 'moi').catch((e) => { if (e.code === 401) return null; throw e; }),
    connecter: (champs) => demander('POST', 'session', champs),
    deconnecter: () => demander('DELETE', 'session'),
    motDePasseOublie: (courriel) => demander('POST', 'mot-de-passe/oublie', { courriel }),
    nouveauMotDePasseParLien: (jeton, motDePasse) => demander('POST', 'mot-de-passe/nouveau', { jeton, motDePasse }),
    verifierCourriel: (jeton) => demander('POST', 'verifier-courriel', { jeton }),
    renvoyerVerificationCourriel: (courriel) => demander('POST', 'renvoyer-verification', { courriel }),
    renvoyerVerification: () => demander('POST', 'moi/verifier-courriel'),
    lireInvitation: (code) => demander('POST', 'invitation', { code }),
    inscrire: (champs) => demander('POST', 'inscription', champs),
    inviter: (role, places, courriel) => ecrire('POST', 'invitations', { role, places, ...(courriel && { courriel }) }),
    annulerInvitation: (code) => ecrire('DELETE', `invitations/${encodeURIComponent(code)}`),
    desactiver: (id) => ecrire('DELETE', `membres/${encodeURIComponent(id)}`),
    changerRole: (id, role) => ecrire('PATCH', `membres/${encodeURIComponent(id)}/role`, { role }),
    nouveauMotDePasse: async (id) => (await demander('POST', `membres/${encodeURIComponent(id)}/mot-de-passe`)).motDePasse,
    signalerExport: (campagneId) => ecrire('POST', `campagnes/${campagneId}/export`),
    creerLot: async (champs) => (await ecrire('POST', 'lots', champs)).id,
    cloreLot: (id) => ecrire('POST', `lots/${id}/clos`),
    annulerLot: (id) => ecrire('POST', `lots/${id}/annuler`),
    annulerItemLot: (lotId, itemId) => ecrire('POST', `lots/${lotId}/items/${itemId}/annuler`),
    noterTentative: (lotId, itemId, champs) => ecrire('POST', `lots/${lotId}/items/${itemId}/tentatives`, champs),
    rapprocherTentative: (lotId, itemId, champs) => ecrire('POST', `lots/${lotId}/items/${itemId}/rapprochements`, champs),
    noterReglement: (lotId, itemId, champs) => ecrire('POST', `lots/${lotId}/items/${itemId}/reglements`, champs),
    corrigerReglement: (reglementId, champs) => ecrire('POST', `reglements/${reglementId}/corrections`, champs),
    envoyerAvis: ({ texte, page }) => ecrire('POST', 'avis', { texte, page }),
    marquerAvisTraite: (id) => ecrire('POST', `avis/${id}/traite`),
  };
}
