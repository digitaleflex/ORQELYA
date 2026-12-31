# ORQELYA

**Turning Contributions Into Intelligence.**

ORQELYA est une plateforme collaborative en cours de conception, destinée à proposer, améliorer, examiner, versionner et distribuer des ressources numériques et scientifiques de confiance.

Sa vision à long terme peut inclure les datasets, les modèles d'IA, les bibliothèques et frameworks logiciels, les architectures techniques et les publications scientifiques. Ces familles nécessitent des règles de validation et des processus de revue spécialisés.

> **État actuel :** pré-MVP. Ce dépôt documente le produit et le domaine envisagés. Les workflows décrits ne constituent pas une affirmation de fonctionnalités déjà développées en production.

## Premier cap produit : ORQELYA Data

Le premier MVP se concentre sur la production collaborative de données et les Data Operations :

1. ORQELYA ou un commanditaire autorisé initie une campagne avec un workspace responsable.
2. Les tâches définissent les unités de travail, consignes, critères qualité, droits, échéances et conditions de rémunération.
3. Les contributeurs soumettent des données ou annotations sous forme de contributions traçables et révisables.
4. Les contrôles automatiques préparent des preuves ; un reviewer humain habilité prend la décision finale.
5. Le travail accepté et éligible génère une somme due, qui peut être regroupée dans un lot de paiement.
6. Les enregistrements éligibles de plusieurs campagnes peuvent alimenter un dataset gouverné.
7. Les versions du dataset sont immuables et distribuées dans des conditions contrôlées.

Le processus de revue s'inspire des Pull Requests, mais la validation d'un dataset, les tests logiciels, l'évaluation d'un modèle et la revue scientifique restent des workflows distincts.

## Familles de ressources à long terme

| Famille | État |
|---|---|
| Datasets et collections de données | **Premier MVP** |
| Modèles d'IA pré-entraînés et adaptations | Extension ultérieure |
| Bibliothèques, packages et frameworks | Extension ultérieure |
| Architectures techniques | Extension ultérieure |
| Publications scientifiques | Extension ultérieure |

La plateforme pourra réutiliser certaines capacités collaboratives, mais n'imposera pas une grille d'acceptation universelle à toutes les ressources.

## Principes produit

1. Confiance, droits, base juridique, consentement lorsqu'il est requis et provenance d'abord.
2. Les contrôles automatiques fournissent des preuves ; les personnes habilitées prennent les décisions finales lorsque nécessaire.
3. La validation est spécialisée par famille de ressources.
4. Révisions, décisions, versions et publications sont traçables.
5. La rémunération et l'exécution du paiement sont explicites et distinctes.
6. Construire un domaine vertical validé à la fois ; éviter les abstractions prématurées.

## Gouvernance

| Personne | Rôle |
|---|---|
| [@FructueuxJefferson](https://github.com/FructueuxJefferson) | Founder & Lead Maintainer |
| [@digitaleflex](https://github.com/digitaleflex) | Collaborator & Technical Contributor |

Le Lead Maintainer approuve le périmètre produit canonique et les fusions. Les propositions ne deviennent officielles qu'après acceptation selon le processus de gouvernance du dépôt. Voir [GOVERNANCE.md](GOVERNANCE.md).

## Documentation

- [Index documentaire](docs/README.md)
- [Vision stratégique](docs/STRATEGIC_VISION.md)
- [Blueprint fonctionnel du produit](docs/PROJECT_BLUEPRINT.md)
- [Feuille de route d'expansion des ressources](docs/RESOURCE_EXPANSION_ROADMAP.md)
- [Structure du projet](docs/PROJECT_STRUCTURE.md)
- [Spécification fonctionnelle du domaine](docs/02-domain/DOMAIN_SPECIFICATION.md)
- [Atlas des schémas métier](docs/02-domain/DOMAIN_DIAGRAMS.md)

## Prototype

Un premier parcours de collecte vocale est prêt à être essayé : campagne, accord, enregistrement, revue, somme due et export. Ce n'est pas le MVP.

- [Guide du premier test](docs/05-operations/GUIDE_PREMIER_TEST.md), pour les collaborateurs qui l'essaient
- [Pages](interface/README.md), pour changer l'apparence ou ajouter une page
- [Serveur](serveur/README.md), pour l'installer sur EFLEX, le mettre à jour et le sauvegarder

## Priorités actuelles

La [ligne directrice](docs/04-delivery/LIGNE_DIRECTRICE.md) donne l'ordre des travaux et les issues à prendre.

1. Mettre le prototype de collecte vocale en ligne et le faire essayer par les collaborateurs.
2. Confirmer les règles laissées en hypothèse et approuver les [choix techniques](docs/03-architecture/DECISIONS_TECHNIQUES.md).
3. Rapprocher le moteur de la spécification du domaine et renforcer les comptes.
4. Choisir un cas pilote délimité et identifier son client, commanditaire ou partenaire.

Aucune marketplace publique, plateforme de modèles IA, service d'hébergement Git, système de publication scientifique, API de production ou mise en production n'est actuellement annoncée.
