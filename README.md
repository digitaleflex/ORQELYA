# ORQELYA

**Turning Contributions Into Intelligence.**

ORQELYA is a collaborative data-production and Data Operations platform in design. It aims to connect organizations that need datasets, contributors who collect or annotate data, and reviewers who validate the resulting contributions.

Its purpose is to turn responsibly sourced human contributions into documented, quality-controlled, traceable datasets that can be used under clearly defined rights.

The initial focus is on African data ecosystems, including underrepresented languages and multimodal data, starting in Benin and with a path toward Francophone West Africa.

> **Project status:** Pre-MVP. This repository currently documents the vision and planned product. The workflows described here are not claims of already implemented production features.

## How ORQELYA is intended to work

1. **A campaign is defined:** a customer, research partner, or ORQELYA itself specifies the data need, budget or funding source, collection rules, quality criteria, deadlines, and intended usage.
2. **Contributors submit work:** contributors collect, transcribe, annotate, correct, or enrich data according to the campaign instructions.
3. **Submissions are reviewed:** automated checks and human reviewers assess each contribution against published acceptance criteria.
4. **Accepted contributions are integrated:** accepted changes become part of a traceable dataset version. Rejected or revision-requested submissions retain a review history.
5. **Accepted work is compensated:** contributors become eligible for payment only when their contribution is accepted, subject to the campaign's published terms.
6. **Datasets are governed and distributed:** ORQELYA manages dataset versions and rights, then provides private, licensed, or open access according to the applicable agreements and legal constraints.

The review workflow is inspired by pull requests in collaborative software development: a contribution is proposed, checked, reviewed, accepted or rejected, and recorded in the dataset's history.

## Three campaign origins

- **Commissioned campaigns:** a company, university, research center, or institution funds a dataset or annotation project.
- **ORQELYA-led campaigns:** ORQELYA identifies a strategic data gap, defines a collection initiative, and seeks sponsors or partners.
- **Community and open-data campaigns:** contributors build shared resources intended for free access when rights, consent, and funding conditions allow it.

## Product domains

- **Identity & Workspace:** organizations, users, roles, projects, and permissions.
- **Campaign Management:** briefs, budgets, task definitions, eligibility, deadlines, and campaign terms.
- **Contribution Engine:** submissions, revisions, change history, provenance, and status tracking.
- **Collection & Annotation Studio:** text, audio, image, video, and structured-data workflows.
- **Review & Quality:** automated validation, human review, arbitration, quality metrics, and acceptance decisions.
- **Dataset Registry:** dataset documentation, versions, lineage, schemas, and rights metadata.
- **Compensation Engine:** calculation of amounts due for accepted contributions, payment records, and dispute handling.
- **Distribution Engine:** controlled exports, APIs, private delivery, licensing, and open publication where permitted.

## Core policy decisions

- **Compensation:** the default rule is payment per accepted contribution. Every campaign must publish its acceptance criteria, rates, review process, revision rules, and dispute procedure before work begins. Rejected work is not payable by default unless campaign terms state otherwise.
- **Dataset rights:** the intended default is for ORQELYA to hold the rights it can lawfully acquire in datasets produced through the platform. This does not override personal-data rights, third-party intellectual property, source restrictions, or rights that cannot legally be assigned. Contributors must agree to clear contribution terms, and each campaign must define the rights chain.
- **Commissioning customers:** a customer funding a campaign receives the usage rights expressly stated in the campaign agreement. Depending on the agreement, these may be internal, research, commercial, non-exclusive, or exclusive rights. Funding alone does not automatically transfer ownership.
- **Distribution:** ORQELYA supports a mixed model: private datasets, licensed datasets, and open datasets. A dataset may be published openly only when its rights, consent, privacy safeguards, and funding terms permit that publication.
- **Sensitive data:** medical, biometric, location, and other sensitive data require heightened review, data minimization, access controls, and any applicable legal or ethics approvals. ORQELYA must not imply that a simple contributor upload is sufficient authorization.

## Product principles

1. Rights, lawful basis, consent, and provenance first.
2. Quality is measured against explicit acceptance criteria.
3. Contributors see the task, rate, and rules before they begin.
4. Every decision and dataset change is traceable.
5. Security, privacy, and tenant isolation are foundational.
6. Build in stages and validate demand with a paid pilot before expanding.

## Open-core direction

The software in this repository is licensed under **Apache License 2.0**. Software licensing is separate from dataset ownership, personal-data rights, trademarks, and service terms. See [LICENSING.md](LICENSING.md).

## Project team

| Person | Role |
|---|---|
| [@FructueuxJefferson](https://github.com/FructueuxJefferson) | Founder & Lead Maintainer |
| [@digitaleflex](https://github.com/digitaleflex) | Collaborator & Technical Contributor |

See [GOVERNANCE.md](GOVERNANCE.md).

## Documentation

- [Documentation index](docs/README.md)
- [Project structure](docs/PROJECT_STRUCTURE.md)

- [Strategic vision](docs/STRATEGIC_VISION.md)
- [Functional project blueprint](docs/PROJECT_BLUEPRINT.md)
- [Licensing policy](LICENSING.md)
- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Governance](GOVERNANCE.md)

## Current priorities

The first milestone is not a public marketplace. It is a narrow end-to-end pilot that validates campaign setup, contributor submissions, review, acceptance-based compensation records, dataset versioning, and controlled delivery.

A candidate pilot is consent-based multilingual audio collection and transcription. The exact language pair and buyer must be validated before launch.

No production deployment, stable API, or production-ready marketplace is currently announced.
