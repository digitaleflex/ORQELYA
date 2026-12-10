# ORQELYA — Strategic and Platform Vision

**Tagline:** Turning Contributions Into Intelligence.  
**Status:** Strategic proposal — pre-MVP  
**First product cap:** ORQELYA Data  
**Governance:** The Founder & Lead Maintainer approves the canonical product scope.

## 1. Executive summary

ORQELYA is a collaborative platform for proposing, improving, reviewing, versioning, and distributing trusted digital and scientific resources.

Its central mechanism is inspired by pull requests: a person or organization proposes a resource or a change; the proposal is versioned, checked, reviewed by qualified people, accepted or rejected, and preserved in an auditable history.

The long-term platform may support datasets, pretrained AI models and adaptations, software libraries and frameworks, technical architectures, and scientific publications. These families share collaboration principles, but require different validation evidence, reviewer expertise, rights checks, and release policies.

**The first product cap is ORQELYA Data.** The MVP must prove the complete data-production and dataset-governance lifecycle. The broader platform vision guides boundaries and extensibility; it does not expand the first MVP to every resource family.

## 2. Opportunity

Trusted digital and scientific resources require coordinated production, review, versioning, governance, and distribution. These activities are often split across disconnected tools and manual processes.

The initial opportunity is to organize reliable data production for African languages, local contexts, and underrepresented environments, starting in Benin and serving research teams, universities, companies, AI startups, and public-interest organizations.

Other resource families may be supported later, but only after a concrete user need and a specialist validation process are identified.

## 3. Strategic positioning

**ORQELYA is a contribution-to-resource platform built around a trusted review and release lifecycle.**

Potentially shared collaboration capabilities:
1. Identity, organizations, workspaces, roles, and permissions.
2. Contributions, proposed changes, and immutable revisions.
3. Review assignments, comments, decisions, and appeals.
4. Validation runs, evidence, and versioned rules.
5. Versioning, release history, and audit.
6. Rights, access grants, and controlled distribution.

Shared capabilities do not imply one universal acceptance rubric. Each resource family retains its own domain model, evidence, and specialized validation.

## 4. Resource families and product sequence

| Resource family | Specialized validation | Product status |
|---|---|---|
| Datasets and data collections | Provenance, schema, quality, consent/legal basis, usage rights | **First MVP: ORQELYA Data** |
| Pretrained AI models and adaptations | Model metadata, reproducible benchmarks, safety and license checks | Later extension |
| Libraries, packages, and frameworks | Build, tests, dependencies, security, compatibility, licenses | Later extension |
| Technical architectures | Design review, threat analysis, cost, reliability, scenario evidence | Later extension |
| Scientific publications | Editorial checks, methodology, citations, peer review, ethics | Later extension |

The other verticals are not MVP delivery commitments. Each requires separate discovery, specialist reviewers, and explicit approval.

## 5. Business model

Prioritize:
- **Managed Data Operations:** campaign design, collection, annotation, review, quality assurance, and delivery.
- **Commissioned production:** grants, institutional partnerships, and funded data initiatives.
- **Dataset licensing:** only where the applicable rights permit the proposed license.
- **Later platform services:** APIs, managed pipelines, resource catalogs, and specialist validation after demand is demonstrated.

Do not build a public marketplace or collect large datasets speculatively before identifying a credible customer, sponsor, or funding source.

## 6. Rights and compensation principles

### Contributor compensation
Terms must be disclosed before work begins: paid unit, rate, acceptance criteria, review timeline, correction rules, and dispute process. An amount due is distinct from a payment actually executed.

### Dataset rights
ORQELYA holds only rights that are legally transferable or granted by contract or license. Hosting data does not itself create ownership. Personal-data rights, data-subject rights, third-party intellectual property, and source restrictions remain applicable.

### Sponsor rights
A sponsor receives only the usage rights explicitly granted in the applicable agreements. Funding a campaign does not automatically transfer ownership of the data.

### Distribution
The target model is mixed: private, licensed, and open datasets. Each version must have an explicit classification and pass rights and privacy checks before release.

