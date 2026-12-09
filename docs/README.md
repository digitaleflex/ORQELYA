# Documentation ORQELYA

Ce répertoire rassemble la documentation stratégique, produit, métier, architecturale, de livraison et opérationnelle d'ORQELYA.

## Documents canoniques actuels

- [Vision stratégique](STRATEGIC_VISION.md) — positionnement, opportunité, modèle économique, choix stratégiques et séquence d'exécution.
- [Blueprint fonctionnel](PROJECT_BLUEPRINT.md) — acteurs, modules, processus, droits, rémunération, qualité, distribution, périmètre MVP et feuille de route.
- [Structure du projet](PROJECT_STRUCTURE.md) — organisation du dépôt, frontières des modules, principes d'organisation du code et ordre d'implémentation.
- [Spécification fonctionnelle du domaine](02-domain/DOMAIN_SPECIFICATION.md) — acteurs, responsabilités, processus métier, états, règles d'intégrité et périmètre du MVP.
- [Atlas des schémas métier](02-domain/DOMAIN_DIAGRAMS.md) — neuf diagrammes Mermaid colorés : vue d'ensemble, MCD, workflows, rémunération, datasets, droits, permissions et traçabilité.

## Domaines documentaires

Les répertoires suivants définissent la classification prévue pour les futurs documents. Ajoutez des fichiers lorsque leur contenu est prêt ; ne créez pas de documents vides uniquement pour remplir l'arborescence.

| Répertoire | Périmètre |
|---|---|
| `00-strategy/` | Hypothèses de marché, positionnement et modèle économique |
| `01-product/` | Profils utilisateurs, parcours et exigences fonctionnelles |
| `02-domain/` | Cycle de contribution, acceptation, rémunération, droits et gouvernance des datasets |
| `03-architecture/` | Architecture, modèle de données, sécurité, confidentialité et ADR |
| `04-delivery/` | Périmètre MVP, jalons, backlog et critères de livraison |
| `05-operations/` | Guides de campagne, procédures de revue, incidents et support |

## Convention linguistique

- `main` est la branche anglaise de référence.
- `master` contient la documentation française correspondante.
- Les décisions stratégiques et fonctionnelles doivent rester équivalentes sur les deux branches.
