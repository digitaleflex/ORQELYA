# ORQELYA — Spécification fonctionnelle du domaine

**Version :** 1.0 — proposition de référence  
**Statut :** spécification métier à valider avant conception détaillée et implémentation  
**Branche :** `master` (documentation française)

## 1. Objectif

Ce document définit le comportement métier attendu d'ORQELYA : acteurs, responsabilités, domaines fonctionnels, processus, états, règles d'intégrité et périmètre fonctionnel initial.

ORQELYA organise des opérations de collecte et d'annotation de données, leur contrôle qualité, la rémunération des contributions acceptées, la constitution de datasets traçables et leur distribution selon des droits documentés.

Cette spécification décrit le produit attendu. Elle ne signifie pas que les fonctionnalités sont déjà développées.

Les représentations visuelles sont regroupées dans l'[atlas des schémas métier](DOMAIN_DIAGRAMS.md), qui accompagne cette spécification.

## 2. Décisions métier de référence

Les décisions suivantes sont retenues et doivent guider les futures conceptions :

| Sujet | Décision |
|---|---|
| Création des campagnes | ORQELYA et les commanditaires externes peuvent créer des campagnes. |
| Validation | Processus hybride : contrôles automatiques, puis décision humaine. |
| Décision finale | Un reviewer habilité prend la décision finale d'acceptation ou de rejet. |
| Organisation des datasets | Un dataset peut agréger des contributions issues de plusieurs campagnes. |
| Administration d'un dataset | Un workspace responsable administre le dataset. |
| Rémunération | Les sommes dues sont regroupées et traitées par lots. |
| Droits | ORQELYA ne détient que les droits légalement cessibles ou accordés par contrat/licence. |
| Distribution | Privée, sous licence ou ouverte, selon les droits applicables. |

**Distinction essentielle :** l'administration d'un dataset par un workspace ne signifie pas que ce workspace possède automatiquement toutes les données. Les droits, licences, consentements, restrictions et obligations restent attachés aux données concernées.

## 3. Acteurs et responsabilités

### 3.1 Acteurs principaux

- **Administrateur de plateforme :** gouvernance globale, sécurité et configuration de la plateforme.
- **Workspace Owner :** responsabilité d'un workspace et de ses membres.
- **Gestionnaire de campagne :** configuration et suivi d'une campagne.
- **Commanditaire :** finance ou exprime un besoin ; ses droits sont définis contractuellement.
- **Contributeur :** soumet des données ou annotations.
- **Reviewer :** examine les résultats des contrôles et prend les décisions de revue pour lesquelles il est habilité.
- **Dataset Manager :** administre les métadonnées, versions et publications d'un dataset au nom du workspace responsable.
- **Auditeur :** consulte les traces autorisées sans pouvoir altérer les décisions historiques.

### 3.2 Principes d'autorisation

1. Un utilisateur peut appartenir à plusieurs workspaces.
2. Les rôles sont attribués dans un contexte déterminé ; un rôle dans un workspace ne confère pas automatiquement des droits dans un autre.
3. Les permissions sont vérifiées côté serveur pour chaque opération sensible.
4. Le créateur, le financeur, le gestionnaire et le reviewer d'une campagne peuvent être des acteurs distincts.
5. Un reviewer ne peut pas approuver sa propre contribution.
6. Un utilisateur ne peut pas modifier rétroactivement une décision ou une trace d'audit.

## 4. Domaines fonctionnels et entités

### 4.1 Identité et workspaces

Entités :
- `User` : identité du compte.
- `Workspace` : organisation ou espace opérationnel.
- `Membership` : appartenance d'un utilisateur à un workspace.
- `Role` et `Permission` : rôles et autorisations.

Un workspace possède ses membres, ses campagnes et les datasets dont il est responsable. Un compte utilisateur reste indépendant de ses appartenances organisationnelles.

### 4.2 Campagnes

Entités :
- `Campaign`
- `CampaignSponsor`
- `Sponsor` : organisation ou personne morale qui finance ou commande une campagne.
- `CampaignBudget`
- `CampaignRule`
- `CampaignTask`
- `CampaignTarget`

Une campagne est créée par ORQELYA ou par un commanditaire externe autorisé. Elle doit toujours avoir un workspace responsable qui en assure l'administration opérationnelle.

Une campagne définit au minimum : objectif, types de données, tâches, public éligible, langues ou zones concernées, critères qualité, calendrier, budget, règles de rémunération et conditions de droits.

Le financeur n'obtient pas automatiquement la propriété des données. Les droits d'accès et d'utilisation accordés au commanditaire sont définis dans les accords applicables.

