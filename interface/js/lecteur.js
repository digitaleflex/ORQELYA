// Lecture d'un enregistrement : un bouton, une onde qui se remplit et la durée.
import { essayer, h, icone, secondes } from './dom.js';

const son = new Audio();
let lecture = null; // { cle, dureeMs, surFin }
let adresse = null;
export const hauteur = (niveau) => `${Math.max(6, Math.min(100, niveau ** 0.55 * 105))}%`;
export const onde = (cretes, props = {}) => h('div', { className: 'onde', 'aria-hidden': 'true', ...props },
  (cretes?.length ? cretes : Array(40).fill(0.02)).map((c) => h('i', { style: `height:${hauteur(c)}` })));

export function peindre() {
  for (const zone of document.querySelectorAll('.lecteur')) {
    const active = lecture?.cle === zone.dataset.cle;
    const enCours = active && !son.paused;
    const bouton = zone.querySelector('button');
    if (bouton.dataset.etat !== String(enCours)) {
      bouton.dataset.etat = String(enCours);
      bouton.replaceChildren(icone(enCours ? 'pause' : 'lire'));
      bouton.setAttribute('aria-label', enCours ? 'Mettre en pause' : 'Écouter l\'enregistrement');
    }
    const part = active ? (son.currentTime * 1000) / lecture.dureeMs : zone.dataset.entendu ? 1 : 0;
    [...zone.querySelectorAll('.onde i')].forEach((b, i, t) => b.classList.toggle('lu', i / t.length < part));
  }
  if (lecture && !son.paused) requestAnimationFrame(peindre);
}
export function arreterLecture() { son.pause(); lecture = null; }
son.addEventListener('play', peindre);
son.addEventListener('pause', peindre);
son.addEventListener('ended', () => { const fin = lecture?.surFin; lecture = null; peindre(); fin?.(); });

/** `lireOctets` n'est appelé qu'au premier appui. */
export function lecteur({ cle, id, cretes, dureeMs, mime, lireOctets, surFin, entendu = false, bloque = false }) {
  const basculer = () => essayer(async () => {
    if (lecture?.cle === cle) { if (son.paused) await son.play(); else son.pause(); return; }
    const octets = await lireOctets();
    if (adresse) URL.revokeObjectURL(adresse);
    adresse = URL.createObjectURL(new Blob([octets], { type: mime }));
    lecture = { cle, dureeMs, surFin };
    son.src = adresse;
    await son.play();
  });
  const zone = h('div', { className: 'lecteur' }, h('button', { id, type: 'button', disabled: bloque, clic: basculer }), onde(cretes), h('time', {}, secondes(dureeMs)));
  zone.dataset.cle = cle;
  if (entendu) zone.dataset.entendu = '1';
  return zone;
}
