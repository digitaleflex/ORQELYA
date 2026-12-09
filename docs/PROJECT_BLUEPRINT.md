# ORQELYA — Functional Project Blueprint

**Status:** Strategic and functional baseline — pre-MVP  
**Product direction:** Collaborative data production and Data Operations  
**Initial market:** Benin, with an expansion path into Francophone West Africa

## 1. Strategic vision

ORQELYA is designed as a collaborative infrastructure for producing, validating, governing, and distributing datasets. It connects three sides of a data-production ecosystem:

- **Sponsors and customers** define data needs and fund campaigns.
- **Contributors** collect, transcribe, annotate, correct, or enrich data.
- **Reviewers and ORQELYA operators** verify submissions, enforce quality standards, and manage dataset releases.

The product applies a pull-request-inspired workflow to datasets: contributions are submitted as proposed changes, reviewed against explicit criteria, accepted or rejected, and recorded in a traceable history.

The intended outcome is not merely a file repository. It is a governed production system for reliable data assets.

## 2. Problem and opportunity

Organizations building AI systems often lack access to representative, documented, legally usable datasets. This is especially visible for African languages, local contexts, and multimodal data.

Current processes can be fragmented across spreadsheets, messaging applications, file storage, annotation tools, and manual payment records. ORQELYA aims to connect these operations in one auditable workflow.

## 3. Stakeholders and roles

### 3.1 Sponsor / Customer
- Defines the objective, scope, target population or source, format, volume, deadline, and intended use.
- Funds the campaign or provides an agreed funding arrangement.
- Reviews agreed milestones and receives the usage rights defined in the contract.
- Does not automatically own the dataset merely by financing it.

### 3.2 Contributor
- Applies to or is assigned to eligible tasks.
- Accepts the campaign instructions, compensation terms, consent requirements, and contribution agreement.
- Submits original data or annotations and responds to revision requests.
- Can view submission status, review reasons, accepted work, and payment records.

### 3.3 Reviewer / Quality controller
- Reviews submissions against campaign-specific criteria.
- Accepts, rejects, or requests changes with a reason.
- Escalates uncertain cases to arbitration.
- Must not approve their own contribution where separation of duties is required.

### 3.4 Campaign manager / ORQELYA operator
- Configures campaigns, budgets, task rules, reviewers, access, and delivery.
- Monitors quality, fraud indicators, cost, and progress.
- Maintains dataset documentation and rights metadata.

### 3.5 Dataset consumer
- Accesses a dataset through the permitted channel and license.
- Must comply with the applicable usage restrictions and attribution requirements.

## 4. Campaign types

1. **Commissioned campaigns:** a customer funds collection or annotation against a defined specification.
2. **ORQELYA-led campaigns:** ORQELYA identifies a strategic data gap and seeks grants, sponsors, or research partners.
3. **Community / Open Data campaigns:** a community contributes to a shared resource intended for open access where legal rights and funding terms permit.

Every campaign must identify its origin, funding source, owner/operator, data purpose, intended recipients, and distribution class.

## 5. Functional scope

### 5.1 Identity & Workspace
- User accounts and authentication.
- Organizations and workspaces.
- Roles and permissions scoped to an organization and campaign.
- Invitations, membership status, and audit events.
- Separation between sponsor, contributor, reviewer, and operator permissions.

### 5.2 Campaign Management
- Campaign creation, review, publication, pause, and closure.
- Campaign brief: purpose, data specification, modality, languages, geography, volume, deadlines, and intended use.
- Budget, unit rates, funding source, and spending limits.
- Contributor eligibility, task allocation, and reviewer assignment.
- Published acceptance criteria, revision rules, compensation terms, and dispute process.
- Campaign-level privacy, consent, rights, and distribution settings.

### 5.3 Contribution Engine — core differentiator
- Submission of a new data item or a proposed change to an existing item.
- File upload or structured form submission, depending on task type.
- Metadata capture: contributor, timestamp, source, language, location at an appropriate level of precision, consent evidence reference, provenance, and campaign.
- Immutable submission identifier and revision history.
- Status lifecycle: Draft → Submitted → Automated checks → In review → Accepted / Rejected / Changes requested → Resubmitted.
- Reviewer comments, decision reasons, and appeal or dispute records.
- Duplicate detection and integrity checks.
- Dataset integration only after acceptance.
- Exportable audit trail linking each dataset record to its contribution and review decision.

A contribution must not silently overwrite an accepted record. Corrections should create a new revision or a superseding record so that prior decisions remain auditable.

### 5.4 Collection & Annotation Studio
- Configurable task interfaces for text, audio, images, video, and structured data.
- Instructions, examples, validation rules, and required metadata.
- Transcription, classification, tagging, segmentation, and other annotation task types.
- Autosave and recovery for long tasks.
- Mobile-first workflows; offline collection can be evaluated for field campaigns.
- Consent capture and participant information where required.

