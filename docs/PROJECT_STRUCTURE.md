# ORQELYA — Project and Repository Structure

**Status:** Proposed structure aligned with the platform vision and Data-first MVP
**Branches:** `master` receives the code, features and French documentation; `main` is the English documentation mirror and does not diverge in code. See [Contributing](../CONTRIBUTING.md).

## 1. Purpose

ORQELYA has a long-term platform vision for several resource families. The first implementation cap is ORQELYA Data. The repository must support a focused Data MVP while keeping business boundaries clear enough to evolve later.

The repository is currently documentation-first. Do not create empty application scaffolding or claim that application modules already exist.

## 2. Current repository state

The repository contains governance, contribution policies, GitHub templates, licensing, strategic documentation, functional specifications, and conceptual models proposed for review.

A voice-collection prototype is delivered by [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14): the pages in `interface/`, the server and the database in `serveur/`. This is not the MVP. The [architecture](03-architecture/ARCHITECTURE.md) describes what exists, and section 4 remains a target.

## 3. Product architecture principle

Separate:
1. **Collaboration capabilities:** identity, workspace permissions, contributions, revisions, review orchestration, validation evidence, audit, version/release concepts, and access control.
2. **Specialized domains:** Data first; AI models, software assets, technical architectures, and research outputs only in later phases and after validation.

This is a business-boundary principle, not an instruction to build a universal plug-in engine immediately.

### MVP rule
- Implement the Data workflow end to end.
- Reuse only collaboration capabilities genuinely required by Data.
- Keep Data-specific rules in Data modules.
- Avoid premature generic entities, abstractions, and future modules.
- Extract shared capabilities after a second real domain validates their reuse.

## 4. Target repository structure

This is a target organization, not a claim that all directories already exist.

~~~text
ORQELYA/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/                 # Add when CI is defined
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── README.md
│   ├── STRATEGIC_VISION.md
│   ├── PROJECT_BLUEPRINT.md
│   ├── PROJECT_STRUCTURE.md
│   ├── RESOURCE_EXPANSION_ROADMAP.md
│   ├── 00-strategy/
│   ├── 01-product/
│   ├── 02-domain/
│   ├── 03-architecture/
│   ├── 04-delivery/
│   └── 05-operations/
├── src/                           # Introduce only at implementation start
│   ├── app/
│   ├── modules/
│   │   ├── identity/
│   │   ├── workspaces/
│   │   ├── campaigns/
│   │   ├── contributions/
│   │   ├── review/
│   │   ├── compensation/
│   │   ├── datasets/
│   │   ├── distribution/
│   │   └── audit/
│   ├── components/
│   ├── lib/
│   └── config/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── public/
├── .env.example
├── .gitignore
├── package.json
└── README.md
~~~

Future verticals — AI models, software assets, technical architectures, and research outputs — are intentionally not scaffolded. Add them only after discovery and a dedicated pilot are approved.

## 5. MVP module responsibilities

| Module | Responsibility | Must not own |
|---|---|---|
| identity | Account identity and authentication lifecycle | Workspace-specific business permissions |
| workspaces | Organizations, memberships, workspace roles | Dataset content or review decisions |
| campaigns | Data campaign brief, budget, rules, tasks, eligibility | Final review decisions |
| contributions | Data submissions, items, assets, revisions, source references | Final acceptance decisions |
| review | Automated checks, assignments, human decisions, appeals | Payment execution |
| compensation | Payables, batches, attempts, settlements, reconciliations | Dataset rights or content |
| datasets | Registry, records, versions, provenance, rights metadata | Sponsor billing |
| distribution | Private delivery, licensed access, release checks, exports | Creation of rights that do not exist |
| audit | Sensitive-action history and security events | Business decisions themselves |

Modules communicate through explicit interfaces. Avoid circular dependencies and direct access to another module's internal tables.

## 6. Future vertical boundaries

| Future domain | Specialist responsibilities | Entry condition |
|---|---|---|
| AI models | Artifact registry, model metadata, benchmarks, evaluation, releases | Funded or committed model-evaluation pilot |
| Software assets | Source references, build/tests, dependencies, security, licenses, releases | Real library/package contribution use case |
| Technical architectures | Design proposals, threat/cost/reliability review, decision records | Specialist reviewers and concrete problem |
| Research outputs | Manuscript revisions, editorial screening, peer review, ethics, corrections | Academic partner and credible review process |

Do not create empty directories for these domains. Define boundaries from real workflows.

## 7. Boundary and abstraction rules

- Keep campaigns and tasks Data-specific unless another domain demonstrates the same concept.
- A Data contribution is not automatically equivalent to a software pull request or a scientific manuscript submission.
- Reuse revisions, reviewers, decisions, and releases only where their semantics are genuinely equivalent.
- Keep validation profiles and acceptance criteria specialized by resource family.
- Do not assume every resource needs campaigns, compensation, dataset provenance, or open-data licensing.
- Do not introduce a universal `Resource` aggregate or plug-in runtime solely to anticipate future products.
- Revisit abstractions after a second real vertical is validated.

## 8. Data and file storage principles

- Store large binary assets outside the relational database; retain references and metadata.
- Record checksums and immutable source identifiers where appropriate.
- Preserve provenance at DatasetRecord level, linked to the exact source revision and item/asset.
- Keep contributor identity separate from data-subject identity.
- Record rights and restrictions at source/record level and evaluate them when composing versions and releases.
- Treat released dataset versions as immutable snapshots with reproducible manifests.
- Keep personal and sensitive data out of ordinary logs.

## 9. Documentation organization

- `STRATEGIC_VISION.md`: platform direction, product principles, and the Data-first cap.
- `PROJECT_BLUEPRINT.md`: actors, shared collaboration capabilities, Data MVP, and future verticals.
- `RESOURCE_EXPANSION_ROADMAP.md`: phases, decision gates, success criteria, and conditions for adding a vertical.
- `02-domain/`: detailed business specifications, lifecycles, and conceptual models.
- `03-architecture/`: architecture views, security/privacy, and ADRs.
- `04-delivery/`: MVP backlog, milestones, release criteria, and delivery tracking.
- `05-operations/`: campaign playbooks, review procedures, incidents, and support.

Keep one canonical source for each decision and link to it rather than duplicating requirements.

## 10. Architecture decisions before scaffolding

Each decision must be recorded in an ADR with context, options, decision, consequences, and owner. Current proposals are in the [technical decisions](03-architecture/DECISIONS_TECHNIQUES.md).

At minimum:
1. Application framework and runtime.
2. Database and ORM.
3. Authentication and contextual authorization.
4. Object storage and secure file access.
5. Background jobs and media processing.
6. Payment execution and reconciliation.
7. Deployment, secrets, backups, observability and recovery.
8. Security, privacy, retention and data-subject request handling.

Choose according to the approved pilot's constraints, team skills, budget and security needs. Do not choose a stack merely to anticipate future verticals.

## 11. Implementation order

1. Confirm the first product cap and pilot brief with the Lead Maintainer.
2. Resolve blocking Data-domain rules and the conceptual data model.
3. Define workspace, campaign, contribution, review, rights, payable, and dataset boundaries.
4. Approve technical ADRs.
5. Scaffold one deployable application and its CI.
6. Implement one end-to-end Data pilot workflow.
7. Measure quality, cost, user experience, and repeatability.
8. Consider a second vertical only after the Data gate is passed.

## 12. Completion criteria

- Strategic vision, blueprint, and roadmap express the same Data-first strategy.
- English and French documentation are equivalent.
- MVP boundaries are explicit.
- Future resource families are described as extensions.
- No empty application modules or unapproved technology choices are introduced.
