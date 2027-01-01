// Le résultat final d'une voix : la révision, l'élément et la somme due changent toujours ensemble.
import { libererAffectations } from './affectation.ts';
import type { Client } from './base.ts';
import { fermerRecours, MOTIF_SANS_OBJET } from './recours.ts';
import { creerSomme } from './sommes.ts';

type Resultat = {
  elementId: string; revisionId: string; resultat: string; motif: string | null;
  le?: string; acteurId: string | null; recoursId?: string | null;
};

export async function appliquerResultat(c: Client, { elementId, revisionId, resultat, motif, le = new Date().toISOString(), acteurId, recoursId = null }: Resultat) {
  await c.query('update revisions set statut = $2, motif = $3, decide_le = $4 where id = $1', [revisionId, resultat, motif, le]);
  await c.query('update elements set statut = $2, motif = $3, decide_le = $4 where id = $1', [elementId, resultat, motif, le]);
  if (resultat === 'accepte') await creerSomme(c, elementId, { motif: recoursId ? 'Décision d\'appel' : 'Décision acceptée', acteurId, recoursId });
}

/** Refus sans reviewer : fichier illisible ou voix expirée. Ses affectations et ses recours n'ont plus rien à juger. */
export async function rejeterParLeMoteur(c: Client, { elementId, revisionId, motif }: { elementId: string; revisionId: string; motif: string }) {
  await appliquerResultat(c, { elementId, revisionId, resultat: 'rejete', motif, acteurId: null });
  await c.query("insert into decisions (element_id, revision_id, auteur_id, resultat, motif) values ($1, $2, null, 'rejete', $3)", [elementId, revisionId, motif]);
  await fermerRecours(c, [elementId], { motif: MOTIF_SANS_OBJET, acteurId: null });
  await libererAffectations(c, { elements: [elementId] }, { motif, acteurId: null });
}
