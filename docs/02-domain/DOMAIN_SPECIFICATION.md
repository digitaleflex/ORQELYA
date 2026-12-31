# ORQELYA — Domain Functional Specification

**Version:** 1.5 — decisions #3 to #11 integrated
**Status:** Data specification for the first MVP
**Platform vision:** see [Strategic Vision](../STRATEGIC_VISION.md) and [Product Blueprint](../PROJECT_BLUEPRINT.md).
**Diagrams:** see the [Business and Domain Diagram Atlas](DOMAIN_DIAGRAMS.md).
**Conceptual dictionary:** see the [Conceptual Dictionary of the Data Domain](DATA_DICTIONARY.md).

## 1. Purpose and scope

This specification defines the functional domain of the first ORQELYA Data product: actors, responsibilities, domains, processes, states, invariants, and acceptance criteria.

ORQELYA carries a long-term platform vision for several families of digital and scientific resources. This specification describes only the first Data domain. Future domains — AI models, software assets, technical architectures, and scientific outputs — will have their own specifications and validation rules.

This document describes the intended product; it does not imply that the features have already been implemented.

## 2. Baseline business decisions

| Topic | Decision |
|---|---|
| First product | ORQELYA Data |
| Campaign creation | ORQELYA and authorized external sponsors |
| Responsible workspace | Required for every campaign |
| Validation | Automated checks followed by human review |
| Final decision | Authorized reviewer |
| Dataset | May aggregate contributions from multiple campaigns |
| Dataset administration | One responsible workspace in the MVP |
| Compensation | Amounts due grouped and processed in batches |
| Rights | Only legally transferable or contract/license-granted rights |
| Distribution | Private, licensed, or open subject to applicable rights |

## 3. Data functional model

The reference lifecycle is:

**Campaign → Task → Contribution → Contribution item → Revision → Validation → Human decision → Optional payable → Dataset record → Version → Release.**

A contribution is a submission envelope; a contribution item represents an elementary controllable unit. The model must support partial acceptance when a submission contains multiple items. File, work unit, dataset record, and compensated unit must not be assumed to be identical.

## 4. Actors and responsibilities

- **Platform Administrator:** global governance, security, and configuration.
- **Workspace Owner:** accountability for the workspace and its members.
- **Campaign Manager:** configuration and monitoring of a campaign.
- **Initiator:** at the origin of the campaign need (ORQELYA, user or workspace/organization).
- **Campaign Creator:** `User` account that records the campaign; distinct from the initiator and the manager.
- **Sponsor:** funds or expresses a need; access to results requires explicit authorization and is not derived from funding.
- **Contributor:** submits data or annotations.
- **Data Subject:** person to whom some data relates; may be distinct from the contributor.
- **Reviewer:** examines automated results and makes the review decisions for which they are authorized.
- **Dataset Manager:** administers metadata, versions, and releases on behalf of the responsible workspace.
- **Auditor:** accesses authorized records without altering historical decisions.

Roles are contextual. A reviewer cannot approve their own contribution. Funding a campaign does not automatically grant administration or ownership rights.

## 5. Domains and entities

### 5.1 Identity and workspaces
`User`, `Workspace`, `Membership`, `Role`, `Permission`.
A user may belong to several workspaces, with different roles in each.
Workspace administration permissions grant no right to exploit or distribute data; those rights belong to the rights model (§5.6.2).

### 5.2 Campaigns and tasks
`Campaign`, `Sponsor`, `CampaignSponsor`, `CampaignBudget`, `CampaignRule`, `CampaignRuleVersion`, `CampaignTask`, `CampaignTarget`, `CampaignManagerAssignment`, `CampaignAccessGrant`.
Each campaign has a single responsible workspace and distinguishes its creator, initiator, sponsors, and manager.

#### 5.2.1 Campaign roles and authorizations (#8)

