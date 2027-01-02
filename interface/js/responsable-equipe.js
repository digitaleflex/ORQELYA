// Équipe et historique.
import * as M from './domaine.js';
import { $, avatar, bouton, carte, champ, dire, essayer, h, icone, jour, pluriel, Quand, tableau, tete } from './dom.js';

// ---------- Historique ----------
export function historique({ donnees }) {
  const evenements = donnees.audit || [];
  return [tete('Historique'),
    evenements.length
      ? carte(`${pluriel(evenements.length, 'action')} enregistrée${evenements.length > 1 ? 's' : ''}`,
        h('p', { className: 'doux' }, 'Invitations, comptes, accords, campagnes, décisions et exports.'),
        h('ul', { className: 'lignes', id: 'historiqueActions' }, evenements.map((a) => {
          const detail = M.resumeAudit(a);
          return h('li', {},
            h('span', { className: 'txt' },
              h('b', {}, M.libelleActionAudit(a.action)),
              detail && h('small', {}, detail),
              h('small', {}, `${a.acteurNom || 'Système'} · ${Quand(a.le)} · ${a.resultat === 'refus' ? 'Refusé' : 'Succès'}`)));
        })))
      : carte('Aucune action enregistrée', h('p', { className: 'doux' }, 'Les actions sensibles apparaîtront ici dès qu\'elles auront lieu.'))];
}

// ---------- Équipe ----------
const ROLES = { reviewer: 'Reviewer', contributeur: 'Contributeur', responsable: 'Responsable' };
const PLACES = 100; // un lien de contributeur se partage dans un groupe
let role = 'contributeur';
let secret = null; // lien ou mot de passe à transmettre, affiché une fois
let gere = null; // compte dont les actions sont ouvertes
let confirme = false;
const lienDe = (code) => `${location.origin}/#invitation=${code}`;
async function copier(texte) { try { await navigator.clipboard.writeText(texte); dire('Copié.'); } catch { dire('La copie a échoué. Sélectionnez le texte à la main.'); } }

export function quitterEquipe() { secret = null; gere = null; confirme = false; }
export function equipe({ donnees, moi, api, actualiser, reglages }) {
  const { membres, invitations } = donnees;
  const agir = (action) => (ev) => essayer(async () => { const b = ev.currentTarget; b.disabled = true; try { await action(); } finally { b.disabled = false; } });
  const actions = (m) => {
    const choixRole = h('select', { id: `role-membre-${m.id}`, 'aria-label': `Nouveau rôle de ${m.nom}` },
      Object.entries(ROLES).filter(([k]) => k !== m.role).map(([k, nom]) => h('option', { value: k }, nom)));
    return h('div', { className: 'rang actions' }, m.role !== 'responsable' && bouton('Nouveau mot de passe', {
      genre: 'texte', clic: agir(async () => { secret = { titre: `Nouveau mot de passe de ${m.nom}, affiché une seule fois`, texte: await api.nouveauMotDePasse(m.id) }; gere = null; actualiser(); scrollTo(0, 0); }),
    }), choixRole, bouton('Changer le rôle', {
      genre: 'texte', id: `changer-role-${m.id}`, clic: agir(async () => { await api.changerRole(m.id, choixRole.value); dire(`Le rôle de ${m.nom} est maintenant ${ROLES[choixRole.value].toLowerCase()}.`); actualiser(); }),
    }), bouton(confirme ? 'Confirmer la désactivation' : 'Désactiver', { genre: 'texte danger', id: `desactiver-${m.id}`, clic: agir(async () => { if (!confirme) { confirme = true; actualiser(); return; } confirme = false; gere = null; await api.desactiver(m.id); dire(`Le compte de ${m.nom} est désactivé.`); actualiser(); }) }));
  };
  return [h('h1', {}, 'Équipe'),
    donnees.conserverVoix && !donnees.copieDeSecours && h('p', { className: 'avis' }, icone('alerte'), h('span', {}, 'Les voix n\'ont pas de copie de secours hors du serveur. Réglez-la avant une vraie collecte.')),
    h('section', { className: 'inviter f-hibiscus' },
      h('div', {},
        h('h2', {}, 'Inviter quelqu\'un'),
        h('fieldset', {}, h('legend', {}, 'Rôle'), Object.entries(ROLES).map(([k, nom]) => h('label', {}, h('input', { type: 'radio', name: 'role', id: `role-${k}`, value: k, checked: k === role, onchange: () => { role = k; secret = null; actualiser(); } }), nom))),
        h('p', {}, role === 'contributeur' ? `Un seul lien sert à ${PLACES} personnes.` : 'Un lien sert à une seule personne.'),
        reglages?.envoiCourriel && h('div', {}, champ('invitationCourriel', 'Adresse e-mail (facultatif)', {
          type: 'email', maxLength: 200, autocomplete: 'off', placeholder: 'personne@exemple.com',
          aide: 'Envoie le lien par e-mail. Le lien reste affiché pour le copier aussi.',
        }))),
      secret ? h('div', { className: 'lien' }, h('p', { className: 'fort' }, secret.titre), h('div', {}, h('code', { id: 'aTransmettre' }, secret.texte), bouton('Copier', { genre: 'encre', i: 'copie', clic: () => copier(secret.texte) })))
        : bouton('Créer le lien', { id: 'inviter', genre: 'encre grand', clic: agir(async () => {
          const courriel = $('invitationCourriel')?.value.trim() || undefined;
          const reponse = await api.inviter(role, role === 'contributeur' ? PLACES : 1, courriel);
          secret = { titre: reponse.envoye ? 'Lien envoyé par e-mail, à copier aussi' : 'Lien à envoyer, valable 14 jours', texte: lienDe(reponse.code) };
          actualiser();
        }) })),
    invitations.length > 0 && carte('Liens actifs', h('ul', { className: 'lignes' }, invitations.map((i) => h('li', {}, h('span', { className: 'txt' }, h('b', {}, ROLES[i.role]), h('small', {}, `${pluriel(i.places - i.utilisees, 'place')}, jusqu'au ${jour(i.expireLe)}`)),
      bouton('Copier', { genre: 'texte', clic: () => copier(lienDe(i.code)) }), bouton('Annuler', { genre: 'texte danger', clic: agir(() => api.annulerInvitation(i.code)) }))))),
    carte(pluriel(membres.length, 'membre'), tableau(['Nom', { titre: 'Rôle', classe: 'pc' }, { titre: 'Adresse e-mail', classe: 'pc' }, h('span', { className: 'cache' }, 'Actions')], membres.flatMap((m) => [h('tr', {},
      h('th', { scope: 'row' }, h('span', { className: 'personne' }, avatar(m.nom), h('span', {}, m.nom, h('small', { className: 'tel' }, ROLES[m.role])))), h('td', { className: 'pc' }, ROLES[m.role]), h('td', { className: 'pc' }, m.courriel),
      h('td', { className: 'fin' }, m.id === moi.id ? h('span', { className: 'doux' }, 'Vous') : bouton('Gérer', { genre: 'contour', id: `gerer-${m.id}`, 'aria-expanded': String(gere === m.id), 'aria-label': `Gérer le compte de ${m.nom}`, clic: () => { gere = gere === m.id ? null : m.id; confirme = false; actualiser(); } }))),
    gere === m.id && h('tr', { className: 'suite' }, h('td', { colSpan: 4 }, h('small', { className: 'tel' }, m.courriel), actions(m)))]).filter(Boolean)))];
}
