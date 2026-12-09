# ORQELYA — Domain Functional Specification

**Version:** 1.0 — proposed reference  
**Status:** Business specification pending validation before detailed design and implementation  
**Branch:** `main` (English canonical documentation)

## 1. Purpose

This document defines ORQELYA's expected business behavior: actors, responsibilities, functional domains, processes, states, invariants, and initial product scope.

ORQELYA organizes data collection and annotation campaigns, quality control, compensation for accepted contributions, traceable dataset construction, and controlled distribution under documented rights.

This is a specification of the intended product. It does not imply that these features have already been implemented.

Visual representations are collected in the companion [Business and Domain Diagram Atlas](DOMAIN_DIAGRAMS.md).

## 2. Baseline business decisions

The following decisions are authoritative inputs to future design:

| Topic | Decision |
|---|---|
| Campaign creation | ORQELYA and external sponsors may create campaigns. |
| Validation | Hybrid process: automated checks followed by human review. |
| Final decision | An authorized reviewer makes the final acceptance or rejection decision. |
| Dataset organization | A dataset may aggregate contributions from multiple campaigns. |
| Dataset administration | A responsible workspace administers each dataset. |
| Compensation | Amounts due are grouped and processed in payment batches. |
| Rights | ORQELYA holds only rights that are legally transferable or granted by contract/license. |
| Distribution | Private, licensed, or open, subject to applicable rights. |

**Critical distinction:** a workspace's administration of a dataset does not automatically mean that the workspace owns every piece of data in it. Rights, licenses, consent, restrictions, and obligations remain attached to the relevant data.

## 3. Actors and responsibilities

### 3.1 Primary actors

- **Platform Administrator:** platform-wide governance, security, and configuration.
- **Workspace Owner:** accountability for a workspace and its members.
- **Campaign Manager:** campaign configuration and operations.
- **Sponsor:** funds or defines a need; its rights are established contractually.
- **Contributor:** submits data or annotations.
- **Reviewer:** examines automated results and makes review decisions within their authorization.
- **Dataset Manager:** administers dataset metadata, versions, and releases on behalf of the responsible workspace.
- **Auditor:** accesses authorized records without altering historical decisions.

### 3.2 Authorization principles

1. A user may belong to multiple workspaces.
2. Roles are assigned within a specific context; a role in one workspace does not grant rights in another.
3. Server-side authorization is required for every sensitive operation.
4. A campaign's creator, funder, manager, and reviewer may be different actors.
5. A reviewer cannot approve their own contribution.
6. Users cannot retroactively alter a decision or audit record.

## 4. Functional domains and entities

### 4.1 Identity and workspaces

Entities:
- `User`: account identity.
- `Workspace`: organization or operational space.
- `Membership`: user's membership in a workspace.
- `Role` and `Permission`: roles and authorizations.

A workspace manages its members, campaigns, and the datasets for which it is responsible. A user account remains independent from organizational memberships.

### 4.2 Campaigns

Entities:
- `Campaign`
- `CampaignSponsor`
- `Sponsor`: organization or legal person funding or commissioning a campaign.
- `CampaignBudget`
- `CampaignRule`
- `CampaignTask`
- `CampaignTarget`

A campaign may be created by ORQELYA or an authorized external sponsor. Every campaign must have a responsible workspace for operational administration.

At minimum, a campaign defines its objective, data types, tasks, eligible participants, languages or target areas, quality criteria, schedule, budget, compensation rules, and rights conditions.

Funding a campaign does not automatically transfer ownership of its data. Sponsor access and usage rights are defined by the applicable agreements.

### 4.3 Contributions and provenance

Entities:
- `Contribution`
- `ContributionRevision`
- `ContributionAsset`
- `ProvenanceRecord`
- `ConsentRecord`
- `MetadataRecord`

A contribution is a submission associated with a campaign and a contributor. It may contain text, audio, images, video, transcripts, annotations, or file references.

Every change creates a new revision; previous revisions remain available and are never overwritten. Files are stored in a suitable storage system; the database stores references, checksums, and metadata.

Provenance must identify, as applicable, the source, contributor, campaign, date, collection method, transformations, and restrictions. Consent evidence or other legal bases are recorded where required.

### 4.4 Hybrid quality control and review

Entities:
- `ValidationRule`
- `ValidationRun`
- `ValidationResult`
- `ReviewAssignment`
- `Review`
- `ReviewDecision`
- `Appeal`

The system first runs configured automated checks: format, size, duration, resolution, required metadata, detectable duplicates, and campaign-specific constraints.

Checks may:
- block a submission and request correction;
- raise a warning;
- route the submission to human review.

