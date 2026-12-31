// Faux serveur SMTP pour les tests (#25) : il accepte les messages et les garde en mémoire.
import { createServer, type AddressInfo, type Socket } from 'node:net';

export type CourrielRecu = { de: string; a: string[]; brut: string };
export type FauxSmtp = {
  url: string;
  messages: CourrielRecu[];
  attendre(n?: number, delaiMs?: number): Promise<CourrielRecu[]>;
  vider(): void;
  fermer(): Promise<void>;
};

/** Décode le corps texte d'un message envoyé par Nodemailer (quoted-printable ou base64). */
export function corpsLisible(brut: string): string {
  const separateur = brut.includes('\r\n\r\n') ? '\r\n\r\n' : '\n\n';
  const i = brut.indexOf(separateur);
  const entetes = i >= 0 ? brut.slice(0, i) : '';
  const corps = i >= 0 ? brut.slice(i + separateur.length) : brut;
  const encodage = /content-transfer-encoding:\s*([^\s;]+)/i.exec(entetes)?.[1]?.toLowerCase();
  if (encodage === 'base64') return Buffer.from(corps.replace(/\s+/g, ''), 'base64').toString('utf8');
  if (encodage === 'quoted-printable') {
    const octets: number[] = [];
    for (let j = 0; j < corps.length; j += 1) {
      if (corps[j] === '=') {
        const suite = corps.slice(j + 1, j + 3);
        if (corps.slice(j + 1, j + 3) === '\r\n') { j += 2; continue; }
        if (corps[j + 1] === '\n') { j += 1; continue; }
        if (/^[0-9A-Fa-f]{2}$/.test(suite)) { octets.push(parseInt(suite, 16)); j += 2; continue; }
      }
      octets.push(corps.charCodeAt(j) & 0xff);
    }
    return Buffer.from(octets).toString('utf8');
  }
  return corps;
}