### 5.5 Review & Quality
- Automatic checks: file type, size, duration, schema, required fields, corruption, and duplicate candidates.
- Human review with campaign-specific rubrics.
- Sampling, double annotation, reference tasks, and reviewer calibration.
- Quality scores and disagreement measurement where appropriate.
- Escalation and arbitration for disputed or ambiguous cases.
- Reviewer workload and performance monitoring.
- Decision history and reason codes.

Quality scores should support review and diagnosis; they should not become an opaque or arbitrary basis for withholding earned compensation. Campaign rules must explain how quality affects acceptance.

### 5.6 Compensation Engine
- Default payment unit: **one accepted contribution**.
- Campaign publishes rates and acceptance criteria before contributors start.
- Record gross amount due, currency, status, adjustments, and payment reference.
- States such as Pending review, Accepted / Payable, Payment processing, Paid, Disputed, and Cancelled with reason.
- Idempotent payment processing and reconciliation.
- Contributor-visible ledger and downloadable statement.
- Fraud controls, duplicate-payment prevention, and dispute handling.

Payment is triggered by acceptance under the campaign rules. ORQELYA must not advertise instant payment unless a real payment provider and settlement process support it. Tax, identity-verification, and payment-provider obligations must be assessed for the operating countries.

### 5.7 Dataset Registry & Versioning
- Dataset record with title, description, purpose, modality, languages, schema, size, coverage, limitations, and quality report.
- Dataset versioning and release notes.
- Lineage from each included record to its contribution and review.
- Provenance, consent, rights, retention, and license metadata.
- Dataset status: private, licensed, restricted, or open.
- Deletion, correction, withdrawal, and takedown workflows where legally or contractually required.
- Reproducible exports and integrity checksums.

### 5.8 Distribution Engine
- Private delivery to authorized customers.
- Licensed access with explicit terms, permitted purposes, duration, and restrictions.
- Open publication only after rights, privacy, consent, and funding checks.
- Downloadable packages and documented APIs in later phases.
- Access logs, rate limits, revocation, and version pinning.

A mixed distribution model is the target: private, licensed, and open datasets can coexist. Each dataset and each version must have an explicit distribution classification.

### 5.9 Administration & Audit
- User, organization, campaign, and permission administration.
- Moderation and abuse reporting.
- Audit log for sensitive actions and data access.
- Campaign and platform-level reporting.
- Operational dashboards for delivery, quality, costs, and contributor payments.

## 6. Rights, ownership, and licensing policy

### 6.1 Default ownership model
The strategic default is for ORQELYA to hold the transferable rights it can lawfully acquire in datasets produced through the platform. This is a contractual target, not an automatic legal consequence of hosting or processing data.

Before a campaign starts, ORQELYA must establish a documented rights chain covering:
- Rights in source material and third-party content.
- Contributor agreements and assignment or license of rights in contributed work, where legally possible.
- Participant consent and permissions where personal data, voice, image, or other identifiable information is involved.
- Customer agreement and the usage rights granted to the sponsor.
- Applicable privacy, research, sector-specific, and cross-border requirements.

Personal-data subjects' statutory rights are not owned by ORQELYA and cannot be overridden by a contributor agreement or dataset ownership clause.

### 6.2 Customer rights
A customer that funds a campaign receives the rights explicitly stated in the campaign agreement. The agreement should define whether the customer receives internal, research, commercial, non-exclusive, or exclusive usage rights, plus duration, territory, sublicensing, attribution, redistribution, and confidentiality terms.

Funding alone does not imply ownership. Any exclusivity must be explicitly priced and agreed, and must not conflict with participant rights, third-party rights, or prior commitments.

### 6.3 Contributor terms
Before starting a task, each contributor must be informed of:
- The campaign purpose and intended use.
- What they are asked to collect or create.
- The acceptance criteria and review process.
- The compensation rate and payment trigger.
- The rights granted or assigned and any attribution terms.
- Privacy, consent, confidentiality, and prohibited collection rules.
- The process for corrections, rejection, and disputes.

### 6.4 Open Data eligibility
A dataset may be released as Open Data only after a documented release review confirms that:
- ORQELYA has sufficient rights to publish and license it.
- Consent and collection terms allow public release and the intended reuse.
- Personal and sensitive data have been lawfully handled and, where necessary, anonymized or excluded.
- Third-party materials and database rights have been cleared.
- Sponsor funding terms do not prohibit open publication.
- A suitable dataset license and attribution requirements are recorded.

If these conditions are not met, the dataset must remain private or be distributed under narrower terms.

