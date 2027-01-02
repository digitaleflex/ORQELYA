// Outils d'affichage communs à toutes les pages.
export const $ = (id) => document.getElementById(id);

/** Crée un élément. Les textes passent toujours par textContent, jamais par du HTML. */
export function h(balise, props = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (cle === 'clic') el.addEventListener('click', v);
    else if (cle in el && cle !== 'list') el[cle] = v;
    else el.setAttribute(cle, v);
  }
  el.append(...enfants.flat(3).filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

// ---------- Textes ----------
export const nombre = (n) => n.toLocaleString('fr-FR');
export const fcfa = (n) => `${nombre(n)} FCFA`;
export const secondes = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
export const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 && !/[sxz]$/.test(mot) ? 's' : ''}`;
export const jour = (date) => new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const minuit = (d) => new Date(d).setHours(0, 0, 0, 0);
export const joursDepuis = (date) => Math.round((minuit(Date.now()) - minuit(date)) / 86400000);
/** « Il y a 5 min », « hier », « 28 décembre ». */
export function quand(date) {
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return 'à l\'instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const jours = joursDepuis(date);
  if (jours <= 0) return `il y a ${Math.floor(minutes / 60)} h`;
  return jours === 1 ? 'hier' : `le ${jour(date)}`;
}
/** Le même texte, en début de cellule. */
export const Quand = (date) => { const t = quand(date); return t[0].toUpperCase() + t.slice(1); };
export function attente(date) {
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(date)) / 60000));
  if (minutes < 60) return pluriel(minutes, 'minute');
  return minutes < 1440 ? pluriel(Math.floor(minutes / 60), 'heure') : pluriel(Math.floor(minutes / 1440), 'jour');
}

// ---------- Dessins ----------
const SVG = 'http://www.w3.org/2000/svg';
function svg(balise, attributs, ...enfants) {
  const el = document.createElementNS(SVG, balise);
  for (const [k, v] of Object.entries(attributs)) el.setAttribute(k, v);
  el.append(...enfants);
  return el;
}
const TRACES = {
  voix: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', grille: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', liste: 'M4 7h16M4 12h16M4 17h10',
  onde: 'M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4', somme: 'M4 7.5h16v11H4zM4 11h16M15 15h2', pers: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  equipe: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 5.5',
  casque: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5.5A1.5 1.5 0 0 1 4 18.5zM20 14h-3v6h1.5a1.5 1.5 0 0 0 1.5-1.5z', plus: 'M12 5v14M5 12h14', fleche: 'M5 12h14M13 6l6 6-6 6', retour: 'M19 12H5M11 6l-6 6 6 6',
  oui: 'M5 12.5l4.5 4.5L19 7.5', non: 'M6 6l12 12M18 6 6 18', refaire: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5', export: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  horloge: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2', alerte: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.3', copie: 'M9 9h11v11H9zM15 9V4H4v11h5',
  cadenas: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', sortir: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
};
const PLEINS = { lire: 'M7 4.5v15l13-7.5z', pause: 'M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z', stop: 'M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z' };
export const icone = (nom) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: PLEINS[nom] ? 'ic pleine' : 'ic' }, svg('path', { d: PLEINS[nom] || TRACES[nom] }));

const [N, B, V, F, C, S, H] = ['#0E1230', '#fff', '#2340F0', '#1427A8', '#DCE5FF', '#FFC93C', '#FF9EC4'];
const O = '#FF8A1F';
// Une onde de voix découpée dans du tissu : [amplitude, forme, couleur, couleur intérieure]
const MOTIFS = {
  logo: [[0.45, 4, V], [1, 0, N], [0.7, 1, O], [0.45, 4, N]],
  logoClair: [[0.45, 4, S], [1, 0, B], [0.7, 1, O], [0.45, 4, B]],
  hero: [[0.2, 4, S], [0.42, 1, B, V], [0.7, 0, O, N], [0.5, 3, C], [0.92, 5, B, H], [0.62, 2, S, N], [1, 0, H, V], [0.74, 4, B, O], [0.46, 1, O, N], [0.86, 5, S, B], [0.58, 3, B, N], [0.96, 1, C, V], [0.66, 0, O, S], [0.36, 2, H, N], [0.78, 4, S, B], [0.5, 5, B, O], [0.28, 1, C, V], [0.14, 4, O]],
  voix: [[0.24, 4, N], [0.6, 0, B, N], [0.85, 5, N, B], [0.5, 1, B, N], [1, 0, N, B], [0.7, 2, B, N], [0.9, 5, B, N], [0.45, 0, N], [0.24, 4, B]],
  soleil: [[0.3, 4, N], [0.7, 5, V, N], [1, 1, B, V], [0.6, 3, N], [0.85, 0, V, S], [0.4, 2, B, N]],
  hibiscus: [[0.5, 1, V, B], [0.9, 0, B, O], [0.6, 4, V, B], [1, 5, N, V], [0.7, 2, B, N], [0.35, 4, V]],
  ciel: [[0.4, 2, B, N], [0.8, 4, V, B], [0.55, 5, B, V], [1, 0, N, S], [0.65, 1, S, N], [0.3, 4, B]],
  cobalt: [[0.35, 4, S], [0.75, 5, B, O], [1, 1, O, N], [0.6, 3, C], [0.85, 0, H, V], [0.4, 2, S, N]],
  merci: [[0.3, 4, N], [0.7, 5, V, N], [1, 1, B, V], [0.6, 3, N], [0.85, 0, V, S], [0.4, 2, B, N], [0.5, 1, V, B], [0.9, 0, B, O], [0.5, 4, V, B], [1, 5, N, V], [0.7, 2, B, N], [0.3, 4, V]],
};
MOTIFS.gains = [...MOTIFS.cobalt, ...MOTIFS.cobalt.slice(0, 4)];
export function motif(nom, hauteur = 300) {
  const large = nom.startsWith('logo') ? 20 : nom === 'voix' ? 40 : 60;
  const h0 = nom.startsWith('logo') ? 72 : hauteur;
  const ecart = large / 5 + (nom.startsWith('logo') ? 1 : 0);
  const r = large / 2;
  const cy = h0 / 2;
  const plein = (d, fill) => svg('path', { d, fill });
  const rond = (cx, y, rayon, fill) => svg('circle', { cx, cy: y, r: rayon, fill });
  const formes = MOTIFS[nom].map(([a, forme, c, i], n) => {
    const x = n * (large + ecart);
    const cx = x + r;
    const m = Math.max(a * h0, large) / 2;
    const [haut, bas] = [cy - m, cy + m];
    if (forme === 0) return [svg('rect', { x, y: haut, width: large, height: 2 * m, rx: r, fill: c }), ...(i ? [rond(cx, cy, r * 0.45, i)] : [])];
    if (forme === 1) {
      const oeil = (k) => `M${cx} ${cy - m * k}Q${cx + large * k} ${cy} ${cx} ${cy + m * k}Q${cx - large * k} ${cy} ${cx} ${cy - m * k}z`;
      return [plein(oeil(1), c), ...(i ? [plein(oeil(0.45), i)] : [])];
    }
    if (forme === 2) return [plein(`M${cx} ${haut}L${x + large} ${cy}L${cx} ${bas}L${x} ${cy}z`, c), ...(i ? [rond(cx, cy, r * 0.35, i)] : [])];
    if (forme === 3) return [plein(`M${x} ${haut}H${x + large}L${cx} ${cy}zM${x} ${bas}H${x + large}L${cx} ${cy}z`, c), ...(i ? [rond(cx, cy, r * 0.4, i)] : [])];
    if (forme === 4) {
      const combien = Math.max(1, Math.floor((2 * m) / large));
      return Array.from({ length: combien }, (_, j) => rond(cx, cy + (j - (combien - 1) / 2) * large, r, i && j % 2 ? i : c));
    }
    const q = m - 4;
    return [plein(`M${x} ${cy - 4}V${cy - 4 - q + r}a${r} ${r} 0 0 1 ${large} 0V${cy - 4}z`, c), plein(`M${x} ${cy + 4}V${cy + 4 + q - r}a${r} ${r} 0 0 0 ${large} 0V${cy + 4}z`, i || c)];
  });
  return svg('svg', { viewBox: `0 0 ${MOTIFS[nom].length * (large + ecart) - ecart} ${h0}`, 'aria-hidden': 'true', class: 'motif' }, ...formes.map((f) => svg('g', {}, ...f)));
}
const COULEURS = ['soleil', 'hibiscus', 'ciel', 'mangue'];
/** Chaque campagne garde sa couleur, selon son ordre de création. */
export const couleurDe = (campagnes, id) => COULEURS[Math.max(0, campagnes.findIndex((c) => c.id === id)) % 3];

// ---------- Composants ----------
export const logo = (clair = false) => h('a', { className: 'logo', href: '#', 'aria-label': 'ORQELYA, accueil' }, motif(clair ? 'logoClair' : 'logo'), 'ORQELYA');
/** Un lien si `href` est donné, sinon un bouton. */
export function bouton(texte, { href, genre = '', i, apres, ...props } = {}) {
  return h(href ? 'a' : 'button', { className: `bouton ${genre}`, ...(href ? { href } : { type: 'button' }), ...props }, i && icone(i), texte, apres && icone(apres));
}
export const fon = (campagne, texte, props = {}) => h('span', { lang: campagne?.langue === 'fon' ? 'fon' : '', ...props }, texte);
export const carte = (titre, ...contenu) => h('section', { className: 'carte' }, titre && h('h2', {}, titre), ...contenu);
export function avatar(nom) {
  const somme = [...nom].reduce((t, l) => t + l.codePointAt(0), 0);
  return h('span', { className: `avatar f-${COULEURS[somme % 4]}`, 'aria-hidden': 'true' }, ([...nom.trim()][0] || '?').toUpperCase());
}
const PASTILLES = { accepte: ['Acceptée', 'oui'], refaire: ['À refaire', 'refaire'], a_corriger: ['À corriger', 'refaire'], rejete: ['Rejetée', 'non'], envoye: ['En vérification', 'horloge'], recours: ['En recours', 'horloge'], prudence: ['', 'alerte'] };
export const pastille = (genre, texte) => h('span', { className: `pastille p-${genre}` }, icone(PASTILLES[genre][1]), texte || PASTILLES[genre][0]);
export const champ = (id, libelle, { aide, suffixe, zone, ...props } = {}) => {
  const entree = h(zone ? 'textarea' : 'input', { id, ...(aide && { 'aria-describedby': `${id}-aide` }), ...props });
  return h('div', { className: 'champ' }, h('label', { htmlFor: id }, libelle), suffixe ? h('span', { className: 'suffixe' }, entree, h('i', {}, suffixe)) : entree, aide && h('small', { id: `${id}-aide` }, aide));
};
export const alerte = (texte = '', id = 'erreur') => h('p', { className: 'erreur', id, role: 'alert', hidden: !texte }, icone('alerte'), h('span', {}, texte));
export function montrerErreur(texte, id = 'erreur') { const z = $(id); if (z) { z.querySelector('span').textContent = texte; z.hidden = !texte; } }

/** Acceptées, à vérifier, à corriger, rejetées. */
export const barre = (n) => h('div', { className: 'barre', role: 'img', 'aria-label': `${n.accepte} acceptées, ${n.envoye} à vérifier, ${n.a_corriger || 0} à corriger, ${n.rejete} rejetées` },
  ['accepte', 'envoye', 'a_corriger', 'rejete'].filter((s) => n[s]).map((s) => h('i', { className: `s-${s}`, style: `flex-grow:${n[s]}` })));
export const legende = (n) => h('div', { className: 'legende' }, [['accepte', 'acceptée'], ['envoye', 'à vérifier'], ['a_corriger', 'à corriger'], ['rejete', 'rejetée']]
  .map(([s, nom]) => h('span', {}, h('i', { className: `s-${s}` }), h('b', {}, nombre(n[s] || 0)), !['envoye', 'a_corriger'].includes(s) && n[s] > 1 ? `${nom}s` : nom)));
export const pointsPhrases = (total, faites) => h('div', { className: 'etapes', role: 'img', 'aria-label': `${faites} phrases envoyées sur ${total}` },
  Array.from({ length: Math.min(total, 30) }, (_, i) => h('i', { className: i < Math.round((faites / total) * Math.min(total, 30)) ? 'faite' : '' })));
export const tableau = (colonnes, lignes, props = {}) => h('table', props, h('thead', {}, h('tr', {}, colonnes.map((c) => h('th', { scope: 'col', className: c.classe || '' }, c.titre ?? c)))),
  h('tbody', {}, lignes));
/** Page pleine couleur : vide, introuvable, hors ligne. */
export const affiche = (couleur, dessin, titre, texte, ...actions) => h('section', { className: `affiche f-${couleur}` }, motif(dessin), h('h1', {}, titre), h('p', {}, texte), h('div', { className: 'rang' }, actions));

// ---------- Pages du responsable ----------
export const nouvelle = () => bouton('Nouvelle campagne', { href: '#campagnes/nouvelle', genre: 'encre', i: 'plus', id: 'ouvrir' });
export const tete = (titre, ...actions) => h('div', { className: 'tete' }, h('h1', {}, titre), h('div', { className: 'rang' }, actions));
export const aucune = () => affiche('soleil', 'soleil', 'Lancez votre première campagne', 'Écrivez les phrases à lire et fixez un prix. Les contributeurs font le reste depuis leur téléphone.', bouton('Créer une campagne', { href: '#campagnes/nouvelle', genre: 'encre grand', i: 'plus', id: 'ouvrir' }));
export const deCampagne = (d, c) => d.elements.filter((e) => e.campagneId === c.id);
export const montant = (n, unite = 'FCFA') => h('p', { className: 'montant' }, nombre(n), h('small', {}, unite));

// ---------- Messages ----------
let minuterie;
export function dire(texte, action) {
  $('messageTexte').textContent = texte;
  $('messageAction').hidden = !action;
  $('messageAction').textContent = action?.libelle || '';
  $('messageAction').onclick = action ? () => { $('message').hidden = true; action.faire(); } : null;
  $('message').hidden = false;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { $('message').hidden = true; }, 6000);
}
/** Lance une action et montre l'erreur au lieu de la cacher. */
export async function essayer(action) {
  try { await action(); } catch (e) { console.error(e); dire(e?.message || 'L\'action a échoué. Réessayez.'); }
}
export const memoire = {
  lire(cle) { try { return JSON.parse(localStorage.getItem(`orqelya.${cle}`)); } catch { return null; } },
  garder(cle, v) { try { localStorage.setItem(`orqelya.${cle}`, JSON.stringify(v)); } catch { /* navigation privée */ } },
};
