# ORQELYA — Domain Functional Specification

**Version:** 1.0 — proposed reference  
**Status:** Data specification for the first MVP  
**Platform vision:** see [Strategic Vision](../STRATEGIC_VISION.md) and [Product Blueprint](../PROJECT_BLUEPRINT.md).  
**Diagrams:** see the [Business and Domain Diagram Atlas](DOMAIN_DIAGRAMS.md).

## 1. Purpose and scope

This specification defines the business domain for the first ORQELYA Data product: actors, responsibilities, domains, processes, states, invariants, and acceptance criteria.

ORQELYA has a long-term platform vision for several digital and scientific resource families. This document describes only the first Data domain. Future domains — AI models, software assets, technical architectures, and research outputs — will have separate specifications and validation rules.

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

A contribution is a submission envelope; a contribution item is an individually reviewable unit. The model must support partial acceptance when a submission contains multiple items. File, work unit, dataset record, and paid unit must not be assumed to be identical.

## 4. Actors and responsibilities

- **Platform Administrator:** platform-wide governance, security, and configuration.
- **Workspace Owner:** accountability for a workspace and its members.
- **Campaign Manager:** campaign configuration and operations.
- **Sponsor:** funds or defines a need; rights are established contractually.
- **Contributor:** submits data or annotations.
- **Data Subject:** person to whom some data relates; may differ from the contributor.
- **Reviewer:** examines automated results and makes authorized review decisions.
- **Dataset Manager:** administers metadata, versions, and releases on behalf of the responsible workspace.
- **Auditor:** accesses authorized records without altering historical decisions.

Roles are contextual. A reviewer cannot approve their own contribution. Funding a campaign does not automatically grant administration or ownership rights.

## 5. Domains and entities

### 5.1 Identity and workspaces
`User`, `Workspace`, `Membership`, `Role`, `Permission`.  
A user may belong to multiple workspaces with different roles in each.

### 5.2 Campaigns and tasks
`Campaign`, `CampaignSponsor`, `CampaignBudget`, `CampaignRule`, `CampaignTask`, `CampaignTarget`.  
Each campaign has a responsible workspace and distinguishes its creator, initiator, sponsors, and manager.

### 5.3 Contributions and provenance
`Contribution`, `ContributionItem`, `ContributionRevision`, `ContributionAsset`, `ProvenanceRecord`, `ConsentRecord`, `DataSubject`, `LegalBasis`.  
Revisions are immutable. Binary files are stored in a suitable storage system; the database stores references, checksums, and metadata.

### 5.4 Quality control and review
`ValidationRuleSetVersion`, `ValidationRun`, `ValidationResult`, `ReviewAssignment`, `Review`, `ReviewDecision`, `Appeal`, `ConflictOfInterestDeclaration`.  
Automated checks detect problems and produce evidence. They do not replace the final decision of an authorized reviewer.

### 5.5 Compensation
`CompensationRuleVersion`, `Payable`, `LedgerEntry`, `PaymentBatch`, `PaymentBatchItem`, `PaymentAttempt`, `Settlement`, `PaymentReconciliation`.  
An amount due is distinct from an executed payment. Retries must be idempotent and failures must remain traceable.

### 5.6 Datasets and versions
`Dataset`, `DatasetRecord`, `DatasetRecordSource`, `DatasetVersion`, `DatasetVersionRecord`, `DatasetRelease`, `DatasetLicense`, `RightsGrant`, `UsageRestriction`.  
A dataset has one responsible workspace in the MVP, but may aggregate records from multiple campaigns. Every record retains provenance and applicable restrictions.

### 5.7 Distribution and audit
`DistributionRequest`, `Recipient`, `AccessGrant`, `UsageGrant`, `DatasetExport`, `AuditEvent`, `SecurityEvent`, `AccessLog`.  
Every distribution references an exact version and the rights that permit it.

## 6. End-to-end business process

1. An authorized actor creates a campaign or accepts operational responsibility for it.
2. The manager defines tasks, work units, quality criteria, budget, compensation rules, and rights conditions.
3. An eligible contributor submits a contribution containing one or more items.
4. The system records assets, metadata, revisions, and provenance.
5. Automated checks run against an exact revision.
6. Items requiring correction are revised without overwriting history.
7. An authorized reviewer examines the submission and decides to accept, reject, or request changes.
8. Accepted and compensable work may create a payable.
9. Eligible payables are grouped into batches and reconciled.
10. Eligible items are incorporated into one or more datasets.
11. The responsible workspace composes a frozen version and checks rights.
12. A release or delivery references an exact version and its usage terms.

## 7. Core invariants

- Every campaign has a responsible workspace.
- Every contribution is linked to a campaign and an explicit task or task context.
- Every contribution item retains its revisions.
- Every review decision references the exact revision examined.
- Automated checks do not make the final decision.
- A reviewer cannot approve their own contribution.
- A payable is created only under the applicable campaign rules.
- A payment cannot be executed twice because of a technical retry.
- A dataset may receive records from multiple campaigns.
- Every record retains provenance to the exact source.
- Rights and restrictions are checked before inclusion and distribution.
- A released version is immutable.
- Every sensitive action is audited.

## 8. Reference functional states

- **Campaign:** `draft → configured → open → paused → completed`, with additional `cancelled` and `archived` states.
- **Contribution/item:** `submitted → automated_check → awaiting_review → accepted | rejected | changes_requested`.
- **Payable:** `pending → eligible → batched → settled`, with hold, cancellation, or adjustment states.
- **PaymentAttempt:** `queued → processing → succeeded | failed`.
- **Dataset:** `draft → active → archived`.
- **Version:** `draft → validated → released`; a released version is immutable.

Exact transitions, preconditions, and permissions must be detailed in business test scenarios.

## 9. Cross-cutting requirements

- Security: server-side authorization, workspace isolation, least privilege, secure file access.
- Privacy: minimization, controlled retention, legal-basis evidence, and data-subject request handling.
- Integrity: immutable revisions and versions, idempotent financial operations, reproducible manifests.
- Reliability: asynchronous processing and safe retries.
- Interoperability: documented exports and explicit metadata.
- Auditability: actor, action, resource, timestamp, decision, and evidence references.

## 10. MVP acceptance criteria

1. A campaign can be created by ORQELYA or an authorized sponsor with a responsible workspace.
2. Tasks define work units and acceptance criteria.
3. A multi-item contribution can receive partial decisions.
4. Automated checks preserve results by revision.
5. An authorized reviewer decides on the correct revision and cannot approve their own work.
6. A payable is created exactly once for accepted and eligible work.
7. Batches can be reconciled without duplicate settlement.
8. Multiple campaigns can supply one dataset.
9. Every record is traceable to its contribution, revision, and source item.
10. Insufficient rights block inclusion or release.
11. A released version cannot be modified.
12. Sensitive actions are available in the audit trail.

## 11. Out of scope for the Data MVP

AI model registry, hosted training and inference, GPU orchestration, software package registry, Git hosting, architecture review, scientific peer review, public marketplace, universal plugin engine, and microservices.

## 12. Open questions before physical data modeling

- Exact unit of contribution, validation, inclusion, and compensation.
- Multiple sources and transformations for one dataset record.
- Data-subject identity and reference model.
- Partial payments, batches, attempts, and reconciliation.
- Combining incompatible licenses and restrictions.
- Withdrawal, correction, and takedown of already released records.
- Final cardinalities and integrity constraints.

These decisions must be documented before producing the relational schema and application code.
