# ORQELYA

**Turning Contributions Into Intelligence.**

ORQELYA est une plateforme collaborative de production de données et de Data Operations en cours de conception. Elle vise à connecter les organisations qui ont besoin de jeux de données, les contributeurs qui collectent ou annotent les données et les vérificateurs qui contrôlent les contributions.

Son objectif est de transformer des contributions humaines collectées de manière responsable en jeux de données documentés, contrôlés en qualité et traçables, utilisables selon des droits clairement définis.

Le projet se concentre initialement sur les écosystèmes de données africains, notamment les langues sous-représentées et les données multimodales, avec un démarrage au Bénin et une perspective d'expansion en Afrique de l'Ouest francophone.

> **État du projet :** pré-MVP. Ce dépôt documente actuellement la vision et le produit envisagé. Les processus décrits ne constituent pas une affirmation de fonctionnalités déjà disponibles en production.

## Fonctionnement envisagé

1. **Définition d'une campagne :** un client, un partenaire de recherche ou ORQELYA définit le besoin en données, le budget ou financement, les règles de collecte, les critères de qualité, les délais et les usages prévus.
2. **Soumission des contributions :** les contributeurs collectent, transcrivent, annotent, corrigent ou enrichissent les données selon les consignes de la campagne.
3. **Vérification des soumissions :** des contrôles automatiques et des vérificateurs humains évaluent chaque contribution selon des critères d'acceptation publiés.
4. **Intégration des contributions acceptées :** les contributions acceptées sont intégrées dans une version traçable du dataset. Les soumissions rejetées ou à corriger conservent leur historique de revue.
5. **Rémunération du travail accepté :** les contributeurs deviennent éligibles au paiement uniquement lorsque leur contribution est acceptée, selon les conditions publiées pour la campagne.
6. **Gouvernance et distribution :** ORQELYA gère les versions et les droits des datasets, puis fournit un accès privé, sous licence ou ouvert selon les contrats et contraintes juridiques applicables.

Le processus de revue s'inspire des Pull Requests du développement logiciel : une contribution est proposée, contrôlée, examinée, acceptée ou rejetée, puis enregistrée dans l'historique du dataset.

## Trois origines de campagnes

- **Campagnes commanditées :** une entreprise, une université, un centre de recherche ou une institution finance la production d'un dataset ou un projet d'annotation.
- **Campagnes initiées par ORQELYA :** ORQELYA identifie un manque stratégique en données, définit une initiative de collecte et recherche des sponsors ou partenaires.
- **Campagnes communautaires et Open Data :** les contributeurs construisent des ressources partagées destinées à un accès gratuit lorsque les droits, le consentement et les conditions de financement le permettent.

## Domaines fonctionnels

- **Identity & Workspace :** organisations, utilisateurs, rôles, projets et permissions.
- **Campaign Management :** cahiers des charges, budgets, tâches, critères d'éligibilité, délais et conditions des campagnes.
- **Contribution Engine :** soumissions, corrections, historique des changements, provenance et suivi des statuts.
- **Collection & Annotation Studio :** processus de collecte et d'annotation de textes, audios, images, vidéos et données structurées.
- **Review & Quality :** validation automatique, revue humaine, arbitrage, indicateurs de qualité et décisions d'acceptation.
- **Dataset Registry :** documentation, versions, filiation, schémas et métadonnées de droits.
- **Compensation Engine :** calcul des montants dus pour les contributions acceptées, historique des paiements et gestion des contestations.
- **Distribution Engine :** exports contrôlés, API, livraison privée, licences et publication ouverte lorsque cela est autorisé.

## Décisions structurantes

- **Rémunération :** la règle par défaut est le paiement par contribution acceptée. Chaque campagne doit publier ses critères d'acceptation, tarifs, processus de revue, règles de correction et procédure de contestation avant le début du travail. Par défaut, une contribution rejetée n'est pas rémunérée, sauf disposition contraire des conditions de la campagne.
- **Droits sur les datasets :** le modèle visé est qu'ORQELYA détienne les droits qu'elle peut légalement acquérir sur les datasets produits via la plateforme. Cela ne supprime pas les droits des personnes concernées, la propriété intellectuelle de tiers, les restrictions des sources ni les droits qui ne peuvent légalement être cédés. Les contributeurs doivent accepter des conditions de contribution claires et chaque campagne doit définir la chaîne des droits.
- **Commanditaires :** le client qui finance une campagne reçoit les droits d'utilisation expressément prévus dans le contrat de campagne. Selon l'accord, il peut s'agir de droits internes, de recherche, commerciaux, non exclusifs ou exclusifs. Le financement ne transfère pas automatiquement la propriété.
- **Distribution :** ORQELYA adopte un modèle mixte : datasets privés, datasets sous licence et datasets ouverts. Une publication ouverte n'est possible que si les droits, le consentement, les protections de confidentialité et les conditions de financement l'autorisent.
- **Données sensibles :** les données médicales, biométriques, de localisation et autres données sensibles nécessitent un examen renforcé, la minimisation des données, des contrôles d'accès et les autorisations juridiques ou éthiques applicables. Un simple dépôt par un contributeur ne constitue pas une autorisation suffisante.

## Principes du produit

1. Priorité aux droits, à la licéité, au consentement et à la provenance.
2. Qualité mesurée selon des critères d'acceptation explicites.
3. Consignes, tarifs et règles connus des contributeurs avant leur engagement.
4. Traçabilité de chaque décision et de chaque modification du dataset.
5. Sécurité, confidentialité et isolation des organisations dès la conception.
6. Construction progressive et validation de la demande par un projet pilote payant.

## Orientation Open Core

Les logiciels de ce dépôt sont distribués sous **licence Apache 2.0**. La licence du logiciel est distincte des droits sur les datasets, des droits relatifs aux données personnelles, des marques et des conditions des services. Consultez [LICENSING.md](LICENSING.md).

## Équipe du projet

| Personne | Fonction |
|---|---|
| [@FructueuxJefferson](https://github.com/FructueuxJefferson) | Fondateur et responsable principal de la maintenance |
| [@digitaleflex](https://github.com/digitaleflex) | Collaborateur et contributeur technique |

Consultez [GOVERNANCE.md](GOVERNANCE.md).

## Documentation

- [Index de la documentation](docs/README.md)
- [Structure du projet](docs/PROJECT_STRUCTURE.md)

- [Vision stratégique](docs/STRATEGIC_VISION.md)
- [Blueprint fonctionnel du projet](docs/PROJECT_BLUEPRINT.md)
- [Politique de licence](LICENSING.md)
- [Guide de contribution](CONTRIBUTING.md)
- [Politique de sécurité](SECURITY.md)
- [Gouvernance](GOVERNANCE.md)

## Priorités actuelles

La première étape n'est pas une marketplace publique. Il s'agit de valider un processus complet et limité : configuration d'une campagne, soumission par les contributeurs, revue, enregistrement de la rémunération liée à l'acceptation, versionnement du dataset et livraison contrôlée.

Un projet pilote candidat serait une collecte audio multilingue fondée sur le consentement, suivie de la transcription. La paire de langues et l'acheteur doivent être validés avant le lancement.

Aucun déploiement en production, aucune API stable ni aucune marketplace prête pour la production ne sont annoncés à ce stade.
