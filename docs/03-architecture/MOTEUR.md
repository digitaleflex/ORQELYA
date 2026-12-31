# The engine: current rules and gap with the specification

The engine is the set of rules that move a voice forward, from campaign to export. This page describes the one in [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), then what separates it from the [domain specification](../02-domain/DOMAIN_SPECIFICATION.md). The specification remains the reference: in case of disagreement, the code must change.

## Code words and specification words

| In the code | In the specification |
|---|---|
| Workspace, member, membership | `Workspace`, `User`, `Membership` |
| Campaign, task (one sentence to read) | `Campaign`, `CampaignTask` |
| Contribution (submission envelope) | `Contribution` |
| Item (work unit) | `ContributionItem` |
| Revision (file, fingerprint and decision) | `ContributionRevision` |
| Consent | `ConsentRecord` |
| Decision | `ReviewDecision` |
| Recorded amount due (`sommes_dues`), batch, attempt, reconciliation, settlement, reversal | `Payable`, `PaymentBatch`, `PaymentAttempt`, `PaymentReconciliation`, `Settlement`, `PaymentReversal` |

## The state of an item and its revisions

```mermaid
stateDiagram-v2
  [*] --> envoyé: voice received
  envoyé --> accepté: decision
  envoyé --> à_corriger: decision with reason
  envoyé --> rejeté: decision with reason, or deadline passed
  accepté --> envoyé: decision cancelled
  à_corriger --> envoyé: decision cancelled or new revision
  rejeté --> envoyé: decision cancelled or new revision
  accepté --> [*]
  rejeté --> [*]
```

- A decision can be cancelled as long as the sound of the current revision still exists.
- After a rejection or a change request, the sentence is offered again. The new take is a **new revision of the same item**; the old revision, its file and its decision remain in the history.
- The state of a contribution (`acceptee`, `rejetee`, `a_corriger`, `en_verification`, `partiellement_acceptee`, `vide`) is computed from its items; the contribution carries no decision of its own.
- Consent withdrawal is a separate marker: it deletes the sounds of all revisions and removes the item from exports, whatever its state.

## Rules already applied

