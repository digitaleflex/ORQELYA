# Technical architecture

**Status:** proposal applied in [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), to be approved. The rationale for each choice is in the [technical decisions](DECISIONS_TECHNIQUES.md).

## Overview

A single application, a database and a folder for voices. It is split into modules, without microservices.

```mermaid
flowchart LR
  C[Contributor] & V[Reviewer] & R[Manager] -->|HTTPS| E[HTTPS relay<br/>EFLEX, then dedicated server]
  E --> A[ORQELYA application<br/>Node.js, TypeScript, Fastify]
  A -->|SQL| P[(PostgreSQL)]
  A -->|read, write, delete| F[(Private voices folder)]
  A -. encrypted copy .-> S[(External S3 storage)]
```

The dotted line is only used if voices are retained, which is not the case for the first test.

## The pieces

| Piece | Where | Role |
|---|---|---|
| Pages | `interface/` | HTML, CSS and JavaScript modules, with no dependency or build step |
| Journey rules | `interface/js/domaine.js` | Rules shared by the browser and the server |
| API and permissions | `serveur/src/api.ts` | Checks the session, the role and the business rule on every request |
| Accounts | `serveur/src/comptes.ts` | Better Auth, invitations, passwords |
| Emails | `serveur/src/courriel.ts` | Optional SMTP sending: verification, new password, invitations |
| Audit | `serveur/src/audit.ts` | Append-only trace of sensitive actions |
| Voices | `serveur/src/voix.ts`, `revue-courte.ts`, `copies.ts` | Files, deletion after review, backup copy |
| Sound checks | `serveur/src/controles.ts` | FFmpeg measurements in the background with pg-boss, versioned results |
| Database | `serveur/migrations/` | Tables, constraints and protected history |
| Deployment | `Dockerfile`, `eflex.json` | Single image, started by EFLEX or another server |

To install, update or work locally, follow `serveur/README.md`. To add a page, follow `interface/README.md`.

## The journey of a voice

```mermaid
sequenceDiagram
  actor C as Contributor
  participant A as Application
  participant D as Database and voices folder
  actor V as Reviewer
  C->>A: Gives consent
  A->>D: Keeps the exact text and the date
  C->>A: Sends the voice
  A->>A: Checks account, consent, sentence, format and size
  A->>D: Stores the file, its fingerprint and the price at that time
  V->>A: Listens then decides
  A->>D: Adds the decision to the history
  Note over A,D: Voice accepted: the amount becomes due
  Note over A,D: First test: the sound is deleted one hour after the decision
```

## Security rules to keep

- Permissions are checked on the server. Hiding a button protects nothing.
- A write goes through a transaction, and the database also carries the rules that protect money and evidence.
- A voice is read only through the application, never through a public address.
- The reviewer does not see the contributor's name.
- A file's format is recognized by its content, not by what the browser says.
- Secrets come from environment variables. They are neither in the repository nor in logs.
- A migration adds, it never deletes or renames: going back to the old code does not restore the old database.

A vulnerability is reported privately, according to [SECURITY.md](../../SECURITY.md).

## How the architecture grows

We add a tool when a real need appears.

| Signal | What we add | Issue |
|---|---|---|
| Sound checks or large exports slow the application down | FFmpeg and a job queue in PostgreSQL (pg-boss) | [#27](https://github.com/digitaleflex/ORQELYA/issues/27), [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |
| Real voices are retained | Persistent volume, encrypted S3 copy, restore test | [#30](https://github.com/digitaleflex/ORQELYA/issues/30) |
| The prototype is validated | Dedicated server, staging site, alerts | [#31](https://github.com/digitaleflex/ORQELYA/issues/31), [#32](https://github.com/digitaleflex/ORQELYA/issues/32) |
| Several clients in parallel | Separate workspaces, primary S3 storage, database on a separate server | [#33](https://github.com/digitaleflex/ORQELYA/issues/33) |
| The application slows down despite more memory and CPU | Several copies of the application | Not yet |

The [project structure](../PROJECT_STRUCTURE.md) plans modules (identity, campaigns, contributions, review, compensation, datasets, audit). Split `serveur/src/api.ts` along these boundaries as issues progress, when a module receives new code. Do not create empty folders.
