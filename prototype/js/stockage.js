// Deux stockages derrière la même interface :
//  - « partage » : la base de données de la page publiée sur Claude, commune à tous les appareils ;
//  - « local »   : IndexedDB, dans ce navigateur seulement.
const COLLECTIONS = ['campagnes', 'accords', 'elements'];

const enBase64 = (octets) => {
  let s = '';
  for (let i = 0; i < octets.length; i += 8192) s += String.fromCharCode(...octets.subarray(i, i + 8192));
  return btoa(s);
};
const depuisBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Un document de la base partagée est limité à 256 Kio, et le base64 ajoute un tiers.
export const OCTETS_MAX = 180000;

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

export async function ouvrirStockage() {
  if (window.claude?.use) {
    const db = await window.claude.use('db');
    if (!db) throw new Error('Les données partagées ne sont pas accessibles. Connectez-vous à Claude puis rouvrez cette page.');
    return stockagePartage(db);
  }
  return stockageLocal();
}
