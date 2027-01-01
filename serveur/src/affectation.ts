// Affectation automatique : chaque voix en attente reçoit le ou les reviewers que demande sa version des règles.
// Le troisième avis et les recours restent affectés par un responsable.
import { randomUUID } from 'node:crypto';
import { transaction, type Base, type Client } from './base.ts';
import type { Cause } from './sommes.ts';

/**
 * Affecte les voix qui attendent un reviewer, dans un espace ou partout. Sans effet si tout est déjà affecté :
 * on peut l'appeler après chaque envoi et la rejouer régulièrement.
 * Une voix sans reviewer possible reste en attente jusqu'au prochain passage.
 */
export async function affecterAutomatiquement(base: Base, espaceId: string | null = null): Promise<number> {
  const { rows: campagnes } = await base.query(`select distinct c.id from campagnes c
      join elements e on e.campagne_id = c.id join revisions r on r.id = e.revision_courante_id
      left join campagne_versions v on v.id = r.version_id
    where ($1::uuid is null or c.espace_id = $1) and c.etat in ('open', 'paused', 'completed')
      and r.statut = 'envoye' and e.retire_le is null and r.fichier_efface_le is null
      and (select count(*) from affectations_reviewers a where a.revision_id = r.id and a.etat <> 'recused'
        and a.tour in ('initial', 'second_reviewer')) < coalesce(v.reviewers_requis, 1)`, [espaceId]);
  let total = 0;
  for (const { id } of campagnes) total += await transaction(base, (c) => affecterCampagne(c, id));
  return total;
}

async function affecterCampagne(c: Client, campagneId: string) {
  // Sérialise deux affectations de la même campagne, y compris avec celle d'un responsable.
  await c.query('select 1 from campagnes where id = $1 for no key update', [campagneId]);
  const { rows: voix } = await c.query(`select r.id, r.version_id, t.tour
    from elements e join revisions r on r.id = e.revision_courante_id
      left join campagne_versions v on v.id = r.version_id
      cross join (values (1, 'initial'), (2, 'second_reviewer')) as t (rang, tour)
    where e.campagne_id = $1 and r.statut = 'envoye' and e.retire_le is null and r.fichier_efface_le is null
      and t.rang <= coalesce(v.reviewers_requis, 1)
      and not exists (select 1 from affectations_reviewers a where a.revision_id = r.id and a.tour = t.tour and a.etat <> 'recused')
    order by r.soumise_le, r.id, t.rang for update of e, r skip locked`, [campagneId]);
  let nombre = 0;
  for (const { id: revisionId, version_id: versionId, tour } of voix) {
    // Mêmes exclusions que pour un responsable. En plus, une personne récusée n'est jamais rappelée sur la même voix.
    const { rows: [reviewer] } = await c.query(`select m.id
      from appartenances ap join membres m on m.id = ap.membre_id join auth_user u on u.id = m.id
        join campagnes ca on ca.id = $1 and ca.espace_id = ap.espace_id
        join revisions r on r.id = $2 join elements e on e.id = r.element_id
      where ap.role = 'reviewer' and m.desactive_le is null and u."emailVerified"
        and m.id <> ca.cree_par and m.id <> e.contributeur_id and m.id <> r.soumise_par
        and not exists (select 1 from gestionnaires_campagne g where g.campagne_id = ca.id and g.membre_id = m.id
          and g.revoque_le is null and (g.expire_le is null or g.expire_le > now()))
        and not exists (select 1 from campagne_commanditaires cc join commanditaires co on co.id = cc.commanditaire_id
          where cc.campagne_id = ca.id and co.membre_id = m.id)
        and not exists (select 1 from affectations_reviewers a where a.revision_id = r.id and a.reviewer_id = m.id)
        and not exists (select 1 from decisions d where d.revision_id = r.id and d.auteur_id = m.id and d.resultat <> 'annule')
      order by (select count(*) from affectations_reviewers a join campagnes ac on ac.id = a.campagne_id
        where a.reviewer_id = m.id and ac.espace_id = ap.espace_id and a.etat in ('assigned', 'in_progress')), m.cree_le, m.id
      limit 1`, [campagneId, revisionId]);
    if (!reviewer) continue;
    const id = randomUUID();
    await c.query(`insert into affectations_reviewers (id, campagne_id, revision_id, reviewer_id, tour, version_id)
      values ($1, $2, $3, $4, $5, $6)`, [id, campagneId, revisionId, reviewer.id, tour, versionId]);
    await c.query("insert into affectations_reviewers_etats (affectation_id, etat) values ($1, 'assigned')", [id]);
    nombre += 1;
  }
  if (nombre) await c.query("select nextval('revision')"); // les pages ouvertes se mettent à jour
  return nombre;
}

/**
 * Libère les affectations encore ouvertes et le note dans leur historique.
 * Un recours dont le reviewer est libéré redevient « soumis », à affecter au responsable.
 */
export async function libererAffectations(c: Client, cibles: { ids?: string[]; elements?: string[] }, { motif, acteurId }: Cause) {
  const { rows: liberees } = await c.query(`with ouvertes as (
      select a.id, a.etat from affectations_reviewers a join revisions r on r.id = a.revision_id
      where a.etat in ('assigned', 'in_progress') and (a.id = any($1::uuid[]) or r.element_id = any($2::uuid[]))
      order by a.id for update of a
    ), liberees as (
      update affectations_reviewers a set etat = 'recused', motif_recusation = $3, recusee_le = now(), mise_a_jour_le = now()
      from ouvertes o where a.id = o.id returning a.id, o.etat as precedent
    ), historique as (
      insert into affectations_reviewers_etats (affectation_id, precedent, etat, motif, auteur_id)
      select id, precedent, 'recused', $3, $4 from liberees
    ) select id from liberees`, [cibles.ids ?? [], cibles.elements ?? [], motif, acteurId]);
  if (!liberees.length) return;
  await c.query(`with rendus as (
      update recours set statut = 'soumis', affectation_id = null
      where statut = 'en_examen' and affectation_id = any($1::uuid[]) returning id
    ) insert into recours_etats (recours_id, precedent, statut, motif, auteur_id)
      select id, 'en_examen', 'soumis', $2, $3 from rendus`, [liberees.map((a) => a.id), motif, acteurId]);
}
