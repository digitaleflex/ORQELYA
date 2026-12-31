// Trois stockages derrière les mêmes opérations :
//  - « partage » : démonstration, la base de la page publiée sur Claude, commune à tous les appareils ;
//  - « local »   : démonstration, IndexedDB, dans ce navigateur seulement ;
//  - « api »     : usage réel, le serveur ORQELYA (stockage-api.js). Lui seul vérifie les comptes et les droits.
import * as M from './domaine.js';

const COLLECTIONS = ['campagnes', 'accords', 'elements'];

const enBase64 = (octets) => {
  let s = '';
  for (let i = 0; i < octets.length; i += 8192) s += String.fromCharCode(...octets.subarray(i, i + 8192));
  return btoa(s);
};
const depuisBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Un document de la base partagée est limité à 256 Kio, et le base64 ajoute un tiers.
const OCTETS_MAX = 180000;

function stockagePartage(db) {
  return {
    mode: 'partage',
    observer(surDonnees, surErreur) {
      const etat = {};
      for (const nom of COLLECTIONS) {
        db.collection(nom).onSnapshot((s) => {
          if (s.metadata.fromCache && s.empty) return; // pas encore confirmé par la base
          etat[nom] = s.docs.map((d) => d.data());
          if (COLLECTIONS.every((c) => etat[c])) surDonnees({ ...etat });
        }, surErreur);
      }
    },
    ecrire: (nom, doc) => db.doc(`${nom}/${doc.id}`).set(doc),
    async lireFrais(nom, id) {
      const s = await db.doc(`${nom}/${id}`).get();
      return s.exists ? s.data() : null;
    },
    supprimer: (nom, id) => db.doc(`${nom}/${id}`).delete(),
    ecrireAudio: (id, octets) => db.doc(`audios/${id}`).set({ donnees: enBase64(octets) }),
    async lireAudio(id) {
      const s = await db.doc(`audios/${id}`).get();
      if (!s.exists) throw new Error('Le fichier audio est introuvable.');
      return depuisBase64(s.data().donnees);
    },
  };
}

const promesse = (requete) => new Promise((ok, ko) => {
  requete.onsuccess = () => ok(requete.result);
  requete.onerror = () => ko(requete.error);
});

async function stockageLocal() {
  const ouverture = indexedDB.open('orqelya-prototype', 1);
  ouverture.onupgradeneeded = () => {
    for (const nom of [...COLLECTIONS, 'audios']) ouverture.result.createObjectStore(nom, { keyPath: 'id' });
  };
  const base = await promesse(ouverture);
  const canal = new BroadcastChannel('orqelya-prototype'); // synchronise les onglets
  const table = (nom, mode = 'readonly') => base.transaction(nom, mode).objectStore(nom);
  let publier = () => {};
  const apres = async (operation) => { await promesse(operation); await publier(); canal.postMessage('maj'); };
  return {
    mode: 'local',
    observer(surDonnees, surErreur) {
      publier = async () => {
        const listes = await Promise.all(COLLECTIONS.map((c) => promesse(table(c).getAll())));
        surDonnees(Object.fromEntries(COLLECTIONS.map((c, i) => [c, listes[i]])));
      };
      canal.onmessage = () => publier().catch(surErreur);
      publier().catch(surErreur);
    },
    ecrire: (nom, doc) => apres(table(nom, 'readwrite').put(doc)),
    lireFrais: async (nom, id) => (await promesse(table(nom).get(id))) || null,
    supprimer: (nom, id) => apres(table(nom, 'readwrite').delete(id)),
    ecrireAudio: (id, octets) => promesse(table('audios', 'readwrite').put({ id, octets })),
    async lireAudio(id) {
      const a = await promesse(table('audios').get(id));
      if (!a) throw new Error('Le fichier audio est introuvable.');
      return a.octets;
    },
  };
}

/** Les opérations de la démonstration : les règles s'appliquent dans le navigateur, faute de serveur. */
function demonstration(brut) {
  const maintenant = () => new Date().toISOString();
  const relire = async (id) => { // un autre reviewer a pu décider entre-temps
    const frais = await brut.lireFrais('elements', id);
    if (!frais) throw new M.ErreurMetier('Cet enregistrement n\'existe plus.');
    return frais;
  };
  return {
    mode: brut.mode, octetsMax: OCTETS_MAX, observer: brut.observer, lireAudio: brut.lireAudio,
    async creerCampagne(champs) {
      const campagne = M.creerCampagne(champs, { id: crypto.randomUUID(), maintenant: maintenant() });
      await brut.ecrire('campagnes', campagne);
      return campagne.id;
    },
    donnerAccord: (campagne, contributeur) => brut.ecrire('accords', M.creerAccord(campagne, contributeur, maintenant())),
    async envoyer({ id, audio, ...reste }) {
      const element = M.creerElement({ ...reste, audio: { ...audio, octets: audio.taille } }, { id, maintenant: maintenant() });
      await brut.ecrireAudio(id, audio.octets);
      try { await brut.ecrire('elements', element); } catch (e) {
        await brut.supprimer('audios', id).catch(() => {});
        throw e;
      }
    },
    decider: async (id, choix) => brut.ecrire('elements', M.decider(await relire(id), choix, maintenant())),
    annuler: async (id) => brut.ecrire('elements', M.annulerDecision(await relire(id))),
    async effacerTout({ campagnes, accords, elements }) {
      for (const e of elements) { await brut.supprimer('audios', e.id); await brut.supprimer('elements', e.id); }
      for (const a of accords) await brut.supprimer('accords', a.id);
      for (const c of campagnes) await brut.supprimer('campagnes', c.id);
    },
  };
}

export async function ouvrirStockage() {
  if (document.querySelector('meta[name=orqelya-mode]')?.content === 'api') return (await import('./stockage-api.js')).ouvrirApi();
  if (window.claude?.use) {
    const db = await window.claude.use('db');
    if (!db) throw new Error('Les données partagées ne sont pas accessibles. Connectez-vous à Claude puis rouvrez cette page.');
    return demonstration(stockagePartage(db));
  }
  return demonstration(await stockageLocal());
}