Automated checks never make the final business decision. An authorized reviewer examines the evidence and automated results, then decides to accept, reject, or request changes.

Each validation run records the rule-set version, results, and contribution revision assessed. Each human decision records its author, timestamp, rationale, and reviewed revision.

Where appeals are supported, an appeal is a new workflow event; it does not erase the original decision.

### 4.5 Compensation and ledger

Entities:
- `CompensationRule`
- `Payable`
- `LedgerEntry`
- `PaymentBatch`
- `PaymentBatchItem`: traceable association between a payable and a payment batch.
- `Payment`
- `PaymentReconciliation`

An accepted contribution may generate an amount due under the campaign's compensation rules. The calculation uses the applicable rule at the relevant time and stores its reference, breakdown, and currency.

The system distinguishes:
- calculated amount;
- amount owed to the contributor;
- amount included in a batch;
- payment actually executed;
- reconciliation and failures.

A batch groups eligible payables using operational criteria (period, campaign, method, or threshold). A PaymentBatchItem association preserves payable-to-batch allocation and attempt history. Creating a batch does not mean payments have been executed. Retries must be idempotent to prevent duplicate payments. Adjustments are recorded through corrective ledger entries, never by deleting history.

### 4.6 Datasets and versions

Entities:
- `Dataset`
- `DatasetRecord`
- `DatasetVersion`
- `DatasetVersionRecord`: association freezing the records included in a given version.
- `DatasetSource`
- `DatasetContribution`
- `DatasetRelease`
- `DatasetLicense`

Each dataset has one responsible workspace in the initial product scope. That workspace administers the dataset's metadata, composition, versions, and releases.

A dataset may aggregate contributions from multiple campaigns. A campaign may supply multiple datasets. These relationships must be explicit and traceable; they must not be inferred only from file storage.

Each record retains a link to its source contribution and provenance. Before inclusion, the system checks that rights and restrictions permit the intended use.

A released version is immutable. Any content change creates a new version. A version-membership association preserves the exact record selection for each version. A release references an exact version and its terms of use.

### 4.7 Distribution and access rights

Entities:
- `DistributionRequest`
- `Recipient`
- `AccessGrant`
- `UsageGrant`
- `DatasetExport`

Distribution modes:
- **Private:** access restricted to authorized recipients.
- **Licensed:** use subject to a license or contract.
- **Open:** publication under an appropriate open-data license.

Authorization is checked at dataset and version level, and at record level where necessary. Technical access does not replace legal authorization to use the data.

Access revocation or suspension must be traceable. Obligations relating to copies already delivered must be defined contractually and in the distribution policy.

### 4.8 Audit and security

Entities:
- `AuditEvent`
- `SecurityEvent`
- `AccessLog`

Sensitive operations are logged: role changes, budget or rate changes, review decisions, payable creation, batch creation, releases, exports, and access grants or revocations.

Audit events must be protected against alteration by ordinary users. Logs should not unnecessarily contain personal data or sensitive content.

## 5. End-to-end business process

1. An authorized workspace creates a campaign or accepts operational responsibility for a campaign created by a sponsor.
2. Objectives, tasks, quality criteria, budget, compensation rules, and rights conditions are configured.
3. An eligible contributor submits a contribution.
4. The system records the submission, assets, metadata, and provenance.
5. Automated checks run against a specific revision.
6. If correction is required, the contributor submits a new revision.
7. An authorized reviewer examines the submission and makes the final decision.
8. If accepted and eligible for compensation, a payable is created.
9. Eligible payables are grouped into a payment batch.
10. Payments are executed and reconciled through the selected financial process.
11. Eligible contributions are incorporated into one or more datasets, subject to applicable rights.
12. The responsible workspace prepares a new version, validates it, and decides whether to release or distribute it.

## 6. Reference functional states

### 6.1 Campaign

`draft → configured → open → paused → completed`

Possible additional states: `cancelled`, `archived`.

A campaign may open only when its rules, responsible workspace, validation criteria, compensation terms, and rights information are sufficiently configured.

### 6.2 Contribution

`submitted → automated_check → awaiting_review → accepted | rejected | changes_requested`

After correction: `changes_requested → resubmitted → automated_check`.

Withdrawal or quarantine states must be defined for specific use cases and must not erase history.

### 6.3 Payable and payment

Payable: `pending → eligible → batched → settled`.

Additional states: `on_hold`, `cancelled`, `adjusted`.

Payment: `queued → processing → succeeded | failed`.

A failed payment does not settle the payable. It must be reconciled or retried without creating a duplicate payment.