## 7. Operating model by resource family

For ORQELYA Data, a campaign is the operational and commercial unit. It defines purpose, data specification, tasks, volume, source, budget, compensation terms, quality rubric, review process, rights chain, retention, and delivery conditions.

Future resource families may use other operating units: a model adaptation and benchmark suite, a software repository change and release, or a manuscript revision and peer-review process. The Data campaign model must not be imposed on every resource.

## 8. First product scope: ORQELYA Data

The first milestone must support this lifecycle:

**Campaign → Task → Contribution and items → Automated checks → Human review → Decision → Payable when applicable → Dataset record → Dataset version → Controlled release.**

The MVP includes workspaces and permissions, Data campaigns, contribution revisions, automated and human review, record-level provenance and rights, payables and payment batches, multi-campaign dataset composition, immutable versions, and controlled exports.

It excludes AI model registries, hosted training, GPU infrastructure, software package registries, Git hosting, architecture review, scientific peer review, a public marketplace, and a universal plugin engine.

## 9. Pilot hypothesis

A multilingual audio dataset with governed collection and transcription is a candidate because it tests collection, transcription, quality review, provenance, rights, compensation, versioning, and delivery.

This is not a confirmed launch commitment. The exact dataset, languages, buyer or funder, recruitment, legal basis, collection protocol, quality rubric, target volume, and economics must be validated before development or large-scale collection.

Sensitive data must not be used as an early shortcut; it requires additional legal, ethical, privacy, and security safeguards.

## 10. Strategic risks

- No validated buyer, sponsor, or pilot partner.
- Data rights or legal basis cannot be documented.
- Contributor fraud, low quality, or reviewer collusion.
- Compensation and review costs exceed campaign economics.
- Sensitive data is collected or disclosed improperly.
- One validation process is imposed on different resource families.
- Expanding into models, software, architecture, and research simultaneously delays the first product.
- Premature abstractions increase complexity before a second domain is validated.

The response is a funded and bounded pilot, explicit rights gates, published task rules, independent review, payment reconciliation, and one vertical at a time.

## 11. Success measures

### Data-first cap
- A real pilot delivered to an identified customer, sponsor, or partner.
- Complete contribution-to-dataset lifecycle demonstrated.
- Provenance and rights completeness for released records.
- Acceptance rate, review turnaround, disagreement, and rework measured.
- Cost per accepted unit and campaign economics understood.
- Payables reconciled without duplicate settlement.
- Dataset usability and renewal intent confirmed by the partner.

### Readiness for expansion
- Data workflow is repeatable across multiple campaigns.
- Shared collaboration needs are observed in real workflows.
- A second resource family has a named user, sponsor, and bounded use case.
- Specialist validation and rights requirements are understood.
- A dedicated discovery and pilot phase is approved by the Lead Maintainer.

## 12. Governance and decision authority

The repository identifies:
- **Fructueux (@FructueuxJefferson): Founder & Lead Maintainer.**
- **Eurin HASH (@digitaleflex): Collaborator & Technical Contributor.**

The Lead Maintainer approves the canonical product baseline, strategic scope, and merges. Collaborators may analyze, propose changes, and contribute through issues and pull requests. A branch or PR proposal does not become canonical until accepted through repository governance.

## 13. Strategic sequence

1. Confirm the platform framing and Data-first cap through project governance.
2. Validate a bounded Data pilot, its buyer/funder, rights, quality, and economics.
3. Stabilize the Data domain model and build the operational MVP.
4. Deliver, measure, and improve the first pilot.
5. Prove repeatability across additional Data campaigns and modalities.
6. Select the next resource family based on evidence; do not launch all extensions together.
7. Add other specialist domains with their own validation and release policies.
8. Build a broader catalog, APIs, and marketplace capabilities only when usage and demand justify them.

## 14. Strategic rule

**Start with data. Prove the trusted contribution-to-resource lifecycle. Expand only when a real second use case shows which capabilities should be shared and which must remain specialized.**
