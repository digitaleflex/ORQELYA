# ORQELYA — Functional Product Blueprint

**Status:** Product baseline proposal — pre-MVP  
**Direction:** Collaborative platform for trusted digital and scientific resources  
**First product cap:** ORQELYA Data

## 1. Product structure: shared core and specialized verticals

ORQELYA has a broader platform ambition, but its first product remains focused on data.

### 1.1 Shared collaboration capabilities
- Identity, organizations, workspaces, memberships, roles, and permissions.
- Contribution submissions, proposed changes, and immutable revisions.
- Review assignments, comments, decisions, and appeals.
- Validation runs, evidence, and versioned rules.
- Versioning, release history, and audit.
- Rights, access grants, and controlled distribution.

The first MVP implements only the subset required by the Data workflow. It must not attempt to deliver a universal engine.

### 1.2 Specialized resource domains

| Domain | Resources | Specialist validation | Order |
|---|---|---|---|
| Data Operations | Text, audio, image, video, structured datasets | Campaigns, annotation, provenance, rights, quality review, compensation, dataset releases | **MVP 1** |
| AI Models | Pretrained and adapted models | Model metadata, reproducible benchmarks, safety, licenses | Later |
| Software Assets | Libraries, packages, frameworks | Build, tests, dependencies, security, compatibility, licenses | Later |
| Technical Architectures | System designs and engineering proposals | Design review, threats, cost, reliability | Later |
| Research Outputs | Papers and research artifacts | Editorial screening, methodology, citations, peer review, ethics | Later |

A common proposal-and-review mechanism does not imply identical acceptance criteria or reviewer qualifications across resource types.

## 2. Product actors

### 2.1 Platform Administrator
Manages global configuration, security controls, and privileged operations.

### 2.2 Workspace Owner
Manages members, workspace roles, and the resources the workspace is responsible for.

### 2.3 Sponsor / Customer
Expresses a need, funds a campaign, and receives only the usage rights explicitly granted by the applicable agreement.

### 2.4 Campaign Manager
Configures a Data campaign, its tasks, budgets, contributors, acceptance criteria, and operations.

### 2.5 Contributor
Submits original data, annotations, corrections, or enriched records. May differ from the data subject.

### 2.6 Reviewer
Examines automated results and evidence, then makes the final decision when authorized. A reviewer cannot approve their own contribution.

### 2.7 Dataset Manager
Administers dataset metadata, versions, and releases on behalf of the responsible workspace.

### 2.8 Consumer / Recipient
Accesses a released dataset under its license, purpose, and restrictions.

## 3. First domain: ORQELYA Data

### 3.1 Campaign management
- Campaign creation by ORQELYA or an authorized external sponsor.
- A responsible workspace is mandatory for every campaign.
- Separate initiator, creator, sponsor, manager, and reviewer roles.
- Campaign brief: purpose, modality, languages, target area, volume, deadline, intended use, and recipient.
- Tasks with explicit instructions, work units, eligibility, and reviewer assignment.
- Budget, compensation terms, acceptance criteria, and review timelines.
- Rights, legal-basis, consent, retention, and distribution requirements.
- States: draft, configured, open, paused, completed, cancelled, archived.

### 3.2 Contribution and change proposal

The Data workflow is inspired by pull requests; it does not require a literal Git pull request.

- A contribution is a submission envelope and may contain multiple individually traceable items.
- Each item is linked to the task it is intended to satisfy.
- Submission and item revisions are immutable.
- File references, checksums, metadata, provenance, author, timestamps, and rule versions are retained.
- Review decisions reference the exact revision examined.
- Partial acceptance is supported when a submission contains multiple items.
- A file is not automatically equivalent to a work unit or a payable.