### 4.3 Contributions et provenance

Entités :
- `Contribution`
- `ContributionRevision`
- `ContributionAsset`
- `ProvenanceRecord`
- `ConsentRecord`
- `MetadataRecord`

Une contribution est une soumission rattachée à une campagne et à un contributeur. Elle peut contenir du texte, de l'audio, des images, de la vidéo, des transcriptions, des annotations ou des références vers des fichiers.

Chaque modification crée une nouvelle révision ; les révisions précédentes restent consultables et ne sont pas écrasées. Les fichiers sont stockés dans un système de stockage adapté ; la base de données conserve leurs références, empreintes et métadonnées.

La provenance doit permettre d'identifier, selon le cas, la source, le contributeur, la campagne, la date, la méthode de collecte, les transformations et les restrictions applicables. Les preuves de consentement ou autres fondements juridiques sont enregistrés lorsque requis.

### 4.4 Contrôle qualité et revue hybride

Entités :
- `ValidationRule`
- `ValidationRun`
- `ValidationResult`
- `ReviewAssignment`
- `Review`
- `ReviewDecision`
- `Appeal`

Le système exécute d'abord les contrôles automatiques configurés : format, taille, durée, résolution, métadonnées obligatoires, doublons détectables et contraintes propres à la campagne.

Les contrôles peuvent :
- bloquer une soumission pour correction ;
- signaler un avertissement ;
- transmettre la soumission à la revue humaine.

Les contrôles automatiques ne prennent jamais la décision métier finale. Un reviewer habilité examine les éléments, consulte les résultats automatiques et décide : accepter, rejeter ou demander une correction.

Chaque exécution de contrôle conserve la version des règles appliquées, les résultats et la révision de contribution concernée. Chaque décision humaine conserve son auteur, sa date, son motif et la révision examinée.

Un recours, lorsqu'il est autorisé, constitue un nouvel événement de traitement ; il ne supprime pas la décision initiale.

### 4.5 Rémunération et registre

Entités :
- `CompensationRule`
- `Payable`
- `LedgerEntry`
- `PaymentBatch`
- `PaymentBatchItem` : rattachement traçable d'une somme due à un lot de paiement.
- `Payment`
- `PaymentReconciliation`

Une contribution acceptée peut générer une somme due selon le barème applicable à la campagne. Le calcul doit utiliser la règle applicable au moment pertinent et conserver sa référence, son détail et sa devise.

Le système distingue :
- le montant calculé ;
- la somme due au contributeur ;
- le montant inclus dans un lot ;
- le paiement effectivement exécuté ;
- le rapprochement et les éventuels échecs.

Un lot regroupe plusieurs sommes dues selon des critères opérationnels (période, campagne, méthode ou seuil). Une entité de liaison PaymentBatchItem conserve l'affectation des sommes dues aux lots et l'historique des tentatives. La création d'un lot ne signifie pas que les paiements sont exécutés. Les reprises doivent être idempotentes afin d'éviter les doubles paiements. Les ajustements sont enregistrés par écritures correctives, jamais par effacement de l'historique.

### 4.6 Datasets et versions

Entités :
- `Dataset`
- `DatasetRecord`
- `DatasetVersion`
- `DatasetVersionRecord` : association qui fige les enregistrements présents dans une version donnée.
- `DatasetSource`
- `DatasetContribution`
- `DatasetRelease`
- `DatasetLicense`

Chaque dataset possède un workspace responsable unique dans le périmètre initial du produit. Ce workspace administre les métadonnées, la composition, les versions et les publications du dataset.

Un dataset peut agréger des contributions issues de plusieurs campagnes. Une campagne peut alimenter plusieurs datasets. Les relations sont explicites et traçables ; elles ne doivent pas être déduites uniquement du stockage des fichiers.

Chaque enregistrement conserve un lien vers sa contribution source et sa provenance. Avant intégration, le système vérifie que les droits et restrictions autorisent l'usage envisagé.

Une version publiée est immuable. Toute modification de contenu produit une nouvelle version. Une association de versionnement conserve la sélection exacte des enregistrements inclus dans chaque version. Une publication référence précisément une version et ses conditions d'utilisation.

### 4.7 Distribution et droits d'accès

Entités :
- `DistributionRequest`
- `Recipient`
- `AccessGrant`
- `UsageGrant`
- `DatasetExport`

Les modes de distribution sont :
- **Privé :** accès limité à des destinataires autorisés.
- **Sous licence :** utilisation conditionnée par une licence ou un contrat.
- **Ouvert :** publication selon une licence open data appropriée.

