# ORQELYA — Product Roadmap and Resource Expansion Plan

**Version:** 1.0 — proposal for Lead Maintainer review  
**Status:** Pre-MVP  
**First product cap:** ORQELYA Data  
**Principle:** one validated resource vertical at a time

## 1. Purpose and product north star

ORQELYA aims to turn contributions and proposed changes into trusted, reviewed, versioned, and reusable digital or scientific resources.

The common pattern is:

**Propose → Revise → Validate → Review → Decide → Version → Release → Discover/Use.**

This does not impose the same tests, reviewers, rights, or release rules on every resource. The roadmap separates shared collaboration capabilities from specialized domains.

This roadmap is a proposal. The Founder & Lead Maintainer validates the canonical scope and any change of execution cap.

## 2. Roadmap overview

| Phase | Product focus | Expected outcome | Decision gate |
|---|---|---|---|
| 0 | Alignment and pilot validation | First cap confirmed, bounded Data pilot defined, blocking domain questions resolved | Lead Maintainer confirms scope and feasibility |
| 1 | ORQELYA Data MVP | Complete and auditable data-production workflow | Pilot accepted by a real partner or sponsor |
| 1.5 | Operational hardening | Repeatable campaigns, measured quality and unit economics | Data workflow is operationally repeatable |
| 2 | One additional vertical | Bounded pilot for one selected resource family | Demand and specialist validation demonstrated |
| 3 | Further verticals | Gradual expansion to other families | Each vertical passes its own governance and validation gate |
| 4 | Ecosystem layer | Catalog, APIs, integrations, possible marketplace | Multiple verticals demonstrate real usage |

No calendar dates are assigned yet. Timing depends on team capacity, pilot funding, scope, and the Lead Maintainer's priorities.

## 3. Phase 0 — Alignment and pilot validation

**Objective:** decide exactly what the first product must prove before building.

### Workstreams
1. Confirm the platform framing and Data-first cap.
2. Confirm product ownership and the decision process.
3. Select one concrete dataset use case and its consumer.
4. Identify a customer, sponsor, grant, or committed pilot partner.
5. Define modality, languages, source, target volume, intended use, and exclusions.
6. Define contribution units, instructions, acceptance criteria, quality rubric, and reviewer roles.
7. Define legal basis, consent where required, rights chain, retention, and distribution.
8. Validate budget, contributor compensation, review cost, payment process, and unit economics.
9. Resolve blocking business questions before physical schema and application scaffolding.
10. Approve the initial backlog and technical ADRs.

### Exit criteria
- [ ] Lead Maintainer confirms the first product cap.
- [ ] A pilot brief is approved.
- [ ] A customer, sponsor, or credible funding path is identified.
- [ ] Rights, collection, and privacy requirements are documented.
- [ ] Contribution and compensation units are defined.
- [ ] Quality and review criteria are testable.
- [ ] MVP acceptance criteria are approved.
- [ ] Blocking conceptual data-model questions are resolved or explicitly deferred.

Do not start large-scale collection or implementation before critical pilot, rights, and workflow decisions are clear.

## 4. Phase 1 — ORQELYA Data MVP

**Objective:** demonstrate one complete data-production lifecycle.

Included capabilities:
- Identity, workspace memberships, contextual permissions.
- Campaigns initiated by ORQELYA or an authorized external sponsor, with a responsible workspace.
- Tasks, instructions, eligibility, budgets, rates, deadlines, acceptance rules.
- Contribution envelopes, items, file references, metadata, immutable revisions.
- Automated file, schema, metadata checks.
- Reviewer assignments, evidence, reasoned decisions, history.
- Provenance from every DatasetRecord to its exact source contribution, revision, and item.
- Data-subject separation and consent/legal-basis evidence where required.
- Rights and restrictions checked before inclusion and release.
- Payable ledger and batch tracking; initial execution may be manual.
- Dataset registry, multi-campaign composition, snapshots, manifests, release notes.
- Controlled private or licensed delivery; open publication only where rights permit.

### Acceptance gate
The MVP is ready for a pilot when:
1. a campaign can be configured and opened under explicit rules;
2. a contributor can submit a multi-item contribution and track its status;
3. automated checks preserve results for the exact revision;
4. an authorized reviewer can decide without approving their own contribution;
5. only accepted and eligible work creates a payable;
6. batches can be reconciled without duplicate settlement;
7. multiple campaigns can supply one dataset with record-level provenance;
8. a version freezes a reproducible record set;
9. release checks block records with insufficient rights;
10. a partner receives and can use the dataset under documented terms.

### Exclusions
No AI model registry, training, hosted inference, GPU orchestration, software package registry, Git hosting, architecture-review product, scientific peer-review product, public marketplace, or universal plug-in engine.

