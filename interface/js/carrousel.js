// Une suite d'éléments du même genre : glissée de côté sur téléphone, posée en entier sur ordinateur (style.css).
import { h, icone } from './dom.js';

export const defilement = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** Renvoie l'en-tête, avec son titre et ses deux flèches, puis la liste des vues. */
export function carrousel(titre, texte, vues, balise = 'ul') {
  const liste = h(balise, { className: 'carrousel', 'aria-label': titre }, vues);
  let visee = null; // arrêt demandé, tant que le défilement n'est pas fini : deux appuis rapides avancent de deux vues
  let fin;
  // Plusieurs vues tiennent parfois à l'écran : les dernières partagent alors le même arrêt.
  const arrets = () => [...new Set(vues.map((v) => Math.min(v.offsetLeft - vues[0].offsetLeft, liste.scrollWidth - liste.clientWidth)))];
  const ici = (positions) => visee ?? positions.reduce((proche, p, n) => (Math.abs(p - liste.scrollLeft) < Math.abs(positions[proche] - liste.scrollLeft) ? n : proche), 0);
  // aria-disabled plutôt que disabled : au bout, la flèche garde le focus du clavier.
  const fleche = (sens, nom, dessin) => h('button', { type: 'button', 'aria-label': nom, clic: () => avancer(sens) }, icone(dessin));
  const avant = fleche(-1, 'Précédent', 'retour');
  const apres = fleche(1, 'Suivant', 'fleche');
  const fleches = h('div', { className: 'fleches' }, avant, apres);
  const montrer = () => {
    const positions = arrets();
    const n = ici(positions);
    avant.setAttribute('aria-disabled', n === 0);
    apres.setAttribute('aria-disabled', n === positions.length - 1);
    fleches.hidden = positions.length < 2;
    liste.tabIndex = positions.length < 2 ? -1 : 0; // rien à faire défiler : pas d'arrêt au clavier
  };
  const attendreLaFin = () => { clearTimeout(fin); fin = setTimeout(() => { visee = null; montrer(); }, 150); };
  const avancer = (sens) => {
    const positions = arrets();
    visee = Math.max(0, Math.min(positions.length - 1, ici(positions) + sens));
    liste.scrollTo({ left: positions[visee], behavior: defilement() });
    montrer();
    attendreLaFin();
  };
  liste.addEventListener('scroll', () => { montrer(); attendreLaFin(); }, { passive: true });
  liste.addEventListener('keydown', (ev) => {
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (sens && ev.target === liste) { ev.preventDefault(); avancer(sens); }
  });
  new ResizeObserver(montrer).observe(liste);
  return [h('div', { className: 'presentation' }, h('div', {}, h('h2', {}, titre), fleches), texte && h('p', {}, texte)), liste];
}
