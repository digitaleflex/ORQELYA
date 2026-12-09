# ORQELYA — Project Structure and Repository Organization

**Status:** Proposed baseline, pending team approval  
**Applies to:** `main` (English source) and `master` (French equivalent)

## 1. Purpose

This document defines how ORQELYA's repository, product documentation, and future application code should be organized.

The structure must reflect the product's business lifecycle:

**Campaign → Contribution → Review → Acceptance → Compensation → Dataset → Distribution**

The repository is currently documentation-first. Do not create empty application scaffolding or claim that application modules exist before implementation begins.

## 2. Repository today

The current repository contains project governance, contribution policies, GitHub templates, licensing, and the strategic and functional documents. It does not yet contain a production application, frontend, backend, database schema, or deployment stack.

Therefore, the first reorganization is documentation and architecture alignment. Application directories should be introduced when the team starts the implementation milestone.

## 3. Target repository structure

The following is the intended structure, not a claim about files already present:

```text
ORQELYA/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/                 # Add when CI is defined
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── README.md                  # Documentation index
│   ├── PROJECT_STRUCTURE.md       # This document
│   ├── STRATEGIC_VISION.md
│   ├── PROJECT_BLUEPRINT.md
│   ├── 00-strategy/
│   ├── 01-product/
│   ├── 02-domain/
│   ├── 03-architecture/
│   ├── 04-delivery/
│   └── 05-operations/
├── src/                           # Introduce at implementation start
│   ├── app/                       # Routes, layouts, page composition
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
│   ├── components/                # Shared UI components
│   ├── lib/                       # Shared technical utilities
│   └── config/
├── prisma/                        # Only if Prisma is selected
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── public/
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── LICENSE
```

Do not create a separate microservice for each module. The modules above are business boundaries inside one deployable application.

## 4. Business module responsibilities

| Module | Owns | Must not own |
|---|---|---|
| identity | Authentication identity and account lifecycle | Campaign-specific permissions |
| workspaces | Organizations, memberships, workspace roles | Dataset content |
| campaigns | Campaign brief, budget, rules, tasks, eligibility | Review decisions |
| contributions | Submission, files references, revisions, provenance | Acceptance decision |
| review | Review assignments, checks, decisions, appeals | Payment execution |
| compensation | Payable ledger, payment status, reconciliation | Dataset ownership |
| datasets | Dataset registry, records, versions, lineage, rights metadata | Customer billing |
| distribution | Private delivery, licensed access, open release gates | Rights creation |
| audit | Append-only records of sensitive actions | Business decisions themselves |

A module may call another module through an explicit service or application interface. Avoid circular dependencies and direct access to another module's internal tables or implementation.

## 5. Core domain boundaries

### Campaign
The campaign is the operational and financial container. It defines the scope, source of funding, rates, acceptance rules, intended use, rights conditions, and distribution target.

### Contribution
A contribution is an immutable submission proposal with one or more revisions. A new revision must not silently overwrite a previously accepted contribution.

### Review
A review is a recorded decision made against a specific contribution revision and a published rubric. Possible outcomes include accepted, rejected, changes requested, or escalated.

### Compensation
A payable amount is created only when the contribution is accepted under the campaign's published terms. Payment status and payment execution are separate from the acceptance decision.

### Dataset
A dataset is a governed collection of accepted records. Every release must preserve version, provenance, quality, and rights metadata.

### Distribution
Distribution is an authorization decision for a specific dataset version and recipient. A dataset is not public merely because it exists in the registry.

## 6. Application code organization

When implementation begins, keep route files thin. Routes should compose screens and delegate business behavior to modules.

Each module should contain only the folders it actually needs. A practical initial pattern is:

```text
src/modules/contributions/
├── components/
├── actions/
├── schemas/
├── services/
├── repositories/
└── types/
```

Do not create empty folders in every module by convention. Add a folder when there is code to put there. Keep shared UI in `src/components`; keep domain-specific UI inside its module.

The UI must not directly implement payment eligibility, acceptance rules, rights checks, or dataset publication rules. Those belong in server-side application/domain logic and must be tested independently.

## 7. Data and file storage principles

- Use a relational model for organizations, campaigns, submissions, reviews, ledger entries, datasets, and releases.
- Store large binary assets in object storage; store references, checksums, metadata, and access policies in the database.
- Preserve immutable identifiers and revision history for submissions and dataset releases.
- Keep payment ledger entries auditable; corrections should be represented by compensating entries, not silent edits.
- Separate personal/consent records from broadly accessible dataset metadata.
- Never treat a file URL as authorization. Access must be checked server-side.

The database engine, ORM, object-storage provider, and queue technology remain architecture decisions to be recorded in ADRs before implementation.

## 8. Documentation organization

The two existing documents remain the current canonical references until their content is deliberately split:

- `docs/STRATEGIC_VISION.md`
- `docs/PROJECT_BLUEPRINT.md`

Future detailed documents should be added by subject:

- `00-strategy/`: positioning, market assumptions, business model.
- `01-product/`: personas, user journeys, functional requirements.
- `02-domain/`: contribution lifecycle, acceptance rules, compensation, rights and dataset governance.
- `03-architecture/`: architecture overview, data model, security/privacy, architecture decision records.
- `04-delivery/`: MVP scope, milestones, backlog and release criteria.
- `05-operations/`: campaign operating procedures, review playbooks, incident and support procedures.

Avoid duplicating the same requirements across several documents. Keep one canonical source and link to it from the index.

## 9. Branch and language convention

- `main`: English canonical documentation and development branch.
- `master`: French equivalent, kept aligned with `main`.
- A functional or architectural decision must be reflected in both language versions.
- Do not develop two different product implementations on the two branches.
- Preserve the official Apache 2.0 license text in English.

## 10. Architecture decisions that must be made before scaffolding

Record each decision in an Architecture Decision Record (ADR), including context, options, decision, consequences, and date.

At minimum, decide:
1. Application framework and runtime.
2. Database and ORM.
3. Authentication and authorization model.
4. Object storage and file access strategy.
5. Background jobs and asynchronous processing.
6. Payment provider and reconciliation process.
7. Deployment, secrets, backups, and observability.

Do not select infrastructure because it is fashionable. Choose it against the pilot's constraints, operating budget, team skills, and security requirements.

## 11. Implementation order

1. Confirm product scope and business rules.
2. Define roles, workspace boundaries, and permissions.
3. Model campaigns, contributions, revisions, reviews, and acceptance.
4. Model the compensation ledger and payment lifecycle.
5. Model datasets, versions, rights metadata, and release gates.
6. Approve architecture decisions.
7. Scaffold the application and CI.
8. Implement one end-to-end pilot workflow.

## 12. Definition of done for repository reorganization

- Documentation index exists and links to canonical documents.
- Repository structure and module ownership are documented.
- English and French branches express the same decisions.
- No empty or speculative application scaffolding is introduced.
- No feature is described as implemented unless it exists and has been verified.
