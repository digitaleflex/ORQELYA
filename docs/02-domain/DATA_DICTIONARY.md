# ORQELYA — Conceptual dictionary of the Data domain

**Version:** 0.5 — excerpt from decisions #3 to #11
**Status:** conceptual dictionary; no physical type, technical key or SQL schema is defined here
**References:** [Domain functional specification](DOMAIN_SPECIFICATION.md) · [Business and domain diagram atlas](DOMAIN_DIAGRAMS.md)

This dictionary fixes the vocabulary of the entities affected by decisions on the work unit, the data subject, record provenance, batch payment, rights, campaign roles, rule versioning, dataset versions/releases and human review. Types are conceptual (`ID`, `text`, `date`, `boolean`, `amount`, `reference`). Final constraints will be specified before the relational schema.

## 1. Work unit, contributions and revisions (#3)

### 1.1 `CampaignTask`

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Task identifier. |
| `campaignId` | reference | Campaign to which the task belongs. |
| `code` | text | Readable code unique within the campaign. |
| `title` | text | Task title. |
| `instructions` | text | Instructions for the contributor. |
| `workUnitDefinition` | text | Definition of the expected elementary unit (audio file, JSON annotation per image, etc.). |
| `qualityCriteria` | text / reference | Acceptance and control criteria. |
| `compensationRuleVersionId` | reference | Version of the pay scale applicable to the task (versioned by #9). |
| `status` | enumeration | Task state. |

### 1.2 `Contribution`

Submission envelope created by a contributor for **a single** `CampaignTask`.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Contribution identifier. |
| `taskId` | reference | Task satisfied; determines the campaign. |
| `campaignId` | reference | Campaign of the task (derived, kept for reading). |
| `contributorUserId` | reference | `User` account that authored the submission. |
| `submittedAt` | date | Submission date. |
| `campaignRuleVersionId` | reference | Version of the campaign rules frozen at submission. |
| `validationRuleSetVersionId` | reference | Version of the validation rule set frozen at submission. |
| `compensationRuleVersionId` | reference | Version of the compensation pay scale frozen at submission. |
| `aggregateStatus` | derived enumeration | Aggregate state computed from the items (`partially_accepted`, `accepted`, `rejected`, etc.), not a source of decision. |

### 1.3 `ContributionItem`

Elementary unit submitted, checked, accepted or rejected, integrated and compensated. A contribution contains **1..N** items.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Item identifier. |
| `contributionId` | reference | Parent contribution. |
| `label` | text | Label or position of the item in the submission. |
| `itemType` | text | Nature of the item (audio, image, annotation, table, etc.). |
| `currentRevisionId` | reference | Current revision; points to the single current revision. |
| `createdAt` | date | Creation date. |

The acceptance decision and eligibility are carried by the item's current revision, not by the contribution.

### 1.4 `ContributionRevision`

Immutable version of a `ContributionItem`. A correction creates a new revision.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Revision identifier. |
| `itemId` | reference | Item concerned. |
| `revisionNumber` | integer | Increasing number per item. |
| `submittedAt` | date | Date the revision was submitted. |
| `submittedBy` | reference | `User` account that submitted the revision. |
| `contentHash` | text | Fingerprint of the revision content. |
| `changeReason` | text | Reason for the revision (requested correction, etc.). |
| `isCurrent` | boolean | A single current revision per item. |
| `status` | enumeration | `submitted`, `automated_check`, `awaiting_review`, `accepted`, `rejected`, `changes_requested`. |

### 1.5 `ContributionAsset`

Reference to a file or binary attached to a revision.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Asset identifier. |
| `revisionId` | reference | Revision that references the asset. |
| `storageRef` | text | Reference in the storage system. |
| `mimeType` | text | Media type. |
| `sizeBytes` | integer | File size. |
| `sha256` | text | Integrity fingerprint. |
| `metadata` | text / structure | Useful metadata (duration, dimensions, etc.). |

### 1.6 Checks and decision

| Entity | Main conceptual fields | Scope |
|---|---|---|
| `ValidationRun` | `id`, `contributionRevisionId`, `validationRuleSetVersionId`, `status`, `startedAt`, `finishedAt`, `resultSummary` | One item revision. |
| `ValidationResult` | `id`, `validationRunId`, `ruleCode`, `severity`, `passed`, `evidence` | Result of a rule for a run. |
| `ReviewAssignment` | `id`, `contributionRevisionId`, `reviewerUserId`, `reviewRound`, `assignedBy`, `assignedAt`, `status` | Assignment of a reviewer to a precise revision (§9). |
| `Review` | `id`, `reviewAssignmentId`, `reviewerUserId`, `contributionRevisionId`, `findings`, `recommendation`, `submittedAt` | Review produced within an assignment (§9). |
| `ReviewDecision` | `id`, `contributionRevisionId`, `reviewAssignmentId`, `reviewerUserId`, `reviewRound`, `decision`, `motivation`, `decidedAt`, `status`, `appealId` (optional) | Reasoned decision of a review round; decision and appeal history is kept (§9). |

### 1.7 `Payable`

Amount due for an accepted and eligible item. An accepted item creates at most one active payable; a contribution may generate 0..N payables.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Payable identifier. |
| `contributionItemId` | reference | Accepted item that originated the amount due. |
| `acceptedRevisionId` | reference | Accepted revision that justifies the payable. |
| `beneficiaryUserId` | reference | Beneficiary (contributor). |
| `amount` | amount | Amount due. |
| `currency` | text | Explicit currency. |
| `compensationRuleVersionId` | reference | Version of the pay scale applied. |
| `status` | enumeration | `pending`, `eligible`, `batched`, `settled`, etc. |

## 2. Data subjects, legal bases and consent (#5)

### 2.1 `DataSubject`

Person to whom the data relates, distinct from the contributor `User` account.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | pseudonymized ID | Operational identifier, without direct identity. |
| `identityRef` | restricted reference (optional) | Encrypted link to a separate identity space; not exported with the content. |
| `createdAt` | date | Date the reference was created. |

### 2.2 `LegalBasis`

Documented legal basis for a processing operation; consent is not the only possible basis.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Identifier. |
| `dataSubjectId` | reference | Data subject (where applicable). |
| `basisType` | enumeration | Consent, contract, legal obligation, legitimate interest, public-interest mission, etc. |
| `purpose` | text | Purpose of the processing. |
| `scope` | text | Scope of data and uses. |
| `jurisdiction` | text | Applicable jurisdiction or framework. |
| `validFrom` / `validTo` | dates | Validity period. |
| `evidenceRef` | reference | Evidence or documentary reference. |
| `assessmentSummary` | text | Summary of the assessment or analysis. |

### 2.3 `ConsentRecord`

Evidentiary detail when a processing operation relies on consent.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Identifier. |
| `dataSubjectId` | reference | Data subject. |
| `legalBasisId` | reference (optional) | Associated legal basis. |
| `status` | enumeration | `active`, `withdrawn`, `expired`, `refused`, `superseded`. |
| `evidenceRef` | reference | Proof of consent (form, recording, timestamp, channel). |
| `scope` | text | Perimeter: purposes, data categories, uses, territory. |
| `purposes` | list | Authorized purposes. |
| `noticeVersion` / `consentVersion` | text | Versions of the notice and the consent. |
| `noticeLanguage` | text | Language of the notice and the consent. |
| `collectedAt` | date | Collection date. |
| `collectedBy` | reference | Actor or collection channel. |
| `validFrom` / `validTo` | dates | Start and end of validity. |

### 2.4 `ConsentCoverage`

Association between a consent and the items or revisions covered.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Identifier. |
| `consentRecordId` | reference | Consent concerned. |
| `contributionItemId` | reference | Item covered. |
| `contributionRevisionId` | reference (optional) | Revision covered when the scope is finer. |
| `scopeNote` | text | Scope clarification. |

Dataset records are linked to consent through the provenance chain (item → revision → source → record).

### 2.5 `ConsentWithdrawal`

Total or partial withdrawal of a consent; deletes neither the `ConsentRecord` nor the history.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Identifier. |
| `consentRecordId` | reference | Consent withdrawn or limited. |
| `dataSubjectRequestId` | reference (optional) | Request that originated the withdrawal. |
| `requestedAt` / `effectiveAt` | dates | Request date and effective date. |
| `channel` | text | Request channel. |
| `evidenceRef` | reference | Evidence or trace of the request. |
| `scope` | text | Total or partial withdrawal (detail). |
| `status` | enumeration | Processing state. |
| `processedAt` | date | Date effectively processed. |

### 2.6 `DataSubjectRequest`

Request to exercise rights (access, rectification, erasure, restriction, portability, withdrawal).

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Identifier. |
| `dataSubjectId` | reference | Data subject. |
| `requestType` | enumeration | Type of request. |
| `receivedAt` / `verifiedAt` | dates | Receipt and identity verification. |
| `dueDate` | date | Processing deadline where applicable. |
| `status` | enumeration | Progress state. |
| `resolutionSummary` | text | Resolution provided and evidence references. |
| `closedAt` | date | Closure. |

## 3. Record provenance and transformations (#4)

### 3.1 `DatasetRecordSource`

Append-only provenance relationship between a `DatasetRecord` and a precise source. A record has **1..N** sources.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Source identifier. |
| `datasetId` | reference | Dataset containing the record. |
| `recordId` | reference | `DatasetRecord` concerned. |
| `contributionItemId` | reference | Source `ContributionItem`. |
| `contributionRevisionId` | reference | Precise revision of the source item. |
| `contributionAssetId` | reference (optional) | Precise asset when the source is a file. |
| `campaignId` | reference | Original campaign, kept for traceability. |
| `taskId` | reference | Original task, kept for traceability. |
| `sourceFingerprint` | text | Fingerprint or identifier of the source object. |
| `transformationRunId` | reference (optional) | Transformation execution that consumed the source. |
| `inheritedRightsSnapshot` | reference / structure | Snapshot of rights and restrictions inherited at integration time. |
| `integratedAt` | date | Integration date. |
| `integratedBy` | reference | Integration actor. |

### 3.2 Transformations

| Entity | Main conceptual fields | Role |
|---|---|---|
| `Transformation` | `id`, `code`, `name`, `description` | Logical definition of a transformation. |
| `TransformationVersion` | `id`, `transformationId`, `versionNumber`, `implementationRef`, `codeHash`, `parametersSchema`, `publishedAt` | Exact and reproducible version of a transformation. |
| `TransformationRun` | `id`, `transformationVersionId`, `executedAt`, `executedBy`, `parametersHash`, `status`, `inputFingerprint`, `outputFingerprint` | Execution of a transformation version on a set of sources. |
| `ProvenanceStatusEvent` | `id`, `datasetRecordSourceId` (optional), `datasetRecordId` (optional), `eventType`, `reason`, `actor`, `occurredAt`, `evidenceRef` | Append-only event of restriction, invalidation, withdrawal or reinstatement. |

When a transformation combines several sources, the `DatasetRecordSource` records concerned share the same `TransformationRun`. A `restricted`, `invalidated` or `withdrawn` event deletes no source: it restricts the record and its derivatives.

## 4. Batch payment, attempts and settlements (#6)

### 4.1 `PaymentBatch`

Homogeneous operational grouping: **a single payment channel and a single currency per batch**.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Batch identifier. |
| `status` | enumeration | `draft`, `queued`, `processing`, `completed`, `partially_completed`, `failed`, `cancelled`. |
| `currency` | text | Single currency of the batch. |
| `payoutChannel` | text / reference | Single payment channel of the batch. |
| `externalBatchReference` | text (optional) | External reference of the grouped submission. |
| `createdBy` | reference | Actor who created the batch. |
| `createdAt` / `closedAt` | dates | Creation and closure. |

### 4.2 `PaymentBatchItem`

Attachment of a whole `Payable` to a batch. A payable can appear in only one active batch at a time; it may have a history of items in closed batches.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Batch item identifier. |
| `batchId` | reference | Parent batch. |
| `payableId` | reference | Attached payable (not split). |
| `beneficiaryUserId` | reference | Payment beneficiary. |
| `amountDue` | amount | Amount due. |
| `currency` | text | Currency. |
| `feeAmount` | amount | Explicit fees (0 by default). |
| `feeBearer` | enumeration | Beneficiary, sponsor or platform. |
| `netAmount` | amount | Net amount settled to the beneficiary after applicable fees. |
| `status` | enumeration | `pending`, `queued`, `processing`, `settled`, `failed`, `cancelled`. |

### 4.3 `PaymentAttempt`

Execution attempt on a single `PaymentBatchItem`.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Attempt identifier. |
| `batchItemId` | reference | Target batch item. |
| `attemptNumber` | integer | Attempt rank for this item. |
| `idempotencyKey` | text | Unique idempotency key (item + rank). |
| `externalReference` | text (optional) | External operator reference. |
| `amount` | amount | Amount requested at execution. |
| `currency` | text | Currency. |
| `beneficiaryUserId` | reference | Beneficiary. |
| `status` | enumeration | `queued`, `processing`, `succeeded`, `failed`, `unknown`. |
| `requestedAt` / `completedAt` | dates | Execution. |
| `failureReason` / `evidenceRef` | text / reference | Failure reason or evidence. |

### 4.4 `Settlement`, `PaymentReconciliation`, `PaymentReversal`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `Settlement` | `id`, `batchItemId`, `payableId`, `beneficiaryUserId`, `settledAmount`, `feeAmount`, `currency`, `externalReference`, `confirmedAt`, `evidenceRef`, `status` (`confirmed`, `reconciled`) | Confirmation of the effective settlement; **at most one confirmed settlement per `PaymentBatchItem`**. |
| `PaymentReconciliation` | `id`, `settlementId`, `providerReference`, `reconciledAt`, `reconciledBy`, `status`, `differenceAmount`, `evidenceRef` | Reconciliation between attempt, settlement and operator statement. |
| `PaymentReversal` | `id`, `settlementId`, `amount`, `currency`, `reason`, `evidenceRef`, `createdAt`, `status` | Refund or correction of a settlement; creates a compensating entry without modifying the settlement. |

## 5. Rights and restrictions (#7)

Data exploitation rights are distinct from workspace administration permissions. Modeled actions: `access`, `processing`, `redistribution`, `commercial_exploitation`.

### 5.1 `RightsGrant`

Authorization granted on a source, a record, a dataset or a version.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Right identifier. |
| `scopeType` | enumeration | `source`, `record`, `dataset` or `version`. |
| `scopeId` | reference | Target entity (item, revision, asset, record, dataset or version). |
| `holderId` | reference | Holder of the right. |
| `beneficiaryId` | reference | Beneficiary of the authorization. |
| `actions` | list | Subset of `access`, `processing`, `redistribution`, `commercial_exploitation`. |
| `purposes` | list | Authorized purposes. |
| `territories` | list | Authorized territories. |
| `validFrom` / `validTo` | dates | Validity period. |
| `conditions` | text / list | Conditions (attribution, share-alike, etc.). |
| `status` | enumeration | `draft`, `active`, `suspended`, `revoked`, `expired`. |
| `revokedAt` / `revokedBy` / `revocationReason` | date / reference / text | Possible revocation. |
| `evidenceId` | reference | Supporting `RightsEvidence` (1..N). |

### 5.2 `UsageRestriction`

Restriction or prohibition applicable to a source, a record, a dataset or a version.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Restriction identifier. |
| `scopeType` / `scopeId` | enumeration / reference | Target level and entity. |
| `actions` | list | Actions restricted or prohibited. |
| `restriction` | text | Nature of the restriction. |
| `purposes` / `territories` | lists | Scope of the restriction. |
| `validFrom` / `validTo` | dates | Validity period. |
| `conditions` | text / list | Associated conditions. |
| `reason` | text | Reason. |
| `status` | enumeration | `active`, `suspended`, `revoked`, `expired`. |
| `evidenceId` | reference (optional) | Supporting evidence. |
| `createdBy` | reference | Actor who placed the restriction. |

### 5.3 `RightsEvidence` and `DatasetLicense`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `RightsEvidence` | `id`, `evidenceType`, `reference`, `redactedSummary`, `storageRef`, `accessRestriction`, `validFrom`, `validTo`, `createdAt` | References a contract, license, consent or legal basis; the full document remains under restricted access, only a non-sensitive summary is exposed. |
| `DatasetLicense` | `id`, `datasetId`, `versionId` (optional), `licenseCode`, `termsRef`, `permittedActions`, `conditions`, `attribution`, `validFrom`, `validTo`, `evidenceId` | Distribution license of the dataset or a version; it can never broaden the rights of the sources. |

### 5.4 `RightsEvaluation` and `VersionRightsSnapshot`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `RightsEvaluation` | `id`, `targetType`, `targetId`, `requestedActions`, `purpose`, `territory`, `recipientId` (optional), `evaluatedAt`, `evaluatedBy`, `outcome` (`allowed`, `denied`, `conflict`), `reasons`, `appliedGrantIds`, `appliedRestrictionIds` | Traced rights evaluation for a use; blocking for an export. |
| `VersionRightsSnapshot` | `id`, `datasetVersionId`, `evaluatedAt`, `evaluatedBy`, `outcomeSummary`, `snapshotHash` | Frozen snapshot of the authorizations applied when a version is published; linked to the evaluations per record. |

## 6. Campaign roles and authorizations (#8)

### 6.1 `Campaign`

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Campaign identifier. |
| `code` | text | Campaign code. |
| `title` | text | Title. |
| `initiatorType` | enumeration | `platform`, `user` or `workspace`. |
| `initiatorUserId` | reference (optional) | Initiating user. |
| `initiatorWorkspaceId` | reference (optional) | Initiating workspace or organization. |
| `createdByUserId` | reference | Technical creator `User` account. |
| `responsibleWorkspaceId` | reference | Single responsible workspace, mandatory. |
| `status` | enumeration | Campaign state. |
| `createdAt` | date | Creation date. |

### 6.2 `CampaignManagerAssignment`

Explicit and revocable campaign management mandate.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Mandate identifier. |
| `campaignId` | reference | Campaign concerned. |
| `userId` | reference | Mandated manager. |
| `scope` | text / list | Delegated management perimeter. |
| `assignedBy` | reference | Actor of the responsible workspace who mandated. |
| `assignedAt` | date | Start of the mandate. |
| `expiresAt` | date (optional) | Planned end. |
| `revokedAt` | date (optional) | Revocation. |

### 6.3 `Sponsor`, `CampaignSponsor`, `CampaignAccessGrant`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `Sponsor` | `id`, `sponsorType` (`workspace`, `organization`, `person`), `name`, `contactRef` | Sponsoring organization or person. |
| `CampaignSponsor` | `id`, `campaignId`, `sponsorId`, `sponsorRole` (`funder`, `need_holder`, `both`), `committedAmount`, `currency`, `conditionsRef` | Association of 0..N sponsors to a campaign. |
| `CampaignAccessGrant` | `id`, `campaignId`, `beneficiaryType`, `beneficiaryId`, `permissions`, `scope`, `grantedBy`, `grantedAt`, `expiresAt`, `revokedAt`, `reason` | Explicit authorization to access submissions, results or exports; never derived from funding. |

## 7. Rule versioning (#9)

Every rule used is an immutable version; a change creates a new version. Versions are non-retroactive and carry author, reason, effective date and approval.

### 7.1 `CampaignRuleVersion`, `ValidationRuleSetVersion`, `CompensationRuleVersion`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `CampaignRuleVersion` | `id`, `campaignId`, `taskId` (optional), `versionNumber`, `rulesDefinition`, `reviewPolicy`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version of campaign rules (policy, tasks, criteria, number of reviewers required per category/risk). |
| `ValidationRuleSetVersion` | `id`, `campaignId`, `taskId` (optional), `versionNumber`, `rulesDefinition`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version of a set of checks and validation rules. |
| `CompensationRuleVersion` | `id`, `campaignId`, `taskId` (optional), `versionNumber`, `currency`, `unit`, `rateDefinition`, `status`, `authorId`, `reason`, `effectiveFrom`, `approvedBy`, `approvedAt`, `supersedesId`, `createdAt` | Version of a compensation pay scale. |

`status`: `draft`, `pending_approval`, `approved`, `active`, `superseded`. The approver must be the Workspace Owner or a member with an explicit approval permission and must differ from the author. A used version is never deleted.

### 7.2 Version references in processing

| Entity | Retained reference |
|---|---|
| `Contribution` | `campaignRuleVersionId`, `validationRuleSetVersionId`, `compensationRuleVersionId` frozen at submission. |
| `ValidationRun` | `validationRuleSetVersionId` executed, with its `ValidationResult`. |
| `Payable` | `compensationRuleVersionId` applied to the calculation. |

A re-run with another version creates a new `ValidationRun`. A new version only applies to contributions created after its effective date.

## 8. Versions, manifests and releases (#11)

### 8.1 `DatasetVersion` and `DatasetVersionManifest`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `DatasetVersion` | `id`, `datasetId`, `versionNumber`, `status`, `basedOnVersionId` (optional), `manifestId`, `rightsSnapshotId`, `createdAt`, `createdBy`, `validatedAt`, `validatedBy` | Complete and logical snapshot of a dataset; statuses `draft`, `validated`, `archived`. A `validated` version is frozen and immutable. |
| `DatasetVersionManifest` | `id`, `datasetVersionId`, `manifestHash`, `recordCount`, `entries`, `builtAt`, `builtBy` | Single and deterministic manifest: ordered list of `DatasetVersionRecord`, fingerprints and snapshot references. |

### 8.2 `DatasetVersionRecord` and `DatasetVersionRecordStatusEvent`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `DatasetVersionRecord` | `id`, `datasetVersionId`, `datasetRecordId`, `recordFingerprint`, `contentRef`, `position`, `rightsEvaluationId` (optional) | Frozen membership of a record in a version, with fingerprint and reference to immutable content. |
| `DatasetVersionRecordStatusEvent` | `id`, `datasetVersionRecordId`, `eventType` (`restricted`, `withdrawn`, `takedown`, `reinstated`), `reason`, `sourceRef`, `actor`, `occurredAt`, `evidenceRef` | Append-only event signaling a restriction or withdrawal on a record of a past version, without rewriting the version. |

### 8.3 `DatasetRelease`

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Release identifier. |
| `datasetId` | reference | Dataset concerned. |
| `datasetVersionId` | reference | Exact version published. |
| `datasetLicenseId` | reference | Applicable distribution license. |
| `distributionConditions` | structure / text | Distribution conditions (channel, mode, purposes, territories, possible recipients). |
| `rightsEvaluationId` | reference | Applicable rights evaluation. |
| `status` | enumeration | `draft`, `published`, `suspended`, `withdrawn`, `superseded`. |
| `publishedAt` / `publishedBy` | date / reference | Publication. |
| `suspendedAt` / `suspensionReason` | date / text | Possible suspension. |
| `withdrawnAt` / `withdrawalReason` | date / text | Withdrawal or takedown. |
| `supersedesReleaseId` | reference (optional) | Release replaced by this one. |

A release never deletes the version. A correction creates a new version and a new release.

## 9. Review, eligibility, conflicts of interest and appeals (#10)

### 9.1 `ReviewerEligibility`

Authorization of a user to review within a given perimeter.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Eligibility identifier. |
| `userId` | reference | Authorized reviewer. |
| `scopeType` | enumeration | `platform`, `workspace`, `campaign`, `task` or `category`. |
| `scopeId` | reference | Eligibility perimeter. |
| `qualifications` | list | Recognized qualifications, categories or skills. |
| `validFrom` / `validTo` | dates | Validity period. |
| `status` | enumeration | `active`, `suspended`, `revoked`, `expired`. |
| `grantedBy` / `grantedAt` | reference / date | Initial grant. |
| `revokedAt` / `revocationReason` | date / text | Possible withdrawal. |
| `restrictions` | text / list | Practice restrictions (excluded campaigns, etc.). |

### 9.2 `ReviewAssignment`

Explicit assignment of a reviewer to a revision, for a review round.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Assignment identifier. |
| `contributionRevisionId` | reference | Exact revision to examine. |
| `reviewerUserId` | reference | Assigned reviewer. |
| `reviewRound` | enumeration | `initial`, `second_reviewer`, `tie_breaker`, `appeal`. |
| `campaignRuleVersionId` | reference | Version of the applicable review policy. |
| `assignedBy` / `assignedAt` | reference / date | Assignment. |
| `dueAt` | date (optional) | Review deadline. |
| `status` | enumeration | `assigned`, `in_progress`, `submitted`, `completed`, `recused`, `reassigned`, `cancelled`. |
| `reassignmentOfId` | reference (optional) | Previous recused or replaced assignment. |
| `appealId` | reference (optional) | Appeal that originated this round. |

### 9.3 `Review` and `ReviewDecision`

| Entity | Main conceptual fields | Role |
|---|---|---|
| `Review` | `id`, `reviewAssignmentId`, `reviewerUserId`, `contributionRevisionId`, `checklist`, `findings`, `recommendation` (`accept`, `reject`, `changes_requested`), `submittedAt`, `evidenceRef` | Analysis produced by the reviewer within their assignment. |
| `ReviewDecision` | `id`, `contributionRevisionId`, `reviewAssignmentId`, `reviewerUserId`, `reviewRound`, `decision` (`accepted`, `rejected`, `changes_requested`, `confirmed`, `overturned`, `remanded`), `motivation`, `decidedAt`, `status` (`effective`, `superseded_by_appeal`), `appealId` (optional), `supersedesDecisionId` (optional) | Reasoned and historized decision of a review round; an appeal decision never deletes the initial decision. |

### 9.4 `ConflictOfInterestDeclaration`

Declaration and handling of a relationship that may affect a reviewer's independence.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Declaration identifier. |
| `reviewerUserId` | reference | Person concerned. |
| `campaignId` | reference | Campaign concerned. |
| `reviewAssignmentId` | reference (optional) | Assignment concerned. |
| `contributionRevisionId` | reference (optional) | Revision concerned. |
| `relationshipType` | enumeration | `personal`, `financial`, `employment`, `competitive`, `other`. |
| `description` | text | Nature of the relationship and useful elements. |
| `declaredAt` / `declaredBy` | date / reference | Declaration. |
| `status` | enumeration | `declared`, `under_assessment`, `recused`, `cleared`. |
| `assessedBy` / `assessedAt` / `assessment` | reference / date / text | Conflict assessment. |
| `mitigation` | enumeration | `recusal`, `reassignment`, `none`. |

### 9.5 `Appeal`

Reasoned appeal against a final review decision; creates a new round without erasing the initial decision.

| Field | Conceptual type | Description |
|---|---|---|
| `id` | ID | Appeal identifier. |
| `reviewDecisionId` | reference | Contested decision. |
| `contributionRevisionId` | reference | Revision concerned. |
| `appellantUserId` | reference | Contributor or authorized representative. |
| `groundType` | enumeration | `fact_error`, `rule_misapplication`, `procedural_irregularity`, `conflict_of_interest`, `new_evidence`, `other`. |
| `motivation` | text | Grounds for the appeal. |
| `submittedAt` / `deadlineAt` | dates | Filing and applicable deadline. |
| `status` | enumeration | `submitted`, `under_review`, `decided`, `inadmissible`. |
| `admissibilityReason` | text (optional) | Ground for inadmissibility or admissibility. |
| `appealReviewAssignmentId` | reference (optional) | New independent assignment created for the appeal. |
| `appealDecision` | enumeration (optional) | `confirmed`, `overturned`, `remanded`. |
| `decidedBy` / `decidedAt` | reference / date | Appeal decision. |
| `decisionMotivation` | text | Grounds for the appeal decision. |

## 10. Reference cardinalities

| Relationship | Cardinality |
|---|---|
| `Campaign` — `CampaignTask` | 1 — 0..N |
| `CampaignTask` — `Contribution` | 1 — 0..N |
| `Contribution` — `ContributionItem` | 1 — 1..N |
| `ContributionItem` — `ContributionRevision` | 1 — 1..N (one current only) |
| `ContributionRevision` — `ContributionAsset` | 1 — 0..N |
| `ContributionRevision` — `ValidationRun` | 1 — 0..N |
| `ContributionRevision` — `ReviewAssignment` / `ReviewDecision` | 1 — 0..N |
| `ContributionItem` — `Payable` | 1 — 0..1 active |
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
| `Payable` — `PaymentBatchItem` | 1 — 0..N history (1 active max) |
| `PaymentBatchItem` — `PaymentAttempt` | 1 — 1..N |
| `PaymentBatchItem` — `Settlement` | 1 — 0..1 confirmed |
| `Settlement` — `PaymentReconciliation` | 1 — 0..N |
| `Settlement` — `PaymentReversal` | 1 — 0..N |
| `Campaign` — `User` (creator) | N — 1 |
| `Campaign` — `Workspace` (responsible) | N — 1 |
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
| `Appeal` — `ReviewAssignment` (new round) | 1 — 1..N |
| `User` — `ConflictOfInterestDeclaration` | 1 — 0..N |
| `ConflictOfInterestDeclaration` — `ReviewAssignment` | 0..N — 0..1 |

## 11. Out of scope for this excerpt

- Final cardinalities, integrity constraints and the physical schema remain to be specified before implementation.
