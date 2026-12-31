# Development guideline

**Updated:** 31 December 2026

This document states what we are building, in what order, and how to pick up an issue. It complements the [roadmap](../RESOURCE_EXPANSION_ROADMAP.md), which remains the reference for the long-term vision.

## The goal

Put a working prototype online, have collaborators try it, then improve the product based on their feedback. The final infrastructure comes after that validation.

The prototype covers a single journey: voice collection in Fon:

**campaign → consent → recording → review → amount due → export**

## What is decided and what is not

### Decided

Priorities given by Giovany on 31 December 2026, and business decisions already accepted in the repository.

- One journey to start with: voice, in Fon.
- First the mock-up of all pages and accounts, then a solid and secure engine.
- First deployment on EFLEX, at `orqelya.eflex.app`.
- No durable storage of voices for now.
- Migration to a server dedicated to ORQELYA after the prototype is validated.
- Business rules of issues #3 to #11, in the [domain specification](../02-domain/DOMAIN_SPECIFICATION.md).

### Applied in the prototype, but to be confirmed

These points are tracked in issue [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

| Assumption | Who must confirm |
|---|---|
| The sound is deleted one hour after the decision, or after 7 days without review | Giovany |
| An amount already accepted remains due after consent withdrawal | Giovany, then a legal expert |
| The mock-up style: voice waves, cobalt, mango, sun and hibiscus | Giovany |
| The [technical choices](../03-architecture/DECISIONS_TECHNIQUES.md) | The lead maintainer |
| The consent template offered to contributors | A legal expert |

### Out of scope for now

Real payments, artificial intelligence, marketplace, multiple interface languages, and the other resource families (models, software, research).

## The four milestones

We move to the next milestone when its condition is met, not on a date. Milestone 2 can progress during milestone 1 trials, but a problem blocking a tester comes first.

| Milestone | Expected outcome | Condition to move on |
|---|---|---|
| **1. Prototype online** | Collaborators try the journey on their phone and give feedback | The journey is validated by testers |
| **2. Solid and secure engine** | The engine follows the core business rules, and accounts are protected | The milestone's P0 issues are closed |
| **3. Dedicated server** | ORQELYA runs on its own server, with voices stored and restorable | A full restore has succeeded |
| **4. Full Data MVP** | Separate spaces, appeals, payment batches, datasets and deliverable versions | The [MVP criteria](../02-domain/DOMAIN_SPECIFICATION.md#10-mvp-acceptance-criteria) are met |

### Before recording real voices

The prototype is for trials with fictitious data or informed testers. Real collection requires these issues to be closed: [#18](https://github.com/digitaleflex/ORQELYA/issues/18) (rules and legal expert), [#23](https://github.com/digitaleflex/ORQELYA/issues/23) (data subject and consent), [#24](https://github.com/digitaleflex/ORQELYA/issues/24) (traces), [#26](https://github.com/digitaleflex/ORQELYA/issues/26) (security) and [#30](https://github.com/digitaleflex/ORQELYA/issues/30) (retention and backup). The sentences to read must also be reviewed by a speaker.

## Issues, in order

The up-to-date status is in the [GitHub milestones](https://github.com/digitaleflex/ORQELYA/milestones). P0 is essential for the milestone, P1 is important, P2 can wait.

### Milestone 1. Prototype online and first feedback

| Issue | Priority | Topic | Depends on |
|---|---|---|---|
| [#15](https://github.com/digitaleflex/ORQELYA/issues/15) | P0 | Put the prototype online on EFLEX | PR #14 |
| [#16](https://github.com/digitaleflex/ORQELYA/issues/16) | P0 | Try the journey on real phones and fix issues | #15 |
| [#17](https://github.com/digitaleflex/ORQELYA/issues/17) | P1 | Let testers send feedback from the application | - |
| [#18](https://github.com/digitaleflex/ORQELYA/issues/18) | P0 | Confirm the rules left as assumptions in the prototype | - |

### Milestone 2. Solid and secure engine

| Issue | Priority | Topic | Depends on |
|---|---|---|---|
| [#19](https://github.com/digitaleflex/ORQELYA/issues/19) | P0 | Add revisions and change requests | PR #14 |
| [#20](https://github.com/digitaleflex/ORQELYA/issues/20) | P0 | Open, pause and complete a campaign | - |
| [#21](https://github.com/digitaleflex/ORQELYA/issues/21) | P0 | Version a campaign's sentences, price and consent | #20 |
| [#22](https://github.com/digitaleflex/ORQELYA/issues/22) | P0 | Assign reviewers and exclude the campaign manager | #19 |
| [#23](https://github.com/digitaleflex/ORQELYA/issues/23) | P0 | Separate the data subject from the contributor account | #19 #18 |
| [#24](https://github.com/digitaleflex/ORQELYA/issues/24) | P0 | Keep a trace of sensitive actions | - |
| [#25](https://github.com/digitaleflex/ORQELYA/issues/25) | P0 | Verify the email address and allow password recovery | - |
| [#26](https://github.com/digitaleflex/ORQELYA/issues/26) | P0 | Set usage limits and review security before public opening | - |
| [#27](https://github.com/digitaleflex/ORQELYA/issues/27) | P1 | Check sound on the server | #19 |
| [#28](https://github.com/digitaleflex/ORQELYA/issues/28) | P2 | Serve the Onest font from the application | PR #14 |
| [#29](https://github.com/digitaleflex/ORQELYA/issues/29) | P1 | Bring the English `main` branch up to parity with `master` | - |

### Milestone 3. Dedicated server

| Issue | Priority | Topic | Depends on |
|---|---|---|---|
| [#30](https://github.com/digitaleflex/ORQELYA/issues/30) | P0 | Store voices and prove we can restore them | #18 #23 |
| [#31](https://github.com/digitaleflex/ORQELYA/issues/31) | P0 | Move to a server dedicated to ORQELYA | #30 |
| [#32](https://github.com/digitaleflex/ORQELYA/issues/32) | P1 | Be notified of an outage and monitor service status | #31 |

### Milestone 4. Full Data MVP

| Issue | Priority | Topic | Depends on |
|---|---|---|---|
| [#33](https://github.com/digitaleflex/ORQELYA/issues/33) | P1 | Separate workspaces, managers and sponsors | #22 |
| [#34](https://github.com/digitaleflex/ORQELYA/issues/34) | P1 | Add double review and appeals | #22 #21 |
| [#35](https://github.com/digitaleflex/ORQELYA/issues/35) | P1 | Group amounts due into batches and record settlements | #19 #21 #24 |
| [#36](https://github.com/digitaleflex/ORQELYA/issues/36) | P1 | Create a dataset with each record's origin | #19 #23 #30 |
| [#37](https://github.com/digitaleflex/ORQELYA/issues/37) | P1 | Check usage rights before any export | #36 #23 |
| [#38](https://github.com/digitaleflex/ORQELYA/issues/38) | P1 | Freeze versions and deliver them | #36 #37 |

## Picking up an issue

1. Pick the first free issue of the current milestone whose dependencies are closed. Assign it to yourself.
2. Read the specification section it cites, then the [engine page](../03-architecture/MOTEUR.md).
3. Create a branch from `master`, for this single issue.
4. Write the test for the rule before or alongside the code. Check permissions on the server, never only on screen.
5. Open a pull request with `Closes #number`.

**An issue is done when:**

- every acceptance criterion is met;
- tests pass on GitHub;
- the documentation it touches is up to date;
- a person has reviewed the code, even if it was written with AI;
- no personal data, no secret and no real recording is in the repository.

A substantive question is raised in the issue before coding. The answer is then added here or in the specification.
