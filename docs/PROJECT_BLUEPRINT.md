# ORQELYA — Project Blueprint

**Status:** Initial concept and planning document  
**Product maturity:** Pre-MVP  
**Primary direction:** Data Operations platform with an open-core software strategy

## 1. Vision

Build infrastructure that turns responsibly sourced human contributions and raw data into documented, quality-controlled, reusable data assets for AI development.

## 2. Problem

AI teams often face difficulty obtaining representative, legally usable, well-documented datasets, especially for underrepresented languages and contexts. Data collection, annotation, quality assurance, provenance, and licensing are frequently fragmented.

ORQELYA aims to make these workflows more structured and auditable.

## 3. Initial market focus

- Initial operating market: Benin.
- Expansion opportunity: Francophone West Africa, then broader African markets.
- Potential customers: AI startups, research teams, universities, enterprises, public-interest institutions, and developers.

These are target segments to validate, not confirmed customers.

## 4. Product principles

- Consent, lawful collection, provenance, and usage rights must be recorded.
- Dataset quality must be measurable and reviewable.
- Contributors must see task instructions, acceptance criteria, and compensation terms before accepting work.
- Personal and sensitive data require appropriate safeguards.
- Multi-tenant access, audit logs, and versioning should be designed into the platform.
- Open formats and documented interfaces should be preferred.

## 5. Functional domains

### 5.1 Organization and project management

Organizations, members, roles, projects, campaigns, budgets, task instructions, and delivery milestones.

### 5.2 Data collection

Text, audio, image, video, and document collection with metadata such as language, locale, source, collection date, consent status, rights, and provenance. Offline-first collection may be evaluated for field operations.

### 5.3 Annotation studio

Task-specific interfaces, configurable schemas, instructions, assignments, annotation history, and review workflows.

### 5.4 Quality assurance

Reference tasks, double annotation, reviewer workflows, arbitration, acceptance criteria, and quality metrics.

### 5.5 Dataset management and distribution

Dataset documentation, versions, exports, access controls, license metadata, and controlled distribution. A public marketplace should only be introduced after rights and demand are validated.

### 5.6 AI workflows

Future capabilities may include preprocessing, evaluation, fine-tuning orchestration, model registries, and inference integrations. These are not part of the initial MVP commitment.

## 6. Business model hypotheses

- Data Operations: paid collection, annotation, and quality-assurance projects.
- Dataset licensing: access to datasets whose rights permit the proposed use.
- AI infrastructure: later-stage preparation, evaluation, and model-related services.

Validate demand and secure a paying pilot before building expensive infrastructure or collecting large datasets speculatively.

## 7. MVP direction

The first MVP should validate one narrow workflow end to end. A candidate is consent-based multilingual audio collection, transcription, review, metadata management, and export.

The MVP should prioritize project setup, collection, annotation, QA, traceability, and export. It should not begin with GPU infrastructure or a full marketplace.

## 8. Architecture direction

The implementation architecture is not yet finalized. Candidate building blocks may include a TypeScript web application, a relational database, object storage, background jobs, and isolated Python workers for data processing.

Architecture decisions must be documented and justified before implementation. Avoid premature microservices.

## 9. Non-functional requirements

- Security: authentication, authorization, tenant isolation, encryption, secrets management, and auditability.
- Privacy: data minimization, purpose limitation, retention controls, and rights management.
- Reliability: backups, observability, retry-safe background processing, and documented recovery procedures.
- Quality: reproducible pipelines, validation, versioning, and provenance.
- Accessibility: usable workflows for diverse contributors and devices.
- Interoperability: documented APIs and standard export formats.

## 10. Risks to validate

- Customer willingness to pay and repeat demand.
- Legal basis, consent, intellectual property, and dataset licensing.
- Annotation quality and contributor fraud.
- Storage, bandwidth, and processing costs.
- Contributor compensation and operational margins.
- Local and cross-border privacy obligations.

## 11. Success measures

- Cost per accepted data unit.
- Acceptance and rejection rates.
- Annotation agreement and reviewer correction rates.
- On-time project delivery.
- Gross margin per project.
- Customer retention and repeat purchases.
- Contributor retention and payment timeliness.
- Completeness of provenance and rights metadata.

## 12. Immediate next steps

1. Interview potential buyers and validate one concrete dataset need.
2. Secure a pilot customer or research partner.
3. Define the data specification, consent flow, quality criteria, and license for that pilot.
4. Produce a technical architecture and threat model.
5. Build only the workflow needed to deliver the pilot.
6. Measure operational cost and quality before expanding scope.