L'autorisation est vérifiée au niveau du dataset, de la version et, si nécessaire, des enregistrements. Un droit d'accès technique ne remplace pas une autorisation juridique d'utilisation.

Un retrait ou une suspension d'accès doit être traçable. Les obligations applicables aux copies déjà livrées doivent être définies contractuellement et dans la politique de distribution.

### 4.8 Audit et sécurité

Entités :
- `AuditEvent`
- `SecurityEvent`
- `AccessLog`

Les opérations sensibles sont journalisées : changement de rôle, modification de budget ou de barème, décision de revue, création de somme due, constitution d'un lot, publication, export, attribution ou révocation d'accès.

Les événements d'audit doivent être protégés contre l'altération par les utilisateurs ordinaires. Les journaux ne doivent pas contenir inutilement des données personnelles ou des contenus sensibles.

## 5. Processus métier de bout en bout

1. Un workspace autorisé crée une campagne ou accepte l'administration d'une campagne créée par un commanditaire.
2. Les objectifs, tâches, critères qualité, budget, règles de rémunération et conditions de droits sont configurés.
3. Un contributeur éligible soumet une contribution.
4. Le système enregistre la soumission, ses fichiers, ses métadonnées et sa provenance.
5. Les contrôles automatiques sont exécutés sur une révision déterminée.
6. Si une correction est nécessaire, le contributeur soumet une nouvelle révision.
7. Un reviewer habilité examine la soumission et prend la décision finale.
8. Si la contribution est acceptée et rémunérable, une somme due est créée.
9. Les sommes dues éligibles sont regroupées dans un lot de paiement.
10. Les paiements sont exécutés et rapprochés par le processus financier retenu.
11. Les contributions éligibles sont intégrées à un ou plusieurs datasets, sous réserve des droits applicables.
12. Le workspace responsable prépare une nouvelle version, la valide et décide de sa publication ou de sa distribution.

## 6. États fonctionnels de référence

### 6.1 Campagne

`draft → configured → open → paused → completed`

États complémentaires possibles : `cancelled`, `archived`.

Une campagne ne peut être ouverte que si ses règles, son workspace responsable, ses critères de validation, ses conditions de rémunération et ses informations de droits sont suffisamment configurés.

### 6.2 Contribution

`submitted → automated_check → awaiting_review → accepted | rejected | changes_requested`

Après correction : `changes_requested → resubmitted → automated_check`.

Les états de retrait ou de mise en quarantaine doivent être définis selon les cas d'usage et ne doivent pas effacer l'historique.

### 6.3 Somme due et paiement

Somme due : `pending → eligible → batched → settled`.

États complémentaires : `on_hold`, `cancelled`, `adjusted`.

Paiement : `queued → processing → succeeded | failed`.

Un paiement échoué ne clôt pas la somme due. Il doit pouvoir être réconcilié ou réémis sans créer de doublon.

### 6.4 Dataset et publication

Dataset : `draft → active → archived`.

Version : `draft → validated → released`.

Une version `released` est immuable. Une nouvelle version est créée pour toute évolution du contenu publié.

## 7. Règles métier et invariants

- **DM-001 :** toute campagne possède un workspace responsable.
- **DM-002 :** une campagne peut être créée par ORQELYA ou par un commanditaire externe autorisé.
- **DM-003 :** le créateur, le financeur et le gestionnaire d'une campagne peuvent être différents.
- **DM-004 :** toute contribution est rattachée à une campagne et à un contributeur.
- **DM-005 :** toute modification d'une contribution crée une nouvelle révision.
- **DM-006 :** les contrôles automatiques ne peuvent pas accepter définitivement une contribution.
- **DM-007 :** seul un reviewer habilité prend la décision finale ; il ne peut pas approuver sa propre contribution.
- **DM-008 :** une contribution acceptée ne génère une somme due que si les règles de campagne le prévoient.
- **DM-009 :** une somme due ne peut être réglée qu'une seule fois, même en cas de reprise technique.
- **DM-010 :** les paiements sont regroupés en lots sans confondre lot créé et paiement exécuté.
- **DM-011 :** un dataset est administré par un workspace responsable unique dans le MVP.
- **DM-012 :** un dataset peut recevoir des contributions de plusieurs campagnes.
- **DM-013 :** chaque enregistrement conserve sa provenance et ses restrictions d'utilisation.
- **DM-014 :** aucune donnée n'est intégrée ou distribuée si les droits applicables ne le permettent pas.
- **DM-015 :** une version publiée est immuable.
- **DM-016 :** chaque distribution est liée à une version et à des conditions d'utilisation identifiables.
- **DM-017 :** toute opération sensible est auditée.
- **DM-018 :** les autorisations sont contrôlées côté serveur et limitées au périmètre organisationnel concerné.

