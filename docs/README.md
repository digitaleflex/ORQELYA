# Documentation ORQELYA

Ce répertoire rassemble la documentation stratégique, produit, métier, architecturale, de livraison et opérationnelle d'ORQELYA.

## Documents produit de référence

- **[Ligne directrice du développement](04-delivery/LIGNE_DIRECTRICE.md) — à lire en premier pour coder : ce qui est décidé, les jalons et les issues dans l'ordre.**
- [Pages](01-product/PAGES.md), [architecture](03-architecture/ARCHITECTURE.md), [moteur](03-architecture/MOTEUR.md) et [décisions techniques](03-architecture/DECISIONS_TECHNIQUES.md) de la première version.
- [Traitement des voix](03-architecture/TRAITEMENT_DES_VOIX.md) — son, dates, transcription, métadonnées et suivi, du micro au dataset.
- [Vision stratégique](STRATEGIC_VISION.md) — vision de plateforme, principes produit et premier cap Data.
- [Blueprint fonctionnel du produit](PROJECT_BLUEPRINT.md) — acteurs, capacités collaboratives communes, MVP Data et futures verticales.
- [Feuille de route d'expansion des ressources](RESOURCE_EXPANSION_ROADMAP.md) — phases, jalons, critères de réussite et conditions d'ajout d'une verticale.
- [Structure du projet](PROJECT_STRUCTURE.md) — organisation du dépôt, frontières des modules et principes architecturaux.
- [Spécification fonctionnelle du domaine](02-domain/DOMAIN_SPECIFICATION.md) — acteurs, processus métier, états, invariants et périmètre du MVP Data.
- [Atlas des schémas métier](02-domain/DOMAIN_DIAGRAMS.md) — vues conceptuelles, MCD, workflows, rémunération, datasets, droits et traçabilité.
- [Dictionnaire conceptuel du domaine Data](02-domain/DATA_DICTIONARY.md) — entités, attributs conceptuels et cardinalités (décisions #3 à #11).
- [Guide du premier test](05-operations/GUIDE_PREMIER_TEST.md) — essayer le prototype avec les trois rôles.
- [Revue de sécurité OWASP ASVS niveau 1](05-operations/REVUE_SECURITE_ASVS_N1.md) — résultats, limites connues et relecture humaine à signer (#26).

## Domaines documentaires

| Répertoire | Périmètre |
|---|---|
| \`00-strategy/\` | Positionnement, hypothèses de marché, modèle économique et décisions stratégiques |
| \`01-product/\` | Profils utilisateurs, parcours et exigences produit |
| \`02-domain/\` | Cycle de contribution, acceptation, rémunération, droits et modèles des domaines Data/futurs |
| \`03-architecture/\` | Vues d'architecture, modèle de données, sécurité, confidentialité et ADR |
| \`04-delivery/\` | Backlog MVP, jalons, critères de publication et suivi des livraisons |
| \`05-operations/\` | Guides de campagne, procédures de revue, incidents et support |

## Convention linguistique et gouvernance

- \`main\` est la branche anglaise de référence.
- \`master\` contient la documentation française correspondante.
- Les décisions stratégiques et fonctionnelles doivent rester équivalentes sur les deux branches.
- Une proposition devient canonique uniquement après acceptation selon la gouvernance du dépôt.
