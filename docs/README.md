# ORQELYA Documentation

This directory contains the strategic, product, domain, architecture, delivery, and operational documentation for ORQELYA.

## Current canonical documents

- [Strategic Vision](STRATEGIC_VISION.md) — positioning, opportunity, business model, strategic choices, and execution sequence.
- [Functional Project Blueprint](PROJECT_BLUEPRINT.md) — actors, modules, workflows, rights, compensation, quality, distribution, MVP scope, and roadmap.
- [Project Structure](PROJECT_STRUCTURE.md) — repository organization, module boundaries, code organization principles, and implementation order.
- [Domain Functional Specification](02-domain/DOMAIN_SPECIFICATION.md) — actors, responsibilities, business processes, states, invariants, and MVP scope.

## Documentation domains

The following directories define the planned classification for future documents. Add files when their content is ready; do not create placeholder documents just to fill the tree.

| Directory | Scope |
|---|---|
| `00-strategy/` | Market assumptions, positioning, business model |
| `01-product/` | Personas, user journeys, functional requirements |
| `02-domain/` | Contribution lifecycle, acceptance, compensation, rights, dataset governance |
| `03-architecture/` | Architecture, data model, security, privacy, ADRs |
| `04-delivery/` | MVP scope, milestones, backlog, release criteria |
| `05-operations/` | Campaign playbooks, review procedures, incidents, support |

## Language convention

- `main` is the English canonical branch.
- `master` contains the corresponding French documentation.
- Strategic and functional decisions must remain equivalent across both branches.
