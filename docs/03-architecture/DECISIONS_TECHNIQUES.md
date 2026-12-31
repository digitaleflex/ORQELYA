# Technical decisions

The [project structure](../PROJECT_STRUCTURE.md#10-architecture-decisions-before-scaffolding) asks for eight decisions before building. Here they are, with their status.

**Common status:** *proposed*, unless stated otherwise. These choices are already applied in [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), so that the prototype can be tried. They become official after approval by the lead maintainer, requested in [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

To change a decision, do not rewrite the old one: mark it *superseded* and add the new one after it.

## 1. Language, framework and interface

- **Context:** a useful prototype quickly, hostable anywhere and easy to evolve.
- **Decision:** Node.js 26 and TypeScript, with Fastify 5. Interface in HTML, CSS and JavaScript, with no framework or build step.
- **Rejected:** Next.js, because it would force rewriting an interface that works, with no gain today; NestJS, heavier than necessary; microservices.
- **Consequences:** journey rules are written once for both the browser and the server. If screens become too numerous, React with Vite remains possible without touching the server.

## 2. Database

- **Context:** amounts due, consents and decisions that must remain exact.
- **Decision:** PostgreSQL, with plain SQL and numbered migrations. No ORM.
- **Rejected:** self-hosted Supabase, which adds about ten services to maintain; an ORM, as long as queries remain few.
- **Consequences:** important constraints are in the database. Migrations only add.

## 3. Accounts and permissions

- **Decision:** Better Auth inside the application, with an email address, a password and a session per cookie. The role is stored per workspace. Free registration only creates a contributor account; other roles come in through invitation.
- **Consequences:** accounts remain in our database. Sending emails goes through SMTP, configured by `SMTP_URL` and `SMTP_EXPEDITEUR` ([#25](https://github.com/digitaleflex/ORQELYA/issues/25)); without these variables, the application keeps its manual operation, and the email service remains to be chosen and set up by the team. The detailed roles of the specification will come with [#22](https://github.com/digitaleflex/ORQELYA/issues/22) and [#33](https://github.com/digitaleflex/ORQELYA/issues/33).

## 4. Voice storage

- **Decision:** files in a private folder, outside the database, behind a small interface (write, read, delete, check presence). S3-compatible storage can replace it.
- **Rejected:** sound in the database; MinIO, archived in April 2026.
- **Consequences:** changing storage does not affect the rest. For the first test, nothing is retained.

## 5. Background tasks and sound processing

- **Decision:** a timer inside the application to delete and copy voices. FFmpeg and pg-boss (which uses PostgreSQL) measure sound in the background since [#27](https://github.com/digitaleflex/ORQELYA/issues/27).
- **Rejected:** Redis and a separate queue, as long as PostgreSQL suffices.
- **Consequences:** duration and volume measured by the browser remain indicative; those from the server are kept with the version of the checks. The Docker image installs FFmpeg and remains usable with 1 GB of memory.

## 6. Payments

- **Decision:** the application calculates amounts due, without paying anything. Settlements will first be recorded by hand ([#35](https://github.com/digitaleflex/ORQELYA/issues/35)). Mobile Money will come later, in a separate decision.
- **Consequences:** no banking data is collected today.

## 7. Hosting, secrets and backups

- **Status:** hosting on EFLEX then on a dedicated server is **decided** by Giovany. The rest is proposed.
- **Decision:** a single Docker image. EFLEX for the prototype, a dedicated server after its validation. Tests pass on GitHub before merge, and merge triggers the update.
- **Consequences:** the application does not depend on EFLEX. EFLEX does not back up voice files, and reverting to a version does not restore the database. Nothing has been tried on EFLEX yet ([#15](https://github.com/digitaleflex/ORQELYA/issues/15)).

## 8. Privacy and retention

- **Context:** a voice is personal data, even without a name.
- **Decision:** consent is mandatory before any sending, and its exact text is kept. The export does not contain the name. A withdrawal deletes the voices and their copies.
- **To be confirmed:** retention duration and the amount due after withdrawal ([#18](https://github.com/digitaleflex/ORQELYA/issues/18)).
- **Consequences:** a legal expert must review the consent and the applicable framework before any real collection.
