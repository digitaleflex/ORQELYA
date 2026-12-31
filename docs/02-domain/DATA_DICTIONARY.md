# ORQELYA — Dictionnaire conceptuel du domaine Data

**Version :** 0.2 — extrait issu des décisions #3 à #6  
**Statut :** dictionnaire conceptuel ; aucun type physique, clé technique ou schéma SQL n'est défini ici  
**Références :** [Spécification fonctionnelle du domaine](DOMAIN_SPECIFICATION.md) · [Atlas des schémas métier](DOMAIN_DIAGRAMS.md)

Ce dictionnaire fixe le vocabulaire des entités touchées par les décisions sur l'unité de travail, la personne concernée, la provenance des enregistrements et le paiement par lots. Les types sont conceptuels (`ID`, `texte`, `date`, `booléen`, `montant`, `référence`). Les contraintes définitives seront précisées avant le schéma relationnel.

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
| `ReviewAssignment` | `id`, `contributionRevisionId`, `reviewerUserId`, `assignedBy`, `assignedAt`, `status` | Une révision d'item. |
| `ReviewDecision` | `id`, `contributionRevisionId`, `reviewAssignmentId`, `reviewerUserId`, `decision`, `motivation`, `decidedAt` | Une révision d'item ; une décision par item. |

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

## 5. Cardinalités de référence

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

## 6. Hors périmètre de cet extrait

- La combinaison des licences et restrictions relève de l'issue #7.
- La séparation des rôles campagne, sponsor et workspace relève de l'issue #8.
- Le versionnement des règles de campagne, validation et rémunération relève de l'issue #9.
- L'affectation des reviewers, les conflits d'intérêts et les recours relèvent de l'issue #10.
- La sémantique des versions et releases de datasets relève de l'issue #11.