## 8. Exigences transversales non fonctionnelles

- **Sécurité :** contrôle d'accès par rôle et contexte, séparation des workspaces, protection des fichiers, gestion sécurisée des secrets.
- **Confidentialité :** minimisation des données personnelles, durée de conservation, mécanismes de retrait et traitement des demandes des personnes concernées.
- **Traçabilité :** historique des révisions, validations, décisions, droits et distributions.
- **Intégrité :** opérations financières idempotentes, versions immuables et contrôles de cohérence.
- **Fiabilité :** traitement asynchrone des fichiers et contrôles lourds, reprise sûre des tâches.
- **Interopérabilité :** exports documentés, formats explicites, métadonnées normalisées.
- **Observabilité :** logs techniques, métriques et alertes sans exposition inutile de données sensibles.

## 9. Périmètre du MVP

### Inclus

1. Utilisateurs, workspaces, memberships et permissions de base.
2. Création et administration de campagnes par ORQELYA et commanditaires autorisés.
3. Définition des tâches, règles, critères qualité et barèmes.
4. Soumission de contributions et gestion des révisions.
5. Contrôles automatiques de base et revue humaine.
6. Décision finale par reviewer habilité.
7. Registre des sommes dues et constitution de lots de paiement.
8. Gestion des datasets, sources, enregistrements et versions.
9. Exports contrôlés et distribution selon les droits.
10. Audit des opérations sensibles.

### Hors périmètre initial

- Marketplace publique complète.
- Paiement automatisé multi-opérateurs et multi-pays.
- Microservices.
- Entraînement ou hébergement de grands modèles IA.
- Annotation automatique avancée et décision autonome par IA.
- Gouvernance collaborative multi-workspaces d'un même dataset.
- Facturation complexe, fiscalité multi-juridiction et comptabilité générale.

Ces éléments pourront faire l'objet de versions ultérieures après validation des besoins et des contraintes opérationnelles.

## 10. Critères d'acceptation fonctionnelle du MVP

Le MVP sera considéré comme fonctionnel lorsque les scénarios suivants seront démontrés de bout en bout :

1. ORQELYA ou un commanditaire autorisé peut créer une campagne avec un workspace responsable.
2. Un contributeur peut soumettre une contribution et consulter son statut.
3. Les contrôles automatiques détectent les erreurs configurées et conservent leurs résultats.
4. Un reviewer habilité peut accepter, rejeter ou demander une correction ; l'auteur de la contribution ne peut pas l'approuver lui-même.
5. Une contribution acceptée et rémunérable génère une seule somme due.
6. Plusieurs sommes dues peuvent être regroupées dans un lot ; un échec de paiement ne provoque pas de double règlement.
7. Un workspace responsable peut créer un dataset alimenté par plusieurs campagnes.
8. Chaque enregistrement du dataset peut être retracé jusqu'à sa contribution source et à ses conditions de droits.
9. Une version publiée ne peut pas être modifiée ; une évolution produit une nouvelle version.
10. Une distribution est autorisée uniquement si les droits, la version et le destinataire le permettent.
11. Les actions sensibles sont consultables dans l'audit.

## 11. Questions à résoudre avant le schéma physique

Les points suivants restent ouverts et ne doivent pas être supposés :

- Les règles précises de délégation entre ORQELYA, commanditaire et workspace opérateur.
- Les seuils de qualité et le nombre de reviewers selon les catégories de données.
- Les mécanismes de recours et les délais de contestation.
- Les méthodes, devises, seuils et calendriers des lots de paiement.
- Les règles de déduplication et de fusion des enregistrements.
- La politique de rétention, de suppression et de retrait des données.
- Les licences types et les modèles contractuels.
- Les formats d'export et les limites de taille.

Ces décisions seront documentées dans des ADR ou des spécifications opérationnelles avant leur implémentation.

## 12. Prochaine étape

Après validation de cette spécification, produire :
1. les diagrammes détaillés des cycles de vie ;
2. le modèle conceptuel de données et ses cardinalités ;
3. le dictionnaire de données ;
4. les contrats d'interface entre modules ;
5. les critères de tests métier.

Ne pas générer le schéma ORM ni le code applicatif avant validation de ces éléments.
