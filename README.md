# ORQELYA

**Turning Contributions Into Intelligence.**

ORQELYA is a collaborative platform in design for proposing, improving, reviewing, versioning, and distributing trusted digital and scientific resources.

Its long-term direction may include datasets, AI models, software libraries and frameworks, technical architectures, and scientific publications. These families require different validation rules and specialist review processes.

> **Current status:** Pre-MVP. This repository documents the proposed product and domain. The workflows described here are not claims of already implemented production features.

## First product cap: ORQELYA Data

The first MVP focuses on collaborative data production and Data Operations:

1. ORQELYA or an authorized sponsor initiates a campaign with a responsible workspace.
2. Campaign tasks define work units, instructions, quality criteria, rights, deadlines, and compensation terms.
3. Contributors submit data or annotations as traceable contributions with revisions.
4. Automated checks provide evidence; an authorized human reviewer makes the final decision.
5. Accepted and eligible work creates a payable that can be grouped into a payment batch.
6. Eligible records from multiple campaigns can feed a governed dataset.
7. Dataset versions are immutable and distributed under controlled conditions.

The review process is inspired by pull requests, but dataset validation, software tests, model evaluation, and scientific peer review remain distinct workflows.

## Long-term resource families

| Family | Status |
|---|---|
| Datasets and data collections | **First MVP** |
| Pretrained AI models and adaptations | Later extension |
| Libraries, packages, and frameworks | Later extension |
| Technical architectures | Later extension |
| Scientific publications | Later extension |

The platform may reuse some collaboration capabilities, but it will not impose one universal acceptance rubric on every resource type.

## Product principles

1. Trust, rights, legal basis, consent where required, and provenance first.
2. Automated checks provide evidence; authorized people make final decisions where required.
3. Validation is specialized by resource family.
4. Revisions, decisions, versions, and releases are traceable.
5. Compensation and payment execution are explicit and separate.
6. Build one validated vertical at a time; avoid premature abstractions.

## Governance

| Person | Role |
|---|---|
| [@FructueuxJefferson](https://github.com/FructueuxJefferson) | Founder & Lead Maintainer |
| [@digitaleflex](https://github.com/digitaleflex) | Collaborator & Technical Contributor |

The Lead Maintainer approves canonical product scope and merges. Proposals become official only after acceptance through repository governance. See [GOVERNANCE.md](GOVERNANCE.md).

## Documentation

- [Documentation index](docs/README.md)
- [Strategic vision](docs/STRATEGIC_VISION.md)
- [Functional product blueprint](docs/PROJECT_BLUEPRINT.md)
- [Resource expansion roadmap](docs/RESOURCE_EXPANSION_ROADMAP.md)
- [Project structure](docs/PROJECT_STRUCTURE.md)
- [Domain functional specification](docs/02-domain/DOMAIN_SPECIFICATION.md)
- [Business and domain diagram atlas](docs/02-domain/DOMAIN_DIAGRAMS.md)

The code and features live on `master`. This branch (`main`) mirrors the documentation in English; see [Contributing](CONTRIBUTING.md) for which branch to start from and [Documentation index](docs/README.md) for the branch convention.

## Prototype

A first voice-collection journey is ready to try: campaign, consent, recording, review, amount due and export. This is not the MVP.

- [First test guide](docs/05-operations/GUIDE_PREMIER_TEST.md), for collaborators trying it
- [Pages](https://github.com/digitaleflex/ORQELYA/blob/master/interface/README.md), to change the look or add a page
- [Server](https://github.com/digitaleflex/ORQELYA/blob/master/serveur/README.md), to install it on EFLEX, update it and back it up

## Current priorities

The [development guideline](docs/04-delivery/LIGNE_DIRECTRICE.md) gives the order of work and the issues to pick up.

1. Put the voice-collection prototype online and have collaborators try it.
2. Confirm the rules left as assumptions and approve the [technical choices](docs/03-architecture/DECISIONS_TECHNIQUES.md).
3. Bring the engine closer to the domain specification and strengthen accounts.
4. Choose a bounded pilot case and identify its client, sponsor or partner.

No public marketplace, AI model platform, Git hosting service, scientific publication system, production API, or production deployment is currently announced.
