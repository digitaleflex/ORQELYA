// Vue d'ensemble du responsable.
import * as M from './domaine.js';
import { attente, aucune, barre, carte, deCampagne, h, icone, joursDepuis, legende, montant, nombre, nouvelle, pluriel, tete } from './dom.js';

export function apercu({ donnees, moi }) {
  if (!donnees.campagnes.length) return aucune();
  const n = M.compter(donnees.elements);
  const dues = M.aPayer(donnees.sommesDues);
  const attendent = donnees.elements.filter((e) => e.statut === 'envoye' && !e.retireLe).map((e) => e.creeLe).sort();
  const jours = Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    return { nom: date.toLocaleDateString('fr-FR', { weekday: 'short' }), combien: donnees.elements.filter((e) => joursDepuis(e.creeLe) === 6 - i).length };
  });
  const max = Math.max(1, ...jours.map((j) => j.combien));
  const total = jours.reduce((t, j) => t + j.combien, 0);
  return [tete(`Bonjour ${moi.nom}`, nouvelle()),
    h('div', { className: 'grille deux' },
      h('a', { className: 'bloc f-mangue', href: '#sommes' }, h('p', { className: 'fort' }, 'À payer aux contributeurs', icone('fleche')), montant(M.totalDe(dues)), h('p', {}, `${pluriel(dues.length, 'personne')}, ${n.accepte} voix acceptée${n.accepte > 1 ? 's' : ''}`)),
      h('a', { className: 'bloc f-soleil', href: '#campagnes' }, h('p', { className: 'fort' }, 'En attente de vérification', icone('fleche')), montant(n.envoye, 'voix'), h('p', {}, attendent.length ? `La plus ancienne attend depuis ${attente(attendent[0])}.` : 'Tout est vérifié.')),
      carte('Campagnes en cours', h('div', { className: 'avancees' }, [...donnees.campagnes].reverse().slice(0, 6).map((c) => { const k = M.compter(deCampagne(donnees, c)); return h('a', { href: `#campagnes/${c.id}` }, h('span', {}, h('b', {}, c.titre), h('small', {}, `${k.accepte + k.envoye + k.rejete + k.a_corriger} voix`)), barre(k)); })), legende(n)),
      carte(`${nombre(total)} voix reçue${total > 1 ? 's' : ''} en sept jours`, h('div', { className: 'jours', role: 'img', 'aria-label': jours.map((j) => `${j.nom} ${j.combien}`).join(', ') },
        jours.map((j) => h('div', { className: j.combien === max && total ? 'fort' : '' }, h('b', {}, String(j.combien)), h('i', { style: `height:${Math.max(3, (j.combien / max) * 100)}%` }), h('small', {}, j.nom))))))];
}