### 3.3 Collection and annotation
- Configurable workflows for text, audio, images, video, and structured data.
- Campaign-specific instructions, examples, required metadata, and acceptance rules.
- Task types: collection, transcription, classification, segmentation, tagging, and correction.
- Binary assets stored outside the relational database; metadata and references remain in the application.
- Mobile-friendly contributor journeys.
- Offline collection only if the selected pilot requires it.

### 3.4 Review and quality
- Automated checks: format, size, duration, resolution, schema, required fields, corruption, and duplicate candidates.
- Human review using campaign-specific rubrics.
- Reviewer eligibility, assignment, comments, and reasoned decisions.
- Decisions: accept, reject, request changes.
- Optional sampling, double review, calibration, and arbitration by category.
- Conflict-of-interest checks.
- Versioned validation rules and retained results.

Automated checks provide evidence; an authorized human reviewer makes the final decision.

### 3.5 Rights, consent, and provenance
- Separate the contributor from the data subject.
- Record provenance linking each dataset record to its contribution, revision, item, and source asset.
- Preserve consent evidence where consent is the applicable legal basis.
- Represent other applicable legal bases and relevant source licenses.
- Attach rights and restrictions to sources and records; evaluate them when composing versions and releases.
- Block inclusion or distribution when rights are absent, incompatible, expired, or insufficient.
- Define correction, withdrawal, retention, and takedown procedures.

A workspace administers a dataset but does not automatically own all data in it. Funding a campaign does not automatically transfer rights to the sponsor.

### 3.6 Compensation and payment batches
- A payable is created only for accepted and eligible work under published campaign rules.
- It retains amount, currency, calculation basis, beneficiary, and compensation-rule version.
- Eligible payables are grouped into batches.
- Batch items, payment attempts, settlement confirmations, and reconciliations are separate records.
- Retries must be idempotent to prevent duplicate settlement.
- Initial execution may be manual or provider-assisted; automated integrations require a separate decision.

### 3.7 Dataset registry and versioning
- Metadata: title, purpose, modality, languages, schema, coverage, limitations, quality report, responsible workspace.
- A dataset may aggregate eligible records from multiple campaigns; one campaign may supply multiple datasets.
- Each record retains provenance to its exact source revision and item/asset.
- Rights and restrictions are checked before inclusion.
- A version freezes the exact record set and build metadata.
- Released versions are immutable and include release notes.

### 3.8 Distribution and access
- Private delivery to authorized recipients.
- Licensed access with explicit terms, purposes, duration, and restrictions.
- Open publication only after rights, privacy, and funding checks.
- Version-pinned exports, access grants, revocation, and delivery audit.
- APIs and broader catalog capabilities are later-stage items.

### 3.9 Administration and audit
- Administration of users, workspaces, campaigns, reviewers, and permissions.
- Moderation and abuse reporting.
- Audit trail for sensitive actions and data access.
- Campaign, quality, cost, and payment reporting.

## 4. Shared collaboration model: shared versus specialized

| Capability | Shared concept | Data-specific implementation |
|---|---|---|
| Contribution | Submission, proposed change, revisions, history | Contribution items, assets, task links |
| Review | Assignment, reviewer, comments, decision, appeal | Data quality rubric, double annotation, calibration |
| Validation | Run, result, evidence, rule version | File, schema, duplicate, metadata checks |
| Versioning | Immutable approved version and release history | Record snapshots, manifests, dataset documentation |
| Governance | Actor, permission, rights, audit | Consent, data subject, provenance, retention |
| Compensation | Optional capability | Payables and batches for eligible Data campaigns |

Do not build generic abstractions beyond the Data MVP's needs. When a second domain is selected, compare its actual workflow with Data and extract only proven shared capabilities.

## 5. Future domains — outside MVP 1

### ORQELYA AI
Model registry, model cards, evaluation profiles, reproducible benchmarks, evaluation evidence, and license/safety checks. A model release requires benchmarks specific to that resource type.

### ORQELYA Software
Proposals for libraries, packages, and frameworks; integration with existing source repositories; build, tests, dependencies, security, compatibility, licenses, human review, and releases. This does not imply Git hosting.

