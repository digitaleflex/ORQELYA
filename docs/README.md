# ORQELYA Documentation

This directory contains the strategic, product, domain, architecture, delivery, and operational documentation for ORQELYA.

## Canonical product documents

- **[Development guideline](04-delivery/LIGNE_DIRECTRICE.md) — read first to code: what is decided, the milestones and the issues in order.**
- [Pages](01-product/PAGES.md), [architecture](03-architecture/ARCHITECTURE.md), [engine](03-architecture/MOTEUR.md) and [technical decisions](03-architecture/DECISIONS_TECHNIQUES.md) of the first version.
- [Strategic Vision](STRATEGIC_VISION.md) — platform direction, product principles, and the Data-first cap.
- [Functional Product Blueprint](PROJECT_BLUEPRINT.md) — actors, shared collaboration capabilities, Data MVP, and future verticals.
- [Resource Expansion Roadmap](RESOURCE_EXPANSION_ROADMAP.md) — phases, decision gates, success criteria, and conditions for adding another vertical.
- [Project Structure](PROJECT_STRUCTURE.md) — repository organization, module boundaries, and architecture principles.
- [Domain Functional Specification](02-domain/DOMAIN_SPECIFICATION.md) — actors, business processes, states, invariants, and Data MVP scope.
- [Business and Domain Diagram Atlas](02-domain/DOMAIN_DIAGRAMS.md) — conceptual views, CDM, workflows, compensation, datasets, rights, and lineage.
- [Conceptual Dictionary of the Data Domain](02-domain/DATA_DICTIONARY.md) — entities, conceptual attributes, and cardinalities (decisions #3 to #11).
- [First Test Guide](05-operations/GUIDE_PREMIER_TEST.md) — try the prototype with the three roles.
- [OWASP ASVS Level 1 Security Review](05-operations/REVUE_SECURITE_ASVS_N1.md) — results, known limitations, and the human review to sign (#26).

## Documentation domains

| Directory | Scope |
|---|---|
| `00-strategy/` | Positioning, market assumptions, business model, strategic decisions |
| `01-product/` | Personas, user journeys, product requirements |
| `02-domain/` | Contribution lifecycle, acceptance, compensation, rights, and Data/future-domain models |
| `03-architecture/` | Architecture views, data model, security, privacy, and ADRs |
| `04-delivery/` | MVP backlog, milestones, release criteria, and delivery tracking |
| `05-operations/` | Campaign playbooks, review procedures, incidents, and support |

## Language convention, branches, and governance

- `master` receives the code, the features, and the French documentation.
- `main` is the English documentation mirror of `master`; it must not diverge in code or carry features of its own.
- Code and feature work starts from `master`, following the [development guideline](04-delivery/LIGNE_DIRECTRICE.md).
- English documentation changes start from `main`; strategic and functional decisions must remain equivalent across both branches.
- A proposal becomes canonical only after acceptance through repository governance.
