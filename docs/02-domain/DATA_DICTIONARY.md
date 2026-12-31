# ORQELYA — Dictionnaire conceptuel du domaine Data

**Version :** 0.5 — extrait issu des décisions #3 à #11  
**Statut :** dictionnaire conceptuel ; aucun type physique, clé technique ou schéma SQL n'est défini ici  
**Références :** [Spécification fonctionnelle du domaine](DOMAIN_SPECIFICATION.md) · [Atlas des schémas métier](DOMAIN_DIAGRAMS.md)

Ce dictionnaire fixe le vocabulaire des entités touchées par les décisions sur l'unité de travail, la personne concernée, la provenance des enregistrements, le paiement par lots, les droits, les rôles de campagne, le versionnement des règles, les versions/releases de datasets et la revue humaine. Les types sont conceptuels (`ID`, `texte`, `date`, `booléen`, `montant`, `référence`). Les contraintes définitives seront précisées avant le schéma relationnel.

## 1. Unité de travail, contributions et révisions (#3)

### 1.1 `CampaignTask`

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la tâche. |
| `campaignId` | référence | Campagne à laquelle appartient la tâche. |
| `code` | texte | Code lisible unique dans la campagne. |
| `title` | texte | Intitulé de la tâche. |
| `instructions` | texte | Consignes destinées au contributeur. |
| `workUnitDefinition` | texte | Définition de l'unité élémentaire attendue (fichier audio, annotation JSON par image, etc.). |
| `qualityCriteria` | texte / référence | Critères d'acceptation et de contrôle. |
| `compensationRuleVersionId` | référence | Version du barème applicable à la tâche (versionnée par #9). |
| `status` | énumération | État de la tâche. |

### 1.2 `Contribution`

Enveloppe de soumission créée par un contributeur pour **une seule** `CampaignTask`.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la contribution. |
| `taskId` | référence | Tâche satisfaite ; détermine la campagne. |
| `campaignId` | référence | Campagne de la tâche (dérivé, conservé pour lecture). |
| `contributorUserId` | référence | Compte `User` auteur de la soumission. |
| `submittedAt` | date | Date de soumission. |
| `campaignRuleVersionId` | référence | Version des règles de campagne figée à la soumission. |
| `validationRuleSetVersionId` | référence | Version du jeu de règles de validation figée à la soumission. |
| `compensationRuleVersionId` | référence | Version du barème de rémunération figée à la soumission. |
| `aggregateStatus` | énumération dérivée | État agrégé calculé depuis les items (`partially_accepted`, `accepted`, `rejected`, etc.), non source de décision. |

### 1.3 `ContributionItem`

Unité élémentaire soumise, contrôlée, acceptée ou rejetée, intégrée et rémunérée. Une contribution contient **1..N** items.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de l'élément. |
| `contributionId` | référence | Contribution parente. |
| `label` | texte | Libellé ou position de l'élément dans la soumission. |
| `itemType` | texte | Nature de l'élément (audio, image, annotation, tableau, etc.). |
| `currentRevisionId` | référence | Révision courante ; pointe vers l'unique révision courante. |
| `createdAt` | date | Date de création. |

La décision d'acceptation et l'éligibilité sont portées par la révision courante de l'item, pas par la contribution.

### 1.4 `ContributionRevision`

Version immuable d'un `ContributionItem`. Une correction crée une nouvelle révision.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la révision. |
| `itemId` | référence | Item concerné. |
| `revisionNumber` | entier | Numéro croissant par item. |
| `submittedAt` | date | Date de soumission de la révision. |
| `submittedBy` | référence | Compte `User` ayant soumis la révision. |
| `contentHash` | texte | Empreinte du contenu de la révision. |
| `changeReason` | texte | Motif de la révision (correction demandée, etc.). |
| `isCurrent` | booléen | Une seule révision courante par item. |
| `status` | énumération | `submitted`, `automated_check`, `awaiting_review`, `accepted`, `rejected`, `changes_requested`. |

### 1.5 `ContributionAsset`

Référence d'un fichier ou binaire attaché à une révision.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de l'asset. |
| `revisionId` | référence | Révision qui référence l'asset. |
| `storageRef` | texte | Référence dans le système de stockage. |
| `mimeType` | texte | Type de média. |
| `sizeBytes` | entier | Taille du fichier. |
| `sha256` | texte | Empreinte d'intégrité. |
| `metadata` | texte / structure | Métadonnées utiles (durée, dimensions, etc.). |

### 1.6 Contrôles et décision

| Entité | Champs conceptuels principaux | Portée |
|---|---|---|
| `ValidationRun` | `id`, `contributionRevisionId`, `validationRuleSetVersionId`, `status`, `startedAt`, `finishedAt`, `resultSummary` | Une révision d'item. |
| `ValidationResult` | `id`, `validationRunId`, `ruleCode`, `severity`, `passed`, `evidence` | Résultat d'une règle pour un run. |
| `ReviewAssignment` | `id`, `contributionRevisionId`, `reviewerUserId`, `reviewRound`, `assignedBy`, `assignedAt`, `status` | Affectation d'un reviewer à une révision précise (§9). |
| `Review` | `id`, `reviewAssignmentId`, `reviewerUserId`, `contributionRevisionId`, `findings`, `recommendation`, `submittedAt` | Revue produite dans le cadre d'une affectation (§9). |
| `ReviewDecision` | `id`, `contributionRevisionId`, `reviewAssignmentId`, `reviewerUserId`, `reviewRound`, `decision`, `motivation`, `decidedAt`, `status`, `appealId` (optionnel) | Décision motivée d'un tour de revue ; l'historique des décisions et recours est conservé (§9). |

### 1.7 `Payable`

Somme due pour un item accepté et éligible. Un item accepté crée au plus un payable actif ; une contribution peut générer 0..N payables.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant du payable. |
| `contributionItemId` | référence | Item accepté à l'origine de la somme due. |
| `acceptedRevisionId` | référence | Révision acceptée qui justifie le payable. |
| `beneficiaryUserId` | référence | Bénéficiaire (contributeur). |
| `amount` | montant | Montant dû. |
| `currency` | texte | Devise explicite. |
| `compensationRuleVersionId` | référence | Version du barème appliquée. |
| `status` | énumération | `pending`, `eligible`, `batched`, `settled`, etc. |

## 2. Personnes concernées, bases juridiques et consentement (#5)

### 2.1 `DataSubject`

Personne à laquelle se rapportent les données, distincte du compte `User` contributeur.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID pseudonymisé | Identifiant d'exploitation, sans identité directe. |
| `identityRef` | référence restreinte (optionnelle) | Lien chiffré vers un espace d'identité séparé ; non exporté avec les contenus. |
| `createdAt` | date | Date de création de la référence. |

### 2.2 `LegalBasis`

Fondement juridique documenté d'un traitement ; le consentement n'est pas l'unique fondement possible.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant. |
| `dataSubjectId` | référence | Personne concernée (le cas échéant). |
| `basisType` | énumération | Consentement, contrat, obligation légale, intérêt légitime, mission d'intérêt public, etc. |
| `purpose` | texte | Finalité du traitement. |
| `scope` | texte | Portée des données et usages. |
| `jurisdiction` | texte | Juridiction ou cadre applicable. |
| `validFrom` / `validTo` | dates | Période de validité. |
| `evidenceRef` | référence | Preuve ou référence documentaire. |
| `assessmentSummary` | texte | Synthèse de l'analyse ou de l'appréciation. |

### 2.3 `ConsentRecord`

Détail probatoire lorsqu'un traitement repose sur le consentement.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant. |
| `dataSubjectId` | référence | Personne concernée. |
| `legalBasisId` | référence (optionnelle) | Base juridique associée. |
| `status` | énumération | `active`, `withdrawn`, `expired`, `refused`, `superseded`. |
| `evidenceRef` | référence | Preuve du consentement (formulaire, enregistrement, horodatage, canal). |
| `scope` | texte | Périmètre : finalités, catégories de données, usages, territoire. |
| `purposes` | liste | Finalités autorisées. |
| `noticeVersion` / `consentVersion` | texte | Versions de la notice et du consentement. |
| `noticeLanguage` | texte | Langue de la notice et du consentement. |
| `collectedAt` | date | Date de recueil. |
| `collectedBy` | référence | Acteur ou canal de recueil. |
| `validFrom` / `validTo` | dates | Début et fin de validité. |

### 2.4 `ConsentCoverage`

Association entre un consentement et les items ou révisions couverts.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant. |
| `consentRecordId` | référence | Consentement concerné. |
| `contributionItemId` | référence | Item couvert. |
| `contributionRevisionId` | référence (optionnelle) | Révision couverte lorsque la portée est plus fine. |
| `scopeNote` | texte | Précision de portée. |

Les enregistrements de dataset sont reliés au consentement par la chaîne de provenance (item → révision → source → record).

### 2.5 `ConsentWithdrawal`

Retrait total ou partiel d'un consentement ; ne supprime ni le `ConsentRecord` ni l'historique.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant. |
| `consentRecordId` | référence | Consentement retiré ou limité. |
| `dataSubjectRequestId` | référence (optionnelle) | Demande à l'origine du retrait. |
| `requestedAt` / `effectiveAt` | dates | Date de demande et date d'effet. |
| `channel` | texte | Canal de la demande. |
| `evidenceRef` | référence | Preuve ou trace de la demande. |
| `scope` | texte | Retrait total ou partiel (précision). |
| `status` | énumération | État de traitement. |
| `processedAt` | date | Date de traitement effectif. |

### 2.6 `DataSubjectRequest`

Demande d'exercice des droits (accès, rectification, effacement, limitation, portabilité, retrait).

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant. |
| `dataSubjectId` | référence | Personne concernée. |
| `requestType` | énumération | Type de demande. |
| `receivedAt` / `verifiedAt` | dates | Réception et vérification d'identité. |
| `dueDate` | date | Échéance de traitement le cas échéant. |
| `status` | énumération | État d'avancement. |
| `resolutionSummary` | texte | Résolution apportée et références de preuve. |
| `closedAt` | date | Clôture. |

## 3. Provenance des enregistrements et transformations (#4)

### 3.1 `DatasetRecordSource`

Relation de provenance append-only entre un `DatasetRecord` et une source précise. Un enregistrement possède **1..N** sources.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la source. |
| `datasetId` | référence | Dataset contenant l'enregistrement. |
| `recordId` | référence | `DatasetRecord` concerné. |
| `contributionItemId` | référence | `ContributionItem` source. |
| `contributionRevisionId` | référence | Révision précise de l'item source. |
| `contributionAssetId` | référence (optionnelle) | Asset précis lorsque la source est un fichier. |
| `campaignId` | référence | Campagne d'origine, conservée pour la traçabilité. |
| `taskId` | référence | Tâche d'origine, conservée pour la traçabilité. |
| `sourceFingerprint` | texte | Empreinte ou identifiant de l'objet source. |
| `transformationRunId` | référence (optionnelle) | Exécution de transformation ayant consommé la source. |
| `inheritedRightsSnapshot` | référence / structure | Photographie des droits et restrictions hérités au moment de l'intégration. |
| `integratedAt` | date | Date d'intégration. |
| `integratedBy` | référence | Acteur de l'intégration. |

### 3.2 Transformations

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `Transformation` | `id`, `code`, `name`, `description` | Définition logique d'une transformation. |
| `TransformationVersion` | `id`, `transformationId`, `versionNumber`, `implementationRef`, `codeHash`, `parametersSchema`, `publishedAt` | Version exacte et reproductible d'une transformation. |
| `TransformationRun` | `id`, `transformationVersionId`, `executedAt`, `executedBy`, `parametersHash`, `status`, `inputFingerprint`, `outputFingerprint` | Exécution d'une version de transformation sur un ensemble de sources. |
| `ProvenanceStatusEvent` | `id`, `datasetRecordSourceId` (optionnel), `datasetRecordId` (optionnel), `eventType`, `reason`, `actor`, `occurredAt`, `evidenceRef` | Événement append-only de restriction, invalidation, retrait ou rétablissement. |

Lorsqu'une transformation combine plusieurs sources, les `DatasetRecordSource` concernés partagent le même `TransformationRun`. Un événement `restricted`, `invalidated` ou `withdrawn` ne supprime aucune source : il restreint l'enregistrement et ses dérivés.

## 4. Paiement par lots, tentatives et règlements (#6)

### 4.1 `PaymentBatch`

Regroupement opérationnel homogène : **un seul moyen/canal de paiement et une seule devise par lot**.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant du lot. |
| `status` | énumération | `draft`, `queued`, `processing`, `completed`, `partially_completed`, `failed`, `cancelled`. |
| `currency` | texte | Devise unique du lot. |
| `payoutChannel` | texte / référence | Moyen ou canal de paiement unique du lot. |
| `externalBatchReference` | texte (optionnel) | Référence externe de soumission groupée. |
| `createdBy` | référence | Acteur créateur du lot. |
| `createdAt` / `closedAt` | dates | Création et clôture. |

### 4.2 `PaymentBatchItem`

Rattachement d'un `Payable` entier à un lot. Un payable ne peut figurer que dans un seul lot actif à la fois ; il peut avoir un historique d'items dans des lots clôturés.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de l'item de lot. |
| `batchId` | référence | Lot parent. |
| `payableId` | référence | Payable rattaché (non fractionné). |
| `beneficiaryUserId` | référence | Bénéficiaire du paiement. |
| `amountDue` | montant | Montant dû. |
| `currency` | texte | Devise. |
| `feeAmount` | montant | Frais explicites (0 par défaut). |
| `feeBearer` | énumération | Bénéficiaire, commanditaire ou plateforme. |
| `netAmount` | montant | Montant net réglé au bénéficiaire après frais applicables. |
| `status` | énumération | `pending`, `queued`, `processing`, `settled`, `failed`, `cancelled`. |

### 4.3 `PaymentAttempt`

Tentative d'exécution sur un seul `PaymentBatchItem`.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la tentative. |
| `batchItemId` | référence | Item de lot ciblé. |
| `attemptNumber` | entier | Rang de la tentative pour cet item. |
| `idempotencyKey` | texte | Clé d'idempotence unique (item + rang). |
| `externalReference` | texte (optionnel) | Référence externe de l'opérateur. |
| `amount` | montant | Montant demandé à l'exécution. |
| `currency` | texte | Devise. |
| `beneficiaryUserId` | référence | Bénéficiaire. |
| `status` | énumération | `queued`, `processing`, `succeeded`, `failed`, `unknown`. |
| `requestedAt` / `completedAt` | dates | Exécution. |
| `failureReason` / `evidenceRef` | texte / référence | Motif d'échec ou preuve. |

### 4.4 `Settlement`, `PaymentReconciliation`, `PaymentReversal`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `Settlement` | `id`, `batchItemId`, `payableId`, `beneficiaryUserId`, `settledAmount`, `feeAmount`, `currency`, `externalReference`, `confirmedAt`, `evidenceRef`, `status` (`confirmed`, `reconciled`) | Confirmation du règlement effectif ; **au plus un settlement confirmé par `PaymentBatchItem`**. |
| `PaymentReconciliation` | `id`, `settlementId`, `providerReference`, `reconciledAt`, `reconciledBy`, `status`, `differenceAmount`, `evidenceRef` | Rapprochement entre tentative, settlement et relevé de l'opérateur. |
| `PaymentReversal` | `id`, `settlementId`, `amount`, `currency`, `reason`, `evidenceRef`, `createdAt`, `status` | Remboursement ou correction d'un règlement ; crée une écriture compensatoire sans modifier le settlement. |

## 5. Droits et restrictions (#7)

Les droits d'exploitation des données sont distincts des permissions d'administration du workspace. Actions modélisées : `access`, `processing`, `redistribution`, `commercial_exploitation`.

### 5.1 `RightsGrant`

Autorisation accordée sur une source, un enregistrement, un dataset ou une version.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant du droit. |
| `scopeType` | énumération | `source`, `record`, `dataset` ou `version`. |
| `scopeId` | référence | Entité ciblée (item, révision, asset, record, dataset ou version). |
| `holderId` | référence | Titulaire du droit. |
| `beneficiaryId` | référence | Bénéficiaire de l'autorisation. |
| `actions` | liste | Sous-ensemble de `access`, `processing`, `redistribution`, `commercial_exploitation`. |
| `purposes` | liste | Finalités autorisées. |
| `territories` | liste | Territoires autorisés. |
| `validFrom` / `validTo` | dates | Durée de validité. |
| `conditions` | texte / liste | Conditions (attribution, partage à l'identique, etc.). |
| `status` | énumération | `draft`, `active`, `suspended`, `revoked`, `expired`. |
| `revokedAt` / `revokedBy` / `revocationReason` | date / référence / texte | Révocation éventuelle. |
| `evidenceId` | référence | `RightsEvidence` justificative (1..N). |

### 5.2 `UsageRestriction`

Restriction ou interdiction applicable à une source, un enregistrement, un dataset ou une version.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la restriction. |
| `scopeType` / `scopeId` | énumération / référence | Niveau et entité ciblés. |
| `actions` | liste | Actions restreintes ou interdites. |
| `restriction` | texte | Nature de la restriction. |
| `purposes` / `territories` | listes | Périmètre de la restriction. |
| `validFrom` / `validTo` | dates | Durée de validité. |
| `conditions` | texte / liste | Conditions associées. |
| `reason` | texte | Motif. |
| `status` | énumération | `active`, `suspended`, `revoked`, `expired`. |
| `evidenceId` | référence (optionnelle) | Preuve justificative. |
| `createdBy` | référence | Acteur ayant posé la restriction. |

### 5.3 `RightsEvidence` et `DatasetLicense`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `RightsEvidence` | `id`, `evidenceType`, `reference`, `redactedSummary`, `storageRef`, `accessRestriction`, `validFrom`, `validTo`, `createdAt` | Référence un contrat, une licence, un consentement ou une base juridique ; le document complet reste à accès restreint, seul un résumé non sensible est exposé. |
| `DatasetLicense` | `id`, `datasetId`, `versionId` (optionnel), `licenseCode`, `termsRef`, `permittedActions`, `conditions`, `attribution`, `validFrom`, `validTo`, `evidenceId` | Licence de distribution du dataset ou d'une version ; elle ne peut jamais élargir les droits des sources. |

### 5.4 `RightsEvaluation` et `VersionRightsSnapshot`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `RightsEvaluation` | `id`, `targetType`, `targetId`, `requestedActions`, `purpose`, `territory`, `recipientId` (optionnel), `evaluatedAt`, `evaluatedBy`, `outcome` (`allowed`, `denied`, `conflict`), `reasons`, `appliedGrantIds`, `appliedRestrictionIds` | Évaluation tracée des droits pour un usage ; bloquante pour un export. |
| `VersionRightsSnapshot` | `id`, `datasetVersionId`, `evaluatedAt`, `evaluatedBy`, `outcomeSummary`, `snapshotHash` | Photographie figée des autorisations appliquées lors de la publication d'une version ; liée aux évaluations par enregistrement. |

## 6. Rôles de campagne et autorisations (#8)

### 6.1 `Campaign`

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la campagne. |
| `code` | texte | Code de campagne. |
| `title` | texte | Intitulé. |
| `initiatorType` | énumération | `platform`, `user` ou `workspace`. |
| `initiatorUserId` | référence (optionnelle) | Utilisateur initiateur. |
| `initiatorWorkspaceId` | référence (optionnelle) | Workspace ou organisation initiatrice. |
| `createdByUserId` | référence | Compte `User` créateur technique. |
| `responsibleWorkspaceId` | référence | Workspace responsable unique, obligatoire. |
| `status` | énumération | État de la campagne. |
| `createdAt` | date | Date de création. |

### 6.2 `CampaignManagerAssignment`

Mandat explicite et révocable de gestion de campagne.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant du mandat. |
| `campaignId` | référence | Campagne concernée. |
| `userId` | référence | Gestionnaire mandaté. |
| `scope` | texte / liste | Périmètre de gestion délégué. |
| `assignedBy` | référence | Acteur du workspace responsable ayant mandaté. |
| `assignedAt` | date | Début du mandat. |
| `expiresAt` | date (optionnelle) | Fin prévue. |
| `revokedAt` | date (optionnelle) | Révocation. |

### 6.3 `Sponsor`, `CampaignSponsor`, `CampaignAccessGrant`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `Sponsor` | `id`, `sponsorType` (`workspace`, `organization`, `person`), `name`, `contactRef` | Organisation ou personne sponsor. |
| `CampaignSponsor` | `id`, `campaignId`, `sponsorId`, `sponsorRole` (`funder`, `need_holder`, `both`), `committedAmount`, `currency`, `conditionsRef` | Association de 0..N sponsors à une campagne. |
| `CampaignAccessGrant` | `id`, `campaignId`, `beneficiaryType`, `beneficiaryId`, `permissions`, `scope`, `grantedBy`, `grantedAt`, `expiresAt`, `revokedAt`, `reason` | Autorisation explicite d'accès aux soumissions, résultats ou exports ; jamais déduite du financement. |

## 7. Versionnement des règles (#9)

Toute règle utilisée est une version immuable ; une modification crée une nouvelle version. Les versions sont non rétroactives et portent auteur, motif, date d'effet et approbation.

### 7.1 `CampaignRuleVersion`, `ValidationRuleSetVersion`, `CompensationRuleVersion`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `CampaignRuleVersion` | `id`, `campaignId`, `taskId` (optionnel), `versionNumber`, `rulesDefinition`, `reviewPolicy`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version des règles de campagne (politique, tâches, critères, nombre de reviewers requis par catégorie/risque). |
| `ValidationRuleSetVersion` | `id`, `campaignId`, `taskId` (optionnel), `versionNumber`, `rulesDefinition`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version d'un jeu de contrôles et règles de validation. |
| `CompensationRuleVersion` | `id`, `campaignId`, `taskId` (optionnel), `versionNumber`, `currency`, `unit`, `rateDefinition`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version d'un barème de rémunération. |

`status` : `draft`, `pending_approval`, `approved`, `active`, `superseded`. L'approbateur doit être le Workspace Owner ou un membre disposant d'une permission explicite d'approbation et différer de l'auteur. Une version utilisée n'est jamais supprimée.

### 7.2 Références de version dans les traitements

| Entité | Référence conservée |
|---|---|
| `Contribution` | `campaignRuleVersionId`, `validationRuleSetVersionId`, `compensationRuleVersionId` figées à la soumission. |
| `ValidationRun` | `validationRuleSetVersionId` exécutée, avec ses `ValidationResult`. |
| `Payable` | `compensationRuleVersionId` appliquée au calcul. |

Une réexécution avec une autre version crée un nouveau `ValidationRun`. Une nouvelle version ne s'applique qu'aux contributions créées après sa date d'effet.

## 8. Versions, manifestes et releases (#11)

### 8.1 `DatasetVersion` et `DatasetVersionManifest`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `DatasetVersion` | `id`, `datasetId`, `versionNumber`, `status`, `basedOnVersionId` (optionnel), `manifestId`, `rightsSnapshotId`, `createdAt`, `createdBy`, `validatedAt`, `validatedBy` | Snapshot complet et logique d'un dataset ; statuts `draft`, `validated`, `archived`. Une version `validated` est figée et immuable. |
| `DatasetVersionManifest` | `id`, `datasetVersionId`, `manifestHash`, `recordCount`, `entries`, `builtAt`, `builtBy` | Manifeste unique et déterministe : liste ordonnée des `DatasetVersionRecord`, empreintes et références des snapshots. |

### 8.2 `DatasetVersionRecord` et `DatasetVersionRecordStatusEvent`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `DatasetVersionRecord` | `id`, `datasetVersionId`, `datasetRecordId`, `recordFingerprint`, `contentRef`, `position`, `rightsEvaluationId` (optionnel) | Appartenance figée d'un enregistrement à une version, avec empreinte et référence au contenu immuable. |
| `DatasetVersionRecordStatusEvent` | `id`, `datasetVersionRecordId`, `eventType` (`restricted`, `withdrawn`, `takedown`, `reinstated`), `reason`, `sourceRef`, `actor`, `occurredAt`, `evidenceRef` | Événement append-only signalant une restriction ou un retrait sur un enregistrement d'une version passée, sans réécrire la version. |

### 8.3 `DatasetRelease`

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la release. |
| `datasetId` | référence | Dataset concerné. |
| `datasetVersionId` | référence | Version exacte publiée. |
| `datasetLicenseId` | référence | Licence de distribution applicable. |
| `distributionConditions` | structure / texte | Conditions de distribution (canal, mode, finalités, territoires, destinataires éventuels). |
| `rightsEvaluationId` | référence | Évaluation des droits applicable. |
| `status` | énumération | `draft`, `published`, `suspended`, `withdrawn`, `superseded`. |
| `publishedAt` / `publishedBy` | date / référence | Publication. |
| `suspendedAt` / `suspensionReason` | date / texte | Suspension éventuelle. |
| `withdrawnAt` / `withdrawalReason` | date / texte | Retrait ou takedown. |
| `supersedesReleaseId` | référence (optionnelle) | Release remplacée par celle-ci. |

Une release ne supprime jamais la version. Une correction crée une nouvelle version et une nouvelle release.

## 9. Revue, habilitations, conflits d'intérêts et recours (#10)

### 9.1 `ReviewerEligibility`

Habilitation d'un utilisateur à reviewer dans un périmètre donné.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de l'habilitation. |
| `userId` | référence | Reviewer habilité. |
| `scopeType` | énumération | `platform`, `workspace`, `campaign`, `task` ou `category`. |
| `scopeId` | référence | Périmètre d'habilitation. |
| `qualifications` | liste | Qualifications, catégories ou compétences reconnues. |
| `validFrom` / `validTo` | dates | Période de validité. |
| `status` | énumération | `active`, `suspended`, `revoked`, `expired`. |
| `grantedBy` / `grantedAt` | référence / date | Octroi initial. |
| `revokedAt` / `revocationReason` | date / texte | Retrait éventuel. |
| `restrictions` | texte / liste | Restrictions d'exercice (campagnes exclues, etc.). |

### 9.2 `ReviewAssignment`

Affectation explicite d'un reviewer à une révision, pour un tour de revue.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de l'affectation. |
| `contributionRevisionId` | référence | Révision exacte à examiner. |
| `reviewerUserId` | référence | Reviewer affecté. |
| `reviewRound` | énumération | `initial`, `second_reviewer`, `tie_breaker`, `appeal`. |
| `campaignRuleVersionId` | référence | Version de la politique de revue applicable. |
| `assignedBy` / `assignedAt` | référence / date | Affectation. |
| `dueAt` | date (optionnelle) | Échéance de revue. |
| `status` | énumération | `assigned`, `in_progress`, `submitted`, `completed`, `recused`, `reassigned`, `cancelled`. |
| `reassignmentOfId` | référence (optionnelle) | Affectation précédente récusée ou remplacée. |
| `appealId` | référence (optionnelle) | Recours à l'origine de ce tour. |

### 9.3 `Review` et `ReviewDecision`

| Entité | Champs conceptuels principaux | Rôle |
|---|---|---|
| `Review` | `id`, `reviewAssignmentId`, `reviewerUserId`, `contributionRevisionId`, `checklist`, `findings`, `recommendation` (`accept`, `reject`, `changes_requested`), `submittedAt`, `evidenceRef` | Analyse produite par le reviewer dans le cadre de son affectation. |
| `ReviewDecision` | `id`, `contributionRevisionId`, `reviewAssignmentId`, `reviewerUserId`, `reviewRound`, `decision` (`accepted`, `rejected`, `changes_requested`, `confirmed`, `overturned`, `remanded`), `motivation`, `decidedAt`, `status` (`effective`, `superseded_by_appeal`), `appealId` (optionnel), `supersedesDecisionId` (optionnel) | Décision motivée et historisée d'un tour de revue ; une décision d'appel ne supprime jamais la décision initiale. |

### 9.4 `ConflictOfInterestDeclaration`

Déclaration et traitement d'un lien pouvant affecter l'indépendance d'un reviewer.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant de la déclaration. |
| `reviewerUserId` | référence | Personne concernée. |
| `campaignId` | référence | Campagne concernée. |
| `reviewAssignmentId` | référence (optionnelle) | Affectation concernée. |
| `contributionRevisionId` | référence (optionnelle) | Révision concernée. |
| `relationshipType` | énumération | `personal`, `financial`, `employment`, `competitive`, `other`. |
| `description` | texte | Nature du lien et éléments utiles. |
| `declaredAt` / `declaredBy` | date / référence | Déclaration. |
| `status` | énumération | `declared`, `under_assessment`, `recused`, `cleared`. |
| `assessedBy` / `assessedAt` / `assessment` | référence / date / texte | Qualification du conflit. |
| `mitigation` | énumération | `recusal`, `reassignment`, `none`. |

### 9.5 `Appeal`

Recours motivé contre une décision finale de revue ; crée un nouveau tour sans effacer la décision initiale.

| Champ | Type conceptuel | Description |
|---|---|---|
| `id` | ID | Identifiant du recours. |
| `reviewDecisionId` | référence | Décision contestée. |
| `contributionRevisionId` | référence | Révision concernée. |
| `appellantUserId` | référence | Contributeur ou représentant autorisé. |
| `groundType` | énumération | `fact_error`, `rule_misapplication`, `procedural_irregularity`, `conflict_of_interest`, `new_evidence`, `other`. |
| `motivation` | texte | Motivation du recours. |
| `submittedAt` / `deadlineAt` | dates | Dépôt et limite applicable. |
| `status` | énumération | `submitted`, `under_review`, `decided`, `inadmissible`. |
| `admissibilityReason` | texte (optionnel) | Motif d'irrecevabilité ou de recevabilité. |
| `appealReviewAssignmentId` | référence (optionnelle) | Nouvelle affectation indépendante créée pour le recours. |
| `appealDecision` | énumération (optionnelle) | `confirmed`, `overturned`, `remanded`. |
| `decidedBy` / `decidedAt` | référence / date | Décision du recours. |
| `decisionMotivation` | texte | Motivation de la décision d'appel. |

## 10. Cardinalités de référence

| Relation | Cardinalité |
|---|---|
| `Campaign` — `CampaignTask` | 1 — 0..N |
| `CampaignTask` — `Contribution` | 1 — 0..N |
| `Contribution` — `ContributionItem` | 1 — 1..N |
| `ContributionItem` — `ContributionRevision` | 1 — 1..N (une seule courante) |
| `ContributionRevision` — `ContributionAsset` | 1 — 0..N |
| `ContributionRevision` — `ValidationRun` | 1 — 0..N |
| `ContributionRevision` — `ReviewAssignment` / `ReviewDecision` | 1 — 0..N |
| `ContributionItem` — `Payable` | 1 — 0..1 actif |
| `DataSubject` — `LegalBasis` | 1 — 0..N |
| `DataSubject` — `ConsentRecord` | 1 — 0..N |
| `LegalBasis` — `ConsentRecord` | 0..1 — 0..N |
| `ConsentRecord` — `ConsentCoverage` | 1 — 0..N |
| `ConsentCoverage` — `ContributionItem` | 0..N — 1 |
| `ConsentRecord` — `ConsentWithdrawal` | 1 — 0..N |
| `DataSubject` — `DataSubjectRequest` | 1 — 0..N |
| `DatasetRecord` — `DatasetRecordSource` | 1 — 1..N |
| `DatasetRecordSource` — `ContributionItem` | N — 1 |
| `DatasetRecordSource` — `ContributionRevision` | N — 1 |
| `DatasetRecordSource` — `ContributionAsset` | N — 0..1 |
| `TransformationRun` — `DatasetRecordSource` | 0..1 — 1..N |
| `DatasetRecordSource` — `ProvenanceStatusEvent` | 1 — 0..N |
| `PaymentBatch` — `PaymentBatchItem` | 1 — 1..N |
| `Payable` — `PaymentBatchItem` | 1 — 0..N historique (1 actif max) |
| `PaymentBatchItem` — `PaymentAttempt` | 1 — 1..N |
| `PaymentBatchItem` — `Settlement` | 1 — 0..1 confirmé |
| `Settlement` — `PaymentReconciliation` | 1 — 0..N |
| `Settlement` — `PaymentReversal` | 1 — 0..N |
| `Campaign` — `User` (créateur) | N — 1 |
| `Campaign` — `Workspace` (responsable) | N — 1 |
| `Campaign` — `CampaignSponsor` | 1 — 0..N |
| `Campaign` — `CampaignManagerAssignment` | 1 — 0..N |
| `Campaign` — `CampaignAccessGrant` | 1 — 0..N |
| `CampaignManagerAssignment` — `User` | N — 1 |
| `CampaignSponsor` — `Sponsor` | N — 1 |
| `DatasetVersion` — `VersionRightsSnapshot` | 1 — 1 |
| `VersionRightsSnapshot` — `RightsEvaluation` | 1 — 1..N |
| `RightsGrant` — `RightsEvidence` | 0..N — 1..N |
| `UsageRestriction` — `RightsEvidence` | 0..N — 0..N |
| `Campaign` — `CampaignRuleVersion` | 1 — 0..N |
| `Campaign` — `ValidationRuleSetVersion` | 1 — 0..N |
| `Campaign` — `CompensationRuleVersion` | 1 — 0..N |
| `Contribution` — `CampaignRuleVersion` | N — 1 |
| `Contribution` — `ValidationRuleSetVersion` | N — 1 |
| `Contribution` — `CompensationRuleVersion` | N — 1 |
| `ValidationRun` — `ValidationRuleSetVersion` | N — 1 |
| `Payable` — `CompensationRuleVersion` | N — 1 |
| `DatasetVersion` — `DatasetVersionManifest` | 1 — 1 |
| `DatasetVersionManifest` — `DatasetVersionRecord` | 1 — 1..N |
| `DatasetVersionRecord` — `DatasetRecord` | N — 1 |
| `DatasetVersion` — `DatasetRelease` | 1 — 0..N |
| `DatasetRelease` — `DatasetLicense` | N — 1 |
| `DatasetVersionRecord` — `DatasetVersionRecordStatusEvent` | 1 — 0..N |
| `User` — `ReviewerEligibility` | 1 — 0..N |
| `ReviewAssignment` — `User` (reviewer) | N — 1 |
| `ReviewAssignment` — `CampaignRuleVersion` | N — 1 |
| `ReviewAssignment` — `Review` / `ReviewDecision` | 1 — 0..N |
| `ReviewDecision` — `Appeal` | 1 — 0..1 |
| `Appeal` — `ReviewAssignment` (nouveau tour) | 1 — 1..N |
| `User` — `ConflictOfInterestDeclaration` | 1 — 0..N |
| `ConflictOfInterestDeclaration` — `ReviewAssignment` | 0..N — 0..1 |

## 11. Hors périmètre de cet extrait

- Les cardinalités définitives, contraintes d'intégrité et le schéma physique restent à préciser avant l'implémentation.