- **Initiator:** actor at the origin of the need (`User`, `Workspace`/organization or the ORQELYA platform). Kept on the campaign and may differ from the creator.
- **Creator:** `User` account that records the campaign (`createdBy`). Creation does not implicitly grant manager, reviewer, sponsor or results-access roles.
- **Responsible workspace:** a single mandatory `Workspace` per campaign; it operationally administers the campaign, its rules, its access and its data.
- **Campaign manager:** `User` mandated by the responsible workspace via `CampaignManagerAssignment` (scope, effective date, possible expiry, revocation). Delegation is explicit and revocable; it is not derived from the creator role.
- **Sponsor / funder:** `Sponsor` associated via `CampaignSponsor`; several sponsors may be associated with a campaign (`funder`, `need_holder`, `both` roles). Funding, initiation and administration are distinct roles.
- **Access to results:** any access by a sponsor, workspace or user to submissions, results or exports goes through an explicit `CampaignAccessGrant` (scope, permissions, duration, granted by the responsible workspace). No administration, review, ownership or data exploitation right is derived from funding.
- **Review:** reviewers are authorized and assigned separately (see §5.4 and #10); they are not managers or sponsors by default.

**Scenarios.**

1. *Campaign initiated by ORQELYA* — the initiator is the ORQELYA platform; a responsible workspace (ORQELYA or a partner) is designated; a user account creates the campaign; one or more managers are mandated; external sponsors may co-fund; their access is granted explicitly. The creator and initiator remain recorded separately if they differ.
2. *Campaign initiated by a university or a company* — the initiator is the representative of the university or company (possibly also a sponsor); the single responsible workspace is identified and administers the campaign; the technical creator may be another user; several sponsors may be linked; access to results is governed by `CampaignAccessGrant`, without automatic transfer of rights due to funding.

#### 5.2.2 Campaign rule versioning (#9)

Every business rule used by a campaign exists as **immutable versions**: `CampaignRuleVersion`, `ValidationRuleSetVersion`, `CompensationRuleVersion`. A used version is never overwritten, deleted or rewritten; a modification produces a new version.

| Question | Decision |
|---|---|
| Effective date and traceability | A version carries `effectiveFrom`, `authorId`, `reason`, `approvedBy`, `approvedAt` and a status (`draft`, `pending_approval`, `approved`, `active`, `superseded`). Rules are versioned per campaign and, where needed, per task. |
| Existing submissions | **Non-retroactive**: a new version only applies to `Contribution` records created after its effective date. An already submitted contribution keeps the versions assigned to it at creation, for all its revisions and items; validations, decisions and payables already produced do not change. |
| Open campaign | An open campaign may change pay scale or rules through a new version with a future effective date; existing contributions remain subject to the old version. |
| Approval | The campaign manager or an authorized author prepares the version (`draft`), then approval is given by the Workspace Owner or a member with the explicit rule-approval permission, **distinct from the author**; the version becomes `active` on `effectiveFrom`. |
| Retroactivity | **Forbidden**: no `effectiveFrom` earlier than approval and no re-application to past contributions, validations, decisions or payables. A correction goes through a new version. |
| Executed validation | Each `ValidationRun` keeps `validationRuleSetVersionId` and its `ValidationResult`; a re-run with a different version creates a new run, without overwriting the old one. |
| References | Each `Contribution` (and its items) references the applicable rule versions; each `Payable` keeps the `compensationRuleVersionId` used. |

### 5.3 Contributions and provenance
`CampaignTask`, `Contribution`, `ContributionItem`, `ContributionRevision`, `ContributionAsset`, `ProvenanceRecord`, `DataSubject`, `LegalBasis`, `ConsentRecord`, `ConsentCoverage`, `ConsentWithdrawal`, `DataSubjectRequest`.
Revisions are immutable. Binary files are stored in a suitable system; the database keeps their references, checksums and metadata.

#### 5.3.1 Work unit and contribution granularity

Structuring decision (#3): the **task** carries the requested work, the **contribution** is the submission envelope, the **contribution item** is the elementary unit checked, accepted, integrated and compensated, and the **item revision** is the immutable version examined.

| Question | Decision |
|---|---|
| Task covered | A contribution satisfies **a single `CampaignTask`**. A contributor answering several tasks creates one contribution per task. |
| Content | A contribution contains **1..N `ContributionItem`**. A file is not necessarily an item: the task defines the elementary unit (for example an audio file, a JSON annotation per image, a batch of annotations). |
| Revision | Each item has **1..N `ContributionRevision`** that are immutable. A revision is either current or historical. A correction creates a new revision of the item concerned, without rewriting previous ones. A `ContributionAsset` is attached to the revision that references it. |
| Acceptance status | The processing status and the decision are carried by **the item and its revision** (`submitted → automated_check → awaiting_review → accepted \| rejected \| changes_requested`). The contribution status is derived (for example `partially_accepted`) and is not a source of decision. |
| Validation | Automated checks and human review concern **a `ContributionRevision` of an item**; each `ValidationRun`, each `ReviewAssignment` and each `ReviewDecision` references that exact revision. A review covering several items produces one decision per item. |
| Dataset integration | The unit of integration is **the accepted item, at a precise revision**; an item may be included or excluded independently of the other items of the same contribution. The detail of multiple sources belongs to provenance (#4). |
| Compensation | The unit of compensation is **the accepted and eligible item**. The task's pay scale may value a measured quantity carried by the item (duration, number of annotations, etc.). An accepted item creates at most **one active `Payable`**; a contribution may therefore generate 0..N payables. |

**Reference cardinalities.**

- `Campaign` 1 — 0..N `CampaignTask`
- `CampaignTask` 1 — 0..N `Contribution`
- `Contribution` N — 1 `CampaignTask`; `Contribution` 1 — 1..N `ContributionItem`
- `ContributionItem` 1 — 1..N `ContributionRevision` (a single current revision)
- `ContributionRevision` 1 — 0..N `ContributionAsset`
- `ContributionItem` 1 — 0..N `ValidationRun` / `ReviewAssignment` / `ReviewDecision` (each through a precise revision)
- `ContributionItem` 1 — 0..1 `Payable`
- `ContributionItem` (accepted revision) 1 — 0..N integrations in `DatasetRecord` (traced by provenance, #4)

**Partially accepted submission.** Each item follows its own decision. The contribution keeps all items and all revisions; only accepted items become eligible for dataset integration and compensation. Rejected items or items to be corrected remain traced and are neither integrated nor paid until a new revision has been accepted. The contribution exposes a derived aggregate state (`partially_accepted`, `accepted`, `rejected`, etc.) without carrying a decision of its own.

**Multimodal examples.**

1. *Multi-participant audio collection* — Task: "record 3 interviews of 10 minutes". A contributor submits a contribution with 3 audio items (one per interview). Items 1 and 2 are accepted; item 3 receives a change request (missing consent metadata). The contribution is `partially_accepted`; only items 1 and 2 are paid and can be integrated (payable calculated on measured duration). Correcting item 3 creates a new revision, evaluated separately.
2. *Multi-file image annotation* — Task: "annotate 100 images". The task defines the elementary unit as one JSON annotation file per image. A contributor submits a contribution of 4 items (4 JSON files). The reviewer accepts 2 files, rejects 1 (outside instructions) and requests a correction on the last one (wrong labels). The contribution is `partially_accepted`: 2 payables are created, 1 item is rejected without integration or payment, and the item to be corrected awaits a new revision.

**Consequences on entities.** `Contribution` no longer directly carries decisions, fine-grained provenance or payables; `ContributionItem` becomes the pivot entity linked to `Contribution`, `ContributionRevision`, `ValidationRun`, `ReviewDecision`, `Payable` and dataset provenance. `ContributionRevision` is attached to a `ContributionItem`, not to the contribution as a whole.

#### 5.3.2 Contributor, data subject, legal basis and consent

**Separation of actors (#5).** The contributor is the account (`User`) that creates the contribution. The data subject (`DataSubject`) is the person to whom the data relates. These are two distinct references: a `User` may be a contributor without being the data subject (for example a contributor recording a third party), and a data subject may not have an ORQELYA account. Contributor status is carried by the `Contribution → User` relationship; `DataSubject` is a separate entity. In case of self-submission, both references coexist and are explicitly linked only when necessary and authorized.

**Minimization and identity.** `DataSubject` is referenced in operation by a pseudonymized identifier (for example a UUID); no direct identity data is required in the content of datasets. Identity data (name, contact, etc.) is kept, where necessary, in a restricted space separate from the content or remains with the collector; it is not exported by default with records. The identity ↔ pseudonymized identifier correspondence is encrypted, access-restricted and audited, only when the purpose (consent verification, withdrawal management) requires it.

**Legal basis.** Each processing of personal data references one or more `LegalBasis` (consent, contract, legal obligation, legitimate interest, public-interest mission, etc.) with scope, purpose, jurisdiction, evidence or reference and validity period. Consent is one basis among others: the model does not assume it is the only possible basis. `ConsentRecord` is the evidentiary detail when the basis is consent; other bases are documented in `LegalBasis` without being treated as consent.

**Consent.** A `ConsentRecord` carries:

- the data subject (`DataSubject`) and, where applicable, the associated `LegalBasis`;
- the evidence (`evidenceRef`): signed form, recording, timestamp, collection channel;
- the scope (`scope`): purposes, data categories, uses, territory;
- the versions and languages of the notice and the consent;
- the collection, start and end of validity dates;
- the status (`active`, `withdrawn`, `expired`, `refused`, `superseded`).

A consent may cover one or more items or revisions through explicit links (`ConsentCoverage`); dataset records are linked to consent through the provenance chain.

**Withdrawal, expiry, refusal, absence.**

- A `ConsentWithdrawal` is created on request or observation (date, channel, evidence, total or partial scope, processing status). It does not delete the `ConsentRecord`: it sets it to `withdrawn` (or `superseded`) and triggers the workflow below.
- Expiry (end date), express refusal or the absence of any applicable basis block any new integration, distribution or reuse for the scope concerned.
- A `DataSubjectRequest` (access, rectification, erasure, restriction, portability, withdrawal) is recorded, verified, qualified and tracked until resolution.

**Withdrawal workflow and effects on published versions.**

1. Receipt and verification of the request (`DataSubjectRequest` or `ConsentWithdrawal`).
2. Location of the items, revisions, `DatasetRecord` and `DatasetVersion` concerned through provenance.
3. Placement of a restriction (`UsageRestriction` or "restricted" status) and suspension of future distributions for the records concerned.
4. A published version is never modified. If the record is already in a published version, a new version is produced to exclude or replace it; the release concerned may be suspended, withdrawn or flagged as restricted, without deleting the source version.
5. Copies already distributed are handled according to applicable contractual and legal obligations (notification, recall, incident opening if necessary).
6. The entire decision chain is audited.

**Guardrail.** A legal and, where necessary, ethical review is identified and documented before any collection of sensitive personal data. This model is not legal advice; a campaign's compliance is assessed against the applicable jurisdictions and contracts.

### 5.4 Quality control and review
`ValidationRuleSetVersion`, `ValidationRun`, `ValidationResult`, `ReviewAssignment`, `Review`, `ReviewDecision`, `Appeal`, `ConflictOfInterestDeclaration`.
Automated checks detect errors and produce evidence. They do not replace the final decision of an authorized reviewer.

#### 5.4.1 Human review, independence, conflicts and appeals (#10)

**Versioned review policy.** The number of required reviewers, qualifications and exclusions are defined in the review policy carried by the `CampaignRuleVersion` version applicable to the contribution (§5.2.2). By default, **one reviewer** is enough; the policy may require **two independent reviewers** (double review) for certain categories, tasks or risk levels. Double-review rules are configurable per category without changing the model.

**Authorization and assignment.** A reviewer must have an active `ReviewerEligibility` (scope, qualifications, period, status) and an explicit `ReviewAssignment` linking the reviewer, the exact `ContributionRevision`, the applicable review policy and the review round (`initial`, `second_reviewer`, `tie_breaker`, `appeal`). Each `Review` and each `ReviewDecision` is linked to that assignment and to the precise revision.

**Independence and exclusions.** The following cannot be assigned as reviewer of an item: the author or contributor of the revision, the active campaign manager of that campaign (`CampaignManagerAssignment`), a sponsor or funder of that campaign, and any person who contributed to the revision or has an unresolved declared conflict. A campaign manager may be a reviewer in another campaign if authorized and conflict-free. A reviewer can never examine their own appeal or an appeal against a decision they made.

**Double review.** When two reviewers are required, both assignments and decisions are independent and kept. If the decisions agree, the decision is final. In case of disagreement, an independent third reviewer (`tie_breaker`) decides with a reasoned decision; dissenting opinions remain traced.

**Conflicts of interest.** Any assigned person declares their relationships (`ConflictOfInterestDeclaration`: nature, scope, relationship, date). The conflict is qualified by the responsible workspace or an independent review lead. A proven or unresolved conflict leads to recusal, reassignment to another eligible reviewer, and retention of the initial assignment and the declaration. A conflict discovered after a decision may ground an appeal and a new review; the initial decision is never erased.

**Appeals.** An appeal (`Appeal`) is open to the contributor or their authorized representative against a final `ReviewDecision`, within the period defined by the policy (by default 14 days from notification, extendable up to 30 days; starting point on discovery for an undeclared conflict or new element, capped at 60 days). Admissible grounds: factual error, misapplication of the rules or their version, procedural irregularity, unhandled conflict of interest, relevant new element. An appeal is reasoned and limited to **one per decision**. It is examined by an independent and authorized reviewer, not involved in the initial decision, designated by the responsible workspace or the independent review authority; that reviewer creates a new assignment round and a new `ReviewDecision` (`confirmed`, `overturned`, `remanded`). The initial decision and its evidence remain kept intact; a cancelled decision is marked as superseded by the appeal decision, without deletion.

**Suspensive effect and reinstatement.** An admissible appeal suspends dataset integration and compensation of the item concerned until the appeal decision. If the item has already been integrated or paid, the appeal decision triggers the planned corrections: a new dataset version without the item or with an authorized replacement (§5.6.3), and, if a payment has been executed, a possible `PaymentReversal` (§5.5.1); no history is erased.

**Traceability.** Every assignment, conflict declaration, review, decision, recusal, reassignment, appeal and appeal decision is reasoned, dated and audited.

### 5.5 Compensation
`CompensationRuleVersion`, `Payable`, `LedgerEntry`, `PaymentBatch`, `PaymentBatchItem`, `PaymentAttempt`, `Settlement`, `PaymentReconciliation`, `PaymentReversal`.
The amount due is distinct from the executed payment. Retries must be idempotent and failures historized.

#### 5.5.1 Idempotent batches, attempts and settlements (#6)

`Payable` carries the amount due; `PaymentBatch`, `PaymentBatchItem`, `PaymentAttempt`, `Settlement` and `PaymentReconciliation` separate execution and reconciliation.

| Question | Decision |
|---|---|
| Attaching a payable | A `Payable` belongs to **a single active batch at a time** and is never split between several batches. A `PaymentBatchItem` represents the whole payable. After a batch is closed, a failed item may be re-included in a new batch, without deleting the history. |
| Payment channel | A `PaymentBatch` is homogeneous: **a single payment channel and a single currency per batch**. Payables from another channel or currency go into another batch. |
| Scope of an attempt | A `PaymentAttempt` targets **a single `PaymentBatchItem`** (a single payable). A grouped submission at an operator may create several attempts sharing an external batch reference, but each one keeps its own idempotency key. |
| Settlement evidence | A `Settlement` is created only on usable confirmation from the operator: signed callback, statement, external reference, settled amount and currency, date. A "successful attempt" status alone does not make the settlement; `PaymentReconciliation` reconciles attempt, evidence and statement. |
| Fees | Fees are explicit on the batch item or the settlement (`feeAmount`, `feeBearer`); the amount due and the settled amount remain distinct. Fees never silently modify the `Payable`. |
| Partial payments | Not supported for the same payable in the MVP: a batch item is settled in a single successful execution. A partial execution is treated as an incident to reconcile, without a partial `Settlement`. |
| Cancellations | A batch or an item not yet settled may be cancelled (`cancelled`); a settled item can no longer be cancelled. The history of attempts and items is kept; a released payable may be placed in a new batch. |
| Refunds and corrections | A settlement is never modified or deleted: a `PaymentReversal` (reference to the `Settlement`, amount, reason, evidence) creates a compensating entry in the ledger. Any new payment follows the normal process. |

**Idempotence.** Each `PaymentAttempt` has a unique idempotency key (per item and attempt rank) and, if available, an external reference. A `PaymentBatchItem` can have **only one confirmed `Settlement`**. A retry is only launched after a definitive failure or after reconciliation of an attempt in `unknown` state. Every attempt, failure, correction and reconciliation is append-only and historized; a failed attempt is never rewritten as a success.

**Example — batch of 100 payments, 95 successes, 5 failures.** A `PaymentBatch` contains 100 `PaymentBatchItem` (one per payable, each with its attempt and its idempotency key). 95 attempts succeed and yield 95 reconciled `Settlement` records; 5 fail definitively and remain `failed` in the history. The batch is `partially_completed`. The 5 failed payables may be placed in a new batch with new attempts; the 95 settled payables can no longer be settled a second time.

### 5.6 Datasets and versions
`Dataset`, `DatasetRecord`, `DatasetRecordSource`, `Transformation`, `TransformationVersion`, `TransformationRun`, `ProvenanceStatusEvent`, `DatasetVersion`, `DatasetVersionManifest`, `DatasetVersionRecord`, `DatasetVersionRecordStatusEvent`, `DatasetRelease`, `DatasetLicense`, `RightsGrant`, `UsageRestriction`, `RightsEvidence`, `RightsEvaluation`, `VersionRightsSnapshot`.
A dataset has a single responsible workspace in the MVP, but may aggregate records from several campaigns. Each record keeps its provenance and its restrictions.

#### 5.6.1 Record-level provenance (#4)

Each `DatasetRecord` is linked to **1..N `DatasetRecordSource`**; each source references a `ContributionItem`, a precise `ContributionRevision` and, where relevant, a `ContributionAsset`. The original campaign and task are derived from the item/contribution and kept in the source. Provenance is **append-only**: a source is never deleted or rewritten; state changes (restriction, invalidation, withdrawal) are added `ProvenanceStatusEvent` records.

**Transformation.** A transformation is identified by `Transformation` and `TransformationVersion` (version number, code hash, parameter schema). An execution is a `TransformationRun` (exact version, date, actor, parameter hash, status). A derived record has one `DatasetRecordSource` per input source; these sources reference the same `TransformationRun` when they were combined by the same transformation. Multiple sources are therefore representable without loss, each with its precise item, revision and asset.

**Withdrawal or invalidation of a source.** The source is not deleted: a `ProvenanceStatusEvent` (`restricted`, `invalidated`, `withdrawn`) is added. The record and its derivatives (found by traversing `DatasetRecordSource` and `TransformationRun`) become restricted; no new distribution is authorized. Published versions remain immutable; a new version excludes or replaces the records concerned (see withdrawal workflow §5.3.2).

**Provenance checks before export.** A version export is blocked if a record:

- has no `DatasetRecordSource`;
- references a non-accepted revision, or an item/asset inconsistent with the recorded fingerprint;
- has an incomplete transformation chain (missing transformation version, parameter hash or source);
- has a source marked `restricted`, `invalidated` or `withdrawn` without a documented resolution;
- has no valid inherited rights or consents (coordination #5 and #7).

Each source keeps a snapshot of the restrictions and rights inherited at integration time; the release check re-evaluates them.

**Examples.** *Audio collection*: a `DatasetRecord` "interview_042" comes from two sources — the audio item at revision R2 (asset `interview.wav`) and the transcription item at revision R1 (asset `transcript.json`) — combined by `TransformationVersion` "merge-audio-transcript v1.2", executed in a `TransformationRun`. *Image annotation*: a `DatasetRecord` "image_042" combines the image asset of the image item (revision R1) and the JSON annotation item (revision R3) via `TransformationVersion` "join-image-annotation v2.0". In both cases, each `DatasetRecordSource` points to the exact item, revision and asset, and the transformation run is traced.

#### 5.6.2 Rights and restrictions (#7)

Data exploitation rights are distinct from workspace administration rights (`Membership`, `Permission`). A workspace may administer a campaign or a dataset without holding the right to redistribute or commercially exploit the data. Funding a campaign transfers none of these rights.

**Rights actions.** Four distinct actions are modeled: `access` (consultation), `processing` (processing, transformation, annotation, derivation), `redistribution` (sharing, publication, making available) and `commercial_exploitation` (commercial use). A `RightsGrant` or a `UsageRestriction` concerns one or more of these actions, with purpose, territory and period.

**Levels and inheritance.**

| Level | What is checked |
|---|---|
| Source (`ContributionItem`, `ContributionRevision`, `ContributionAsset`) | `RightsGrant` obtained at collection or through license/contract; possible `UsageRestriction`; `RightsEvidence`. Rights inherited by any derived record. |
| Record (`DatasetRecord`) | Rights inherited from the sources via `DatasetRecordSource` + grants/restrictions specific to the record (third-party license, donor restriction, etc.). |
| Dataset | Distribution policy and `DatasetLicense`: they may add conditions or restrict, never broaden the rights of the sources. |
| Version (`DatasetVersion`) | Complete rights evaluation for each record at the composition/publication date; frozen snapshot in `VersionRightsSnapshot`. |

**Combination.** The effective authorization of an action is the **intersection** of the rights applicable along the lineage (all sources and the record), minus all applicable `UsageRestriction`. An action is authorized only if every source authorizes it, no restriction prohibits it, and the corresponding evidence exists. A contradictory combination (for example one license authorizing commercial use and another prohibiting it, or incompatible conditions) produces a `conflict` outcome and an **explicit block**; no circumvention or implicit choice is permitted.

**Duration, territory, purpose, revocation.** Each grant or restriction carries `validFrom`, `validTo`, `territories`, `purposes`, `conditions` and `status` (`draft`, `active`, `suspended`, `revoked`, `expired`). The evaluation checks date, territory, purpose and conditions. A revocation or expiry blocks future uses; an already published version keeps its snapshot, but any new distribution re-evaluates current rights and may trigger suspension or takedown according to the withdrawal workflow (§5.3.2).

**Evidence.** `RightsEvidence` references contracts, licenses, consents or legal bases (`evidenceType`, `reference`, `redactedSummary`, restricted `storageRef`, dates). Only a non-sensitive reference or summary is exposed in public metadata; the full document remains in restricted, audited storage.

**Evaluation and blocking before export.** `RightsEvaluation` traces an evaluation for a set of requested actions, a purpose, a territory and a recipient (where applicable). For a version export, the evaluation is performed for **each `DatasetRecord`** of the version; if **a single** record fails (missing, restrictive, expired or revoked right, conflict, missing evidence or withdrawn consent), the export is **refused as a whole** with a report listing the records and reasons. No record is silently omitted: a filtered version must be composed and published as a new version. `DatasetExport` references only a successful `RightsEvaluation`. The `VersionRightsSnapshot` associated with the version freezes the authorizations applied at publication.

#### 5.6.3 Versioning, manifest and releases (#11)

**Version = complete snapshot.** A `DatasetVersion` is a **complete and logical snapshot** of all retained `DatasetRecord` records: the list of `DatasetVersionRecord` is the source of truth for its composition. Deltas compared to a previous version may be computed for display or release notes, but never replace the snapshot. A new composition (addition, removal, correction) produces a **new version**; a `validated` version is frozen and immutable.

**Manifest and reproducibility.** Each version has a single `DatasetVersionManifest`: ordered and deterministic list of `DatasetVersionRecord` (record identifier, content fingerprint `recordFingerprint`, reference to the immutable content snapshot, position), with `manifestHash`, record count, build date and actor, transformation version references and `VersionRightsSnapshot`. A historical export is reproduced by: (1) resolving the version identifier and the `manifestHash`; (2) loading the manifest and the referenced immutable snapshots; (3) verifying the manifest hash and each record's fingerprint; (4) generating the export according to the documented parameters of the version, including version, manifestHash, license and rights results. Working data may evolve without modifying past versions; reproducibility does not authorize circumventing a current restriction or withdrawal.

**Lifecycle.** `DatasetVersion`: `draft` (modifiable composition) `→ validated` (manifest and `VersionRightsSnapshot` frozen, immutable version) `→ archived`. Publication is carried by `DatasetRelease`, a separate entity: `draft → published → suspended ↔ published → withdrawn | superseded`.

**Release.** A `DatasetRelease` references **an exact version**, a `DatasetLicense`, distribution conditions (channel, mode, purposes, territories, possible recipients) and the applicable `RightsEvaluation`. Several releases (different channels or conditions) may reference the same version. A release may be suspended or withdrawn without deleting or modifying the source version; a new release may republish the same version. A release cannot grant more rights than the version and its records.

**Reporting a restriction on a past version.** The version and its manifest are never rewritten. An append-only `DatasetVersionRecordStatusEvent` (`restricted`, `withdrawn`, `takedown`, `reinstated`), reasoned and dated (reference to `UsageRestriction`, `ConsentWithdrawal`, `DataSubjectRequest`, decision or incident), is attached to the `DatasetVersionRecord` concerned. The current status is derived from the latest event; any new distribution or export is blocked for that record (rule #7), the release concerned may be suspended or withdrawn and the page or export flags the restriction. The manifest and historical data remain intact for audit.

**Correcting an error in a published version.** The published version is never modified. A correction creates a new `DatasetVersion` (same dataset, new version), with its own manifest and `VersionRightsSnapshot`; it is published via a new `DatasetRelease`. The old release may be suspended, withdrawn or marked `superseded` depending on severity, without deleting the old version; status events flag the affected records and release notes document the change.

### 5.7 Distribution and audit
`DistributionRequest`, `Recipient`, `AccessGrant`, `UsageGrant`, `DatasetExport`, `AuditEvent`, `SecurityEvent`, `AccessLog`.
Every distribution is linked to a precise version and to the rights that authorize it.

## 6. End-to-end business process

1. An authorized actor creates a campaign or accepts operational responsibility for it.
2. The manager defines tasks, work units, quality criteria, budget, compensation rules and rights conditions.
3. An eligible contributor submits a contribution containing one or more items.
4. The system records assets, metadata, revisions and provenance.
5. Automated checks run on a precise revision.
6. Items requiring correction are revised without overwriting history.
7. An authorized reviewer examines the submission and decides to accept, reject or request changes.
8. Accepted and compensable work may create an amount due.
9. Eligible amounts due are grouped into batches and then reconciled.
10. Authorized items are integrated into one or more datasets.
11. The responsible workspace composes a frozen version and checks rights.
12. A publication or delivery references a precise version and its usage terms.

## 7. Core invariants

- Every campaign has a single responsible workspace; creator, initiator, managers, sponsors and access to results are kept distinct.
- Funding, initiation, administration, review and access to results are not derived from one another; funding a campaign transfers no data exploitation right.
- Every contribution is linked to a campaign and to exactly one task of that campaign.
- Every contribution contains at least one item; every item keeps its immutable revisions.
- Every item, and not the contribution as a whole, carries the acceptance decision, dataset eligibility and compensation.
- Every decision references the exact revision of the item examined.
- The contributor and the data subject are distinct references; the data subject's identity is minimized and separated from the content.
- Every processing of personal data relies on a documented legal basis; a withdrawal or expiry blocks future uses.
- Automated checks do not make the final decision.
- A reviewer cannot approve their own contribution; they must be authorized and explicitly assigned to the exact revision.
- A reviewer cannot examine a contribution from a campaign they manage, fund or in which they have an unresolved conflict; a declared conflict leads to recusal and reassignment.
- Every review is linked to a precise `ReviewAssignment` and `ContributionRevision`; every decision is reasoned and historized.
- An appeal creates a new independent review round without erasing the initial decision.
- An amount due is created only according to the applicable campaign rules.
- A payable is never split between several batches and belongs to only one active batch at a time.
- A payment cannot be executed twice because of a technical retry; a batch item has only one confirmed `Settlement`.
- A dataset may receive records from several campaigns.
- Every record is linked to at least one provenance source pointing to a precise revision; provenance is append-only.
- The effective rights of a record are the intersection of the rights of its sources and the applicable restrictions; a missing right or a conflict blocks integration and export.
- Rights and restrictions are checked before integration and distribution; a published version freezes the snapshot of applied authorizations.
- Every rule used is an immutable version; a used version is never overwritten. New versions are non-retroactive and each modification has an author, a reason, an effective date and an approval distinct from the author.
- Each `ValidationRun` keeps the exact version of the rule set executed and each `Payable` the exact version of the pay scale applied.
- Each dataset version has a frozen, reproducible manifest; a validated version can no longer be modified. A release can be suspended or withdrawn without deleting the source version.
- A published version is immutable.
- Every sensitive action is audited.

## 8. Reference functional states

- **Campaign:** `draft → configured → open → paused → completed`, with additional `cancelled` and `archived` states.
- **ContributionItem / revision:** `submitted → automated_check → awaiting_review → accepted | rejected | changes_requested`; a correction creates a new revision.
- **Contribution:** derived aggregate state (for example `partially_accepted`), with no decision of its own.
- **Payable:** `pending → eligible → batched → settled`, with hold, cancellation or adjustment states.
- **PaymentBatch:** `draft → queued → processing → completed | partially_completed | failed | cancelled`.
- **PaymentBatchItem:** `pending → queued → processing → settled | failed | cancelled`.
- **PaymentAttempt:** `queued → processing → succeeded | failed | unknown`; an `unknown` state requires reconciliation before any new attempt.
- **Settlement:** `confirmed → reconciled`; a confirmed settlement cannot be deleted.
- **Dataset:** `draft → active → archived`.
- **Version:** `draft → validated → archived`; a validated version is frozen and immutable. Publication is carried by the release.
- **Release:** `draft → published → suspended ↔ published → withdrawn | superseded`.
- **Campaign / validation / compensation rule:** `draft → pending_approval → approved → active → superseded`.

- **ReviewAssignment:** `assigned → in_progress → submitted → completed`, with additional `recused`, `reassigned`, `cancelled` states.
- **Appeal:** `submitted → under_review → decided`, with an `inadmissible` state; an appeal decision is `confirmed`, `overturned` or `remanded`.

Exact transitions, preconditions and permissions must be detailed in test scenarios.

## 9. Cross-cutting requirements

- Security: server-side authorization, workspace isolation, least privilege and secure file access.
- Privacy: minimization, controlled retention, legal-basis evidence and handling of data-subject requests.
- Integrity: immutable revisions and versions, idempotent financial operations and reproducible manifests.
- Reliability: asynchronous processing and safe retries.
- Interoperability: documented exports and explicit metadata.
- Auditability: actor, action, resource, timestamp, decision and evidence references.

## 10. MVP acceptance criteria

1. A campaign can be created by ORQELYA or an authorized sponsor with a responsible workspace.
2. Tasks define work units and acceptance criteria.
3. A multi-item contribution can receive partial decisions.
4. Automated checks preserve their results by revision.
5. An authorized reviewer decides on the correct revision and does not approve their own work.
6. A payable is created only once for accepted and eligible work.
7. Batches can be reconciled without duplicate settlement.
8. Multiple campaigns can supply one dataset.
9. Every record is traceable to its contribution, revision and source item.
10. Insufficient rights block integration or publication.
11. A published version cannot be modified.
12. Sensitive actions are available in the audit trail.
13. A campaign keeps the initiator, creator, single responsible workspace, sponsors and managers separately; a sponsor accesses results only through explicit authorization.
14. Exploitation rights are evaluated per record before export; a missing right, a conflict or a withdrawal blocks the export as a whole.
15. Every rule used is versioned and non-retroactive; each validation and each payable keeps the exact version applied.
16. Each dataset version has a frozen, reproducible manifest; a release can be suspended or withdrawn without deleting the version.
17. Each review is linked to an assignment and a precise revision; authorizations, exclusions, conflicts and recusals are verifiable; the author, the campaign manager, a sponsor or a conflicted person cannot review.
18. A reasoned and admissible appeal creates a new independent review round and a new reasoned decision without erasing the initial decision.

## 11. Out of scope for the Data MVP

AI model registry, hosted training and inference, GPU orchestration, software package registry, Git hosting, architecture review, scientific peer review, public marketplace, universal plugin engine and microservices.

## 12. Open questions before physical data modeling

- Final cardinalities and integrity constraints.

Decisions must be documented before producing the relational schema and application code.
