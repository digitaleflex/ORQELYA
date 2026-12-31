// Outils d'affichage communs à toutes les vues.
export const $ = (id) => document.getElementById(id);

/** Crée un élément. Les textes passent toujours par textContent, jamais par du HTML. */
export function h(balise, props = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, v] of Object.entries(props)) {
    if (cle === 'clic') el.addEventListener('click', v);
    else if (cle in el && cle !== 'list') el[cle] = v;
    else el.setAttribute(cle, v);
  }
  el.append(...enfants.flat().filter((e) => e !== null && e !== undefined && e !== false));
  return el;
}

const TRACES = {
  micro: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  stop: 'M7 7h10v10H7z', lire: 'M8 5.5v13l10.5-6.5z', pause: 'M8 6h2.5v12H8zM13.5 6H16v12h-2.5z',
  oui: 'M5 12.5l4.5 4.5L19 7.5', non: 'M6.5 6.5l11 11M17.5 6.5l-11 11', plus: 'M12 5v14M5 12h14',
  export: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14', refaire: 'M4 5v5h5M4.5 10a8 8 0 1 1-.5 4', horloge: 'M12 7.5V12l3 2M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z',
  equipe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
  alerte: 'M12 8.5v4.5M12 16.5v.1M12 3.5 2.5 20h19z',
};
export function icone(nom) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const trace = document.createElementNS(ns, 'path');
  trace.setAttribute('d', TRACES[nom]);
  svg.append(trace);
  return svg;
}

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
