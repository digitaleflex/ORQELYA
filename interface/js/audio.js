// Micro, mesure du son et signal de test.
import { DUREE_MAX_MS } from './domaine.js';

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const microPossible = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

async function empreinte(octets) {
  const h = await crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

async function analyser(octets, repliMs) {
  const contexte = new AudioContext();
  try {
    if (contexte.state === 'suspended') await contexte.resume();
    const son = await contexte.decodeAudioData(octets.slice().buffer);
    const voie = son.getChannelData(0);
    const pas = Math.max(1, Math.floor(voie.length / 40));
    const cretes = Array.from({ length: 40 }, (_, i) => {
      let max = 0;
      for (let k = i * pas; k < Math.min(voie.length, (i + 1) * pas); k += 1) max = Math.max(max, Math.abs(voie[k]));
      return Math.round(max * 100) / 100;
    });
    return { cretes, dureeMs: son.duration * 1000 };
  } catch {
    return { cretes: [], dureeMs: repliMs }; // format non décodable ici : l'audio reste intact
  } finally {
    contexte.close();
  }
}

async function finaliser(octets, mime, source, repliMs) {
  return { octets, mime, source, taille: octets.length, sha256: await empreinte(octets), ...(await analyser(octets, repliMs)) };
}

/** Démarre l'enregistrement. `fini` donne l'audio, y compris après l'arrêt automatique. */
export async function enregistrer(surNiveau) {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, autoGainControl: true } });
  const couper = () => flux.getTracks().forEach((p) => p.stop());
  try {
    const mime = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const machine = new MediaRecorder(flux, { ...(mime && { mimeType: mime }), audioBitsPerSecond: 32000 });
    const contexte = new AudioContext();
    if (contexte.state === 'suspended') await contexte.resume();
    const mesure = contexte.createAnalyser();
    mesure.fftSize = 512;
    contexte.createMediaStreamSource(flux).connect(mesure);
    const tampon = new Float32Array(512);
    const morceaux = [];
    const debut = performance.now();
    const horloge = setInterval(() => {
      mesure.getFloatTimeDomainData(tampon);
      const ecoule = performance.now() - debut;
      surNiveau(Math.max(...tampon.map(Math.abs)), ecoule);
      if (ecoule >= DUREE_MAX_MS) arreter();
    }, 80);
    const arreter = () => { if (machine.state !== 'inactive') machine.stop(); };
    machine.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
    const fini = new Promise((ok, ko) => {
      const fermer = () => { clearInterval(horloge); contexte.close(); couper(); };
      machine.onerror = () => { fermer(); ko(new Error('L\'enregistrement a échoué.')); };
      machine.onstop = async () => {
        const duree = performance.now() - debut;
        fermer();
        try {
          if (!morceaux.length || morceaux.every((m) => !m.size)) {
            throw new Error("L'enregistrement est vide. Recommencez.");
          }
          const type = machine.mimeType || mime || 'audio/webm';
          ok(await finaliser(new Uint8Array(await new Blob(morceaux).arrayBuffer()), type, 'microphone', duree));
        } catch (e) { ko(e); }
      };
    });
    machine.start();
    return { arreter, fini };
  } catch (e) { couper(); throw e; }
}

/** Trois notes : sert à montrer le parcours sans micro. Ce n'est jamais présenté comme une voix. */
export function signalDeTest() {
  const taux = 8000;
  const n = taux * 2;
  const vue = new DataView(new ArrayBuffer(44 + n * 2));
  const mot = (o, s) => [...s].forEach((c, i) => vue.setUint8(o + i, c.charCodeAt(0)));
  mot(0, 'RIFF'); vue.setUint32(4, 36 + n * 2, true); mot(8, 'WAVEfmt '); vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true); vue.setUint16(22, 1, true); vue.setUint32(24, taux, true); vue.setUint32(28, taux * 2, true);
  vue.setUint16(32, 2, true); vue.setUint16(34, 16, true); mot(36, 'data'); vue.setUint32(40, n * 2, true);
  const base = 220 + Math.random() * 80;
  for (let i = 0; i < n; i += 1) {
    const t = i / taux;
    const note = [1, 1.25, 1.5][Math.min(2, Math.floor(t * 1.5))];
    const enveloppe = Math.abs(Math.sin(t * Math.PI * 1.5)) * 0.5;
    vue.setInt16(44 + i * 2, Math.sin(2 * Math.PI * base * note * t) * enveloppe * 32000, true);
  }
  return finaliser(new Uint8Array(vue.buffer), 'audio/wav', 'synthetique', 2000);
}