| Rule | Where it is guaranteed |
|---|---|
| No sending without active consent for this campaign | API, with a lock during sending and correction |
| A consent is valid for one version of the rules; changing its text asks for consent again | Database constraint and API |
| One active item per person and per sentence | Database constraint |
| The price is frozen at sending | Column of the item and its contribution |
| Each decision points to the exact revision examined | Database column |
| An item can have only one accepted revision | Unique index in the database |
| An accepted item creates at most one amount due, even after several revisions | Unique index and deduplicated calculation per item |
| No one judges their own voice | API |
| Each assignment targets a precise revision, with a state and an append-only history | Database and API |
| A reviewer only sees, listens to and decides on revisions assigned to them | API |
| The active manager of a campaign cannot decide in it or be assigned to it | API |
| A reasoned recusal frees the voice for another reviewer and remains in the history | Database and API |
| Two reviewers do not decide at the same time | Lock in the database |
| A rejection and a change request have a reason | Journey rules |
| A campaign follows `draft → configured → open → paused → completed`, plus `cancelled` and `archived` | Journey rules, API and database |
| No consent, sending or correction while the campaign is not open | Journey rules and API |
| Pausing or completing blocks new voices and corrections, not review or export | API and journey rules |
| A campaign can be modified only before it opens; afterwards, a new version with a future effective date, approved by another manager | API and journey rules |
| A version that has been used cannot be modified or deleted, even in SQL; a past effective date is refused | Database trigger |
| Each contribution, item, revision and consent keeps the version of the rules of its sending | Database columns, carried over in the migration |
| The export states the version of the rules of each record | Journey rules |
| Changing the price does not change any amount already due | Price frozen on the item and version per sending |
| A campaign's state history cannot be modified | Database trigger |
| Decision history cannot be modified | Database trigger |
| Every sensitive action leaves an append-only trace: actor, action, resource, date, result | Database and API |
| The trace is written in the same transaction as the action | API |
| No password, invitation code or voice content is written in the trace | API and test |
| An export is reported to the server, which keeps a trace of it | API and interface |
| Changing a member's role is reserved to the manager and traced; a reviewer with pending voices does not change role | API |
| The action history is sent only to the manager | API and interface |
| An amount is counted only once | Calculation from accepted items |
| The export excludes rejected or withdrawn voices, and names | Journey rules |
| A repeated sending or correction after a disconnection does not create a duplicate | Identifier chosen by the browser |
| A migration keeps existing voices, decisions and withdrawals | Migration test on an already populated database |
| Duration, silence, volume and clipping of a voice are measured on the server with FFmpeg, in the background with pg-boss | PostgreSQL queue and worker `src/controles.ts` |
| Each check result keeps the version of the checks used | Column and table `versions_controles_audio` |
| Re-running checks adds a result without erasing the old one | Append-only `controles_audio` table |
| Check alerts are shown to the reviewer | API and listening station |
| An unreadable file is refused with an understandable reason | Engine decision, without author |
| A check never makes the decision to accept or reject a readable voice | Worker and tests |
| A check job interrupted by a restart is resumed | Durable pg-boss queue and resume on startup |
| An accepted item creates a single amount due, with the exact version of the pay scale | `sommes_dues` column and partial unique index; API and migration |
| A batch groups amounts due of a single channel and a single currency | API and database trigger |
| An amount due is in only one active batch at a time, without splitting | Partial unique index and transaction lock |
| An amount due is never settled twice, even by two simultaneous requests | Unique constraints and transaction locks |
| A payment with an unknown outcome blocks any new attempt, settlement, closure and cancellation until reconciliation | API and attempt history |
| A failed attempt, a reconciliation, a settlement and a reversal are append-only; a reversal adds an entry | Database triggers and API |
| Batches, attempts, reconciliations, settlements and reversals are traced in the audit, without copied evidence | API and `audit` table |
| The case of 100 payments, 95 succeeded and 5 failed is tested; the 5 failed amounts can go out in a new batch | Server test |
| The number of reviewers (1 or 2) and the appeal deadline are carried by the version of the campaign's rules | `campagne_versions` columns, API and interface |
| In double review, the first opinion does not decide and remains invisible to the second before they decide; a disagreement requires an independent third opinion | API, assignment statuses and server test |
| An appeal is reasoned, limited to one per decision, within the deadline (14 days, 30 at most; discovery capped at 60 days) | Database and API, deadline calculated in `domaine.js`, server test |
| An appeal is examined by a reviewer who did not make the initial decision; the initial decision remains visible and marked superseded where applicable | Database constraints, API and server test |
| An admissible appeal suspends the export and the amount due; the appeal decision updates the amount due and its history without erasing anything | Append-only `sommes_dues_etats` table, API and server test |
| Each role sends feedback in less than a minute from the Account page or the end of the studio | API, interface and test |
| Feedback keeps the text, the page, the role and the browser, with no automatic capture or voice | Database, API and test |
| Only the workspace manager reads feedback, from newest to oldest, and marks it as handled | API and interface |
| The person sees which information is sent with their text | Interface and journey rules |
| Feedback cannot be modified or deleted; only the "handled" state is added once | Database trigger |

The screen also blocks the decision until listening ends. This is an aid to the reviewer, not a server guarantee.

## What is missing

| Topic | Today | Expected | Issue |
|---|---|---|---|
| Data subject | Always the contributor | Separate person, legal basis and consent (#5) | [#23](https://github.com/digitaleflex/ORQELYA/issues/23) |
| Roles | One workspace, three roles | Multiple workspaces, managers and sponsors (#8) | [#33](https://github.com/digitaleflex/ORQELYA/issues/33) |
| Payment | Batches, attempts, reconciliations and settlements recorded by hand (#6, #35) | Real sending via Mobile Money or bank (out of scope for #35) | future decision |
| Dataset | Export of a campaign | Dataset, origin, rights and frozen versions (#4, #7, #11) | [#36](https://github.com/digitaleflex/ORQELYA/issues/36), [#37](https://github.com/digitaleflex/ORQELYA/issues/37), [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |

The first test mode also deletes the accepted sound. A complete dataset therefore first requires retaining voices ([#30](https://github.com/digitaleflex/ORQELYA/issues/30)).

## Changing a rule

1. Check the rule in the specification. If it is not there, raise the question in the issue.
2. Put it in `domaine.js` if the screen also needs it, and always check it on the server.
3. If it protects money or evidence, add a constraint in the database.
4. Test the allowed case and the refused case, for each role.
5. Update this page in the same pull request.