export function sujetDuCourriel(brut: string): string {
  const ligne = (/^subject:\s*(.*(?:\r?\n[ \t]+.*)*)/mi.exec(brut)?.[1] || '')
    .replace(/\r?\n[ \t]+/g, '').trim();
  return ligne.replace(/=\?utf-?8\?([bq])\?([^?]*)\?=/gi, (_tout, genre: string, valeur: string) => {
    if (genre.toLowerCase() === 'b') return Buffer.from(valeur, 'base64').toString('utf8');
    const octets: number[] = [];
    for (let i = 0; i < valeur.length; i += 1) {
      if (valeur[i] === '_') { octets.push(0x20); continue; }
      if (valeur[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(valeur.slice(i + 1, i + 3))) {
        octets.push(parseInt(valeur.slice(i + 1, i + 3), 16)); i += 2; continue;
      }
      octets.push(valeur.charCodeAt(i) & 0xff);
    }
    return Buffer.from(octets).toString('utf8');
  });
}

export async function demarrerFauxSmtp(identifiants?: { utilisateur: string; motDePasse: string }): Promise<FauxSmtp> {
  const messages: CourrielRecu[] = [];
  const sockets = new Set<Socket>();
  const serveur = createServer((socket) => {
    sockets.add(socket);
    socket.setEncoding('utf8');
    let tampon = '';
    let enDonnees = false;
    let lignes: string[] = [];
    let de = '';
    let a: string[] = [];
    let authentifie = !identifiants;
    let etapeAuth: 'plain' | 'login-utilisateur' | 'login-mot-de-passe' | null = null;
    let utilisateurLogin = '';
    const ecrire = (texte: string) => socket.write(`${texte}\r\n`);
    const adresse = (ligne: string) => /<([^>]*)>/.exec(ligne)?.[1] || ligne.replace(/^[^:]*:\s*/, '').trim();
    const motDePasseOk = (utilisateur: string, motDePasse: string) => !identifiants
      || (utilisateur === identifiants.utilisateur && motDePasse === identifiants.motDePasse);
    const repondreAuth = (utilisateur: string, motDePasse: string) => {
      if (motDePasseOk(utilisateur, motDePasse)) { authentifie = true; ecrire('235 2.7.0 Authentication successful'); }
      else { ecrire('535 5.7.8 Authentication credentials invalid'); socket.end(); }
    };

    ecrire('220 localhost ESMTP faux-serveur');
    socket.on('data', (morceau: string) => {
      tampon += morceau;
      for (;;) {
        const fin = tampon.indexOf('\n');
        if (fin < 0) break;
        const ligne = tampon.slice(0, fin).replace(/\r$/, '');
        tampon = tampon.slice(fin + 1);
        if (enDonnees) {
          if (ligne === '.') {
            messages.push({ de, a: [...a], brut: lignes.join('\r\n') });
            enDonnees = false; lignes = []; de = ''; a = [];
            ecrire('250 2.0.0 Message accepté');
          } else {
            lignes.push(ligne.startsWith('..') ? ligne.slice(1) : ligne);
          }
          continue;
        }
        if (etapeAuth === 'plain') { etapeAuth = null; const [u = '', p = ''] = Buffer.from(ligne, 'base64').toString('utf8').split('\0').slice(1); repondreAuth(u, p); continue; }
        if (etapeAuth === 'login-utilisateur') { etapeAuth = 'login-mot-de-passe'; socket.write('334 UGFzc3dvcmQ6\r\n'); continue; }
        if (etapeAuth === 'login-mot-de-passe') { etapeAuth = null; repondreAuth(Buffer.from(utilisateurLogin, 'base64').toString('utf8'), Buffer.from(ligne, 'base64').toString('utf8')); continue; }
        const [commande, ...reste] = ligne.split(' ');
        const argument = reste.join(' ');
        const cmd = commande.toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') {
          ecrire('250-localhost');
          if (identifiants) ecrire('250-AUTH PLAIN LOGIN');
          ecrire('250-8BITMIME');
          ecrire('250 OK');
        } else if (cmd === 'AUTH') {
          const [genre = '', premier = ''] = argument.split(' ');
          const g = genre.toUpperCase();
          if (g === 'PLAIN') {
            if (premier) {
              const [, u = '', p = ''] = Buffer.from(premier, 'base64').toString('utf8').split('\0');
              repondreAuth(u, p);
            } else { etapeAuth = 'plain'; ecrire('334 '); }
          } else if (g === 'LOGIN') {
            if (premier) {
              utilisateurLogin = premier;
              etapeAuth = 'login-mot-de-passe'; ecrire('334 UGFzc3dvcmQ6');
            } else { etapeAuth = 'login-utilisateur'; ecrire('334 VXNlcm5hbWU6'); }
          } else ecrire('504 5.5.4 Méthode d\'authentification inconnue');
        } else if (cmd === 'MAIL') {
          if (!authentifie) { ecrire('530 5.7.0 Authentification requise'); continue; }
          de = adresse(argument); ecrire('250 2.1.0 Expéditeur accepté');
        } else if (cmd === 'RCPT') {
          a.push(adresse(argument)); ecrire('250 2.1.5 Destinataire accepté');
        } else if (cmd === 'DATA') {
          enDonnees = true; lignes = []; ecrire('354 End data with <CR><LF>.<CR><LF>');
        } else if (cmd === 'RSET' || cmd === 'NOOP') {
          ecrire('250 OK');
        } else if (cmd === 'QUIT') {
          ecrire('221 Bye'); socket.end();
        } else {
          ecrire('250 OK');
        }
      }
    });
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => sockets.delete(socket));
  });

  await new Promise<void>((ok) => { serveur.listen(0, '127.0.0.1', ok); });
  const port = (serveur.address() as AddressInfo).port;
  return {
    url: `smtp://${identifiants ? `${encodeURIComponent(identifiants.utilisateur)}:${encodeURIComponent(identifiants.motDePasse)}@` : ''}127.0.0.1:${port}`,
    messages,
    attendre: async (n = 1, delaiMs = 5000) => {
      const debut = Date.now();
      while (messages.length < n) {
        if (Date.now() - debut > delaiMs) throw new Error(`Courriel non reçu (${messages.length}/${n}).`);
        await new Promise((ok) => { setTimeout(ok, 20); });
      }
      return messages;
    },
    vider: () => { messages.length = 0; },
    fermer: () => new Promise<void>((ok) => { for (const s of sockets) s.destroy(); serveur.close(() => ok()); }),
  };
}