### ORQELYA Architecture
Architecture proposals, constraints, assumptions, security, reliability, scalability, cost reviews, and scenario-based validation.

### ORQELYA Research
Manuscript submission and revision, editorial screening, specialist peer review, methodology, citations, ethics, research integrity, and correction history.

These domains require separate discovery, specialist governance, and approval. They are not MVP commitments.

## 6. MVP 1 scope and exclusions

### The MVP must prove
1. ORQELYA or an authorized sponsor can initiate a Data campaign with a responsible workspace.
2. The campaign defines tasks, work units, budget, rules, and rights conditions.
3. A contributor can submit traceable items and revisions.
4. Automated checks preserve their results.
5. An authorized reviewer makes a reasoned decision on the exact revision.
6. Accepted and eligible work creates exactly one payable.
7. Payables can be batched and reconciled without duplicate settlement.
8. Multiple campaigns can supply one governed dataset.
9. Every record is traceable to its sources and restrictions.
10. A version freezes a reproducible record set and can be released under controlled conditions.

### Explicitly out of scope
- AI model registry, training, hosted inference, GPU orchestration.
- Software package registry or Git hosting.
- Technical architecture review product.
- Scientific publication and peer-review product.
- Public marketplace and self-service checkout.
- Universal resource plug-in engine.
- Microservices and multi-region distributed infrastructure.
- Automated legal approval or anonymization guarantees.

### Candidate pilot
A multilingual audio dataset with governed collection and transcription is a candidate because it tests collection, quality review, provenance, rights, compensation, versioning, and delivery. The exact dataset, languages, buyer/funder, collection protocol, legal basis, volume, budget, and economics remain to be validated.

## 7. Non-functional requirements

- Security: server-side authorization, workspace isolation, least privilege, secure file access.
- Privacy: minimization, controlled retention, legal-basis evidence, withdrawal, data-subject requests.
- Integrity: immutable revisions/releases, idempotent financial operations, checksums, reproducible manifests.
- Reliability: asynchronous processing, safe retries, observable workflows.
- Interoperability: documented exports and explicit metadata.
- Auditability: actor, action, resource, timestamp, decision, evidence references.
- Usability: mobile-first contributor journeys and clear review interfaces.

## 8. Architecture direction

Start with a modular monolith. Implement the Data vertical end to end and keep its campaign, collection, compensation, dataset, and rights rules in specialized modules.

Reuse identity, workspace permissions, history, review, versioning, audit, and access concepts only when their semantics are genuinely shared. Do not build a universal resource engine or future vertical modules before a second domain is validated.

## 9. Roadmap

Detailed phases and decision gates are maintained in [Resource Expansion Roadmap](RESOURCE_EXPANSION_ROADMAP.md): Phase 0 alignment and pilot validation; Phase 1 Data MVP; Phase 1.5 operational repeatability; Phase 2 one additional vertical; Phase 3 further specialist domains; Phase 4 ecosystem capabilities where justified.

## 10. Governance

The repository identifies Fructueux (@FructueuxJefferson) as Founder & Lead Maintainer and Eurin HASH (@digitaleflex) as Collaborator & Technical Contributor. The Lead Maintainer approves canonical product scope and merges. Strategic and architecture proposals are reviewed before becoming official references.

## 11. Open decisions before implementation

- First customer, sponsor, or funding partner.
- Exact pilot dataset, modality, languages, volume, intended use.
- Unit of contribution, validation, dataset inclusion, and compensation.
- Pilot legal basis, consent, rights documentation.
- Reviewer assignment, conflicts of interest, appeals, quality rubric.
- Payment execution and batch frequency.
- Retention, withdrawal, correction, takedown.
- Approved framework, database, ORM, storage, jobs, deployment, and security controls.

Do not generate the physical schema or application scaffolding before blocking business decisions and ADRs are approved.