## 7. Business model

- **Data Operations services:** campaign setup, collection, annotation, review, and delivery.
- **Dataset licensing:** licensed access to datasets for which ORQELYA has the necessary rights.
- **Sponsored and grant-funded initiatives:** strategic datasets developed with institutional or philanthropic support.
- **Later-stage services:** APIs, managed data pipelines, evaluation, and AI-related services.

Commercial viability must be measured at campaign level: customer revenue or funding, contributor compensation, reviewer cost, operations, storage, payment fees, and gross margin.

## 8. MVP scope and exclusions

### MVP must prove
1. An operator can create a campaign with a clear specification and budget.
2. A contributor can understand the rules and submit a contribution.
3. The system can record provenance and required consent metadata.
4. A reviewer can accept, reject, or request changes with a reason.
5. Only accepted contributions become payable under the campaign rules.
6. Accepted contributions can be assembled into a versioned dataset.
7. An operator can deliver the dataset through a controlled channel with documented rights.

### Explicitly out of scope for the first MVP
- Public dataset marketplace with self-service checkout.
- General-purpose model training platform.
- GPU orchestration and hosted inference.
- Microservices and multi-region distributed architecture.
- Complex bidding, token, or speculative contributor-reputation economies.
- Automated legal approval or automatic anonymization guarantees.

### Candidate pilot
A consent-based multilingual audio collection and transcription campaign. Validate the buyer, language pair, participant recruitment, consent process, target volume, review rubric, unit economics, and intended license before development or collection at scale.

## 9. Non-functional requirements
- Security: authentication, least-privilege authorization, tenant isolation, encryption, secrets management, and audit logs.
- Privacy: purpose limitation, data minimization, retention schedules, access restriction, and deletion/withdrawal workflows.
- Reliability: backups, monitoring, retry-safe jobs, integrity checks, and recovery procedures.
- Quality: reproducible validation, documented rubrics, versioning, and provenance.
- Accessibility: usable on low-bandwidth connections and common mobile devices.
- Interoperability: documented APIs and standard export formats.
- Financial integrity: immutable payment ledger, reconciliation, and duplicate-payment prevention.

## 10. Success metrics
- Cost per accepted contribution and per accepted data unit.
- Submission acceptance, rejection, and revision rates.
- Reviewer agreement and adjudication rate.
- Time from submission to decision and payment.
- On-time campaign completion.
- Gross margin per campaign.
- Repeat customer rate.
- Contributor retention and payment timeliness.
- Percentage of dataset records with complete provenance and rights metadata.
- Number of releases passing the rights and privacy review.

## 11. Main risks and controls

| Risk | Required control |
|---|---|
| Low-quality or fabricated submissions | Reference tasks, duplicate detection, reviewer sampling, audit trail |
| Volume gaming | Pay only accepted work; define unit and acceptance criteria clearly |
| Unclear ownership | Rights chain and signed contributor/customer agreements |
| Unauthorized public release | Dataset release checklist and approval gate |
| Sensitive-data exposure | Data minimization, restricted access, security review, legal/ethics approval where required |
| Unprofitable campaigns | Budget caps, cost tracking, pilot unit economics |
| Payment disputes or fraud | Transparent rules, immutable ledger, reconciliation, appeal process |

## 12. Architecture direction

Architecture is not finalized. Start with a modular monolith and clear domain boundaries. A relational database, object storage, background jobs, and a web application are likely building blocks. Avoid microservices, GPU infrastructure, and marketplace complexity until a pilot demonstrates the need.

## 13. Execution roadmap

### Phase 0 — Validation and governance
- Interview potential buyers and research partners.
- Select one narrow pilot dataset.
- Define rights, consent, contributor terms, quality rubric, rates, and distribution license.
- Validate the campaign budget and unit economics.

### Phase 1 — Operational MVP
- Identity and workspaces.
- Campaign creation and task instructions.
- Contribution submission and revision history.
- Review, acceptance, and rejection.
- Accepted-contribution payment ledger.
- Dataset versioning and controlled export.

### Phase 2 — Repeatability
- Multiple campaign templates and modalities.
- Reviewer calibration and advanced quality metrics.
- Customer portal and reporting.
- Licensed dataset access workflows.

### Phase 3 — Ecosystem expansion
- Open dataset catalog and community campaigns.
- APIs and integrations.
- Additional languages and modalities.
- Advanced AI data services where validated demand exists.

## 14. Immediate decisions still required
- First paying customer or funding partner.
- First dataset specification and modality.
- Campaign-level contributor agreement and customer license template.
- Applicable privacy and research review requirements in the pilot jurisdiction.
- Payment provider and operational payment process.
- Exact MVP architecture and backlog.