## 5. Phase 1.5 — Operational hardening and repeatability

Potential work:
- reusable campaign templates and operating playbooks;
- additional Data modalities only when operations are ready;
- reviewer calibration, sampling, double review, dispute handling;
- contributor support, fraud monitoring, anomaly investigation;
- cost, quality, productivity, and margin reporting;
- batch reconciliation and exception handling;
- correction, withdrawal, retention, and takedown workflows;
- documented customer onboarding and delivery procedures;
- backups, observability, security review, incident handling.

### Exit criteria
- More than one campaign has completed using the same process.
- Cost per accepted unit and review effort are measured.
- Provenance and rights completeness are measurable.
- Payment exceptions are handled safely.
- At least one customer or sponsor wants to renew or expand the engagement.
- The Lead Maintainer confirms readiness to explore a second vertical.

## 6. Phase 2 — Select and pilot one additional vertical

Do not develop all verticals in parallel. Select a single candidate based on:
- a named user problem and audience;
- a committed sponsor, customer, or community group;
- specialist reviewers or evaluation capability;
- a clear evidence and acceptance process;
- understood rights, licensing, and security constraints;
- a bounded pilot that does not divert effort from the Data product.

### Candidate A — ORQELYA AI
Model registry, artifact versions, model cards, reproducible benchmarks, evaluation evidence, and license/safety review.

### Candidate B — ORQELYA Software
Proposals for libraries, packages, and frameworks; integration with existing repositories; build, tests, dependencies, security, compatibility, licenses, human review, and releases.

### Candidate C — ORQELYA Architecture
Architecture proposals, diagrams, constraints, threat/cost/reliability review, and scenario-based validation.

### Candidate D — ORQELYA Research
Manuscript submission and revision, editorial screening, specialist peer review, methodology, citations, ethics, and correction history.

### Exit criteria
- The selected vertical completes a pilot with its own acceptance rules.
- Reusable capabilities from Data are identified from evidence, not assumptions.
- Domain-specific components remain isolated.
- The Lead Maintainer approves whether and how the vertical becomes a product capability.

## 7. Phase 3 — Additional specialist verticals

Add further resource families one at a time. For each: validate the user and problem, specify the resource lifecycle, define specialist validation and reviewer qualifications, define licensing/rights/safety/distribution, run a bounded pilot, reuse only proven capabilities, and measure adoption and cost.

## 8. Phase 4 — Ecosystem layer

Only after multiple verticals demonstrate real use, consider a cross-domain catalog, search, collections, public profiles, contribution history, APIs, partner integrations, organization-level resource management, marketplace and licensing workflows, advanced analytics, and interoperability with external repositories.

A marketplace is a later distribution and business layer, not a prerequisite for the first MVP.

## 9. Shared capabilities versus vertical-specific responsibilities

| Capability | Potentially shared | Remains specialized |
|---|---|---|
| Identity/access | User, membership, roles, permission checks | Domain-specific eligibility |
| Contribution history | Submission, revision, comments, audit | Item schema and resource-specific diff |
| Review orchestration | Assignment, reviewer, decision | Rubrics, expertise, quorum |
| Validation orchestration | Run, result, evidence, rule version | Data checks, model benchmarks, software tests, scholarly review |
| Versioning | Immutable version and release reference | Dataset manifest, model artifact, package or paper |
| Rights/access | Grant, restriction, access decision, audit | Data consent, software/model licenses, publication policy |
| Compensation | Optional capability | Data campaign rates; other domains may not be paid |

Do not force every vertical to implement campaigns, compensation, or identical release semantics.

## 10. Metrics

**Data MVP:** campaign launch time, contribution completion and acceptance, reviewer turnaround and agreement, rework rate, cost per accepted unit, payable-to-settlement time, failed-payment rate, provenance/rights completeness, dataset delivery acceptance, repeat-customer intent.

**Platform expansion:** validated vertical pilots, reuse without workarounds, time and cost to launch a second vertical, specialist review quality, release defects, active contributors/reviewers/consumers.

## 11. Governance and immediate actions

The Founder & Lead Maintainer approves strategic scope, release gates, and canonical roadmap changes. Contributors propose changes through issues and pull requests. A new vertical requires an explicit discovery decision and a separate pilot gate. A phase is not a delivery commitment until capacity, owner, funding, and exit criteria are accepted.

Immediate actions:
1. Confirm the Data-first cap and platform framing with the Lead Maintainer.
2. Agree on the first pilot problem and target consumer.
3. Resolve blocking Data-domain issues: work units, record-level provenance, data-subject separation, payment batches, and rights restrictions.
4. Finalize the conceptual Data model and MVP acceptance criteria.
5. Approve technical ADRs before scaffolding.