### 6.4 Dataset and release

Dataset: `draft → active → archived`.

Version: `draft → validated → released`.

A `released` version is immutable. Any change to released content requires a new version.

## 7. Business rules and invariants

- **DM-001:** every campaign has a responsible workspace.
- **DM-002:** a campaign may be created by ORQELYA or an authorized external sponsor.
- **DM-003:** campaign creator, funder, and manager may be different actors.
- **DM-004:** every contribution is linked to a campaign and a contributor.
- **DM-005:** every contribution change creates a new revision.
- **DM-006:** automated checks cannot finally accept a contribution.
- **DM-007:** only an authorized reviewer makes the final decision; they cannot approve their own contribution.
- **DM-008:** an accepted contribution generates a payable only when campaign rules provide for it.
- **DM-009:** a payable can be settled only once, including across technical retries.
- **DM-010:** payments are grouped into batches without confusing batch creation with payment execution.
- **DM-011:** one responsible workspace administers each dataset in the MVP.
- **DM-012:** a dataset may receive contributions from multiple campaigns.
- **DM-013:** every record retains its provenance and usage restrictions.
- **DM-014:** data is not included or distributed where applicable rights do not permit it.
- **DM-015:** a released version is immutable.
- **DM-016:** every distribution is linked to an identifiable version and terms of use.
- **DM-017:** every sensitive operation is audited.
- **DM-018:** authorization is checked server-side and scoped to the relevant organization.

## 8. Cross-cutting non-functional requirements

- **Security:** contextual role-based access, workspace isolation, file protection, and secure secret management.
- **Privacy:** personal-data minimization, retention periods, withdrawal mechanisms, and handling of data-subject requests.
- **Traceability:** history of revisions, validations, decisions, rights, and distributions.
- **Integrity:** idempotent financial operations, immutable versions, and consistency checks.
- **Reliability:** asynchronous processing for files and expensive checks, with safe task retries.
- **Interoperability:** documented exports, explicit formats, and normalized metadata.
- **Observability:** technical logs, metrics, and alerts without unnecessary exposure of sensitive data.

## 9. MVP scope

### Included

1. Users, workspaces, memberships, and basic permissions.
2. Campaign creation and administration by ORQELYA and authorized sponsors.
3. Task, rule, quality-criteria, and rate configuration.
4. Contribution submission and revision management.
5. Basic automated checks and human review.
6. Final decision by an authorized reviewer.
7. Payables ledger and payment batch creation.
8. Dataset, source, record, and version management.
9. Controlled exports and rights-aware distribution.
10. Audit of sensitive operations.

### Out of initial scope

- Full public marketplace.
- Automated multi-provider and multi-country payments.
- Microservices.
- Training or hosting large AI models.
- Advanced automated annotation and autonomous AI decisions.
- Multi-workspace co-administration of a single dataset.
- Complex billing, multi-jurisdiction taxation, and general ledger accounting.

These capabilities may be considered in later releases after validating their needs and operational constraints.

## 10. MVP functional acceptance criteria

The MVP is functionally acceptable when these end-to-end scenarios are demonstrated:

1. ORQELYA or an authorized sponsor can create a campaign with a responsible workspace.
2. A contributor can submit a contribution and view its status.
3. Automated checks detect configured errors and preserve their results.
4. An authorized reviewer can accept, reject, or request changes; the contribution author cannot approve it.
5. An accepted, compensable contribution creates exactly one payable.
6. Multiple payables can be grouped into a batch; a payment failure does not cause duplicate settlement.
7. A responsible workspace can create a dataset supplied by multiple campaigns.
8. Every dataset record can be traced to its source contribution and rights conditions.
9. A released version cannot be modified; changes create a new version.
10. Distribution is permitted only when rights, version, and recipient allow it.
11. Sensitive actions are available in the audit trail.

## 11. Open questions before physical data modeling

The following remain unresolved and must not be assumed:

- Detailed delegation rules between ORQELYA, sponsor, and operating workspace.
- Quality thresholds and reviewer counts by data category.
- Appeal mechanisms and dispute deadlines.
- Payment methods, currencies, thresholds, and batch schedules.
- Record deduplication and merge rules.
- Data retention, deletion, and withdrawal policy.
- Standard licenses and contract templates.
- Export formats and size limits.

These decisions should be documented in ADRs or operational specifications before implementation.

## 12. Next step

After this specification is validated, produce:
1. detailed lifecycle diagrams;
2. the conceptual data model and cardinalities;
3. the data dictionary;
4. module interface contracts;
5. business test criteria.

Do not generate the ORM schema or application code until these elements have been validated.
