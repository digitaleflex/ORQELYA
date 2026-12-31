# Security review — OWASP ASVS level 1

**Issue:** [#26](https://github.com/digitaleflex/ORQELYA/issues/26)
**Technical review date:** 31 December 2026
**Scope:** Fastify server (`serveur/src/`), static interface (`interface/js/`), PostgreSQL schema and migrations, configuration and CI chain (`.github/`).
**Reference:** OWASP ASVS 4.0.3, level 1, with the chapters applicable to a web application and its API.
**Out of scope:** paid penetration test, audit of EFLEX hosting, legal review of consents and retention (#18, #23).

> **Reporting a vulnerability:** never open a public issue, discussion or pull request for a flaw. Follow [`SECURITY.md`](../../SECURITY.md) (private GitHub report, or maintainer contact without exploitation details). This review deliberately includes no exploitable detail.

## 1. Method and overall result

The review combined:

- reading the routes and their access checks (`serveur/src/api.ts`), accounts and sessions (`serveur/src/comptes.ts`), configuration (`serveur/src/config.ts`) and storage (`serveur/src/voix.ts`, `copies.ts`, `revue-courte.ts`);
- reading the data model and triggers (`serveur/migrations/`);
- API tests (`serveur/tests/api.test.ts`), including a denial matrix by role and by address added in this branch;
- `npm audit` on locked dependencies (`serveur/package-lock.json`): no known vulnerability reported on 31 December 2026;
- checking HTTP headers, session cookies and origin checks;
- the Dependabot and CodeQL configuration added in `.github/`.

**Result:** no critical or high vulnerability was identified in the technical scope during this internal review. Level 1 gaps mainly concern features planned in other issues (#24 audit log, #25 address verification and forgot password, #30 retention and restore) and the human validation still to be done (§5). Limitations and residual risks are listed in §4.

## 2. Controls verified

### V2 — Authentication

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Minimum password length | Compliant | 12 characters minimum on the server (`MOT_DE_PASSE_MIN`) and in the interface; 128 maximum, spaces accepted, no truncation. |
| Password storage | Compliant | Hashing provided by Better Auth (internal database adapter); no plaintext password in the database or logs. |
| Attempt throttling | Compliant | 10 sign-in attempts per IP address and 100 in total per 5-minute window (`serveur/src/limites.ts`), `429` response with `Retry-After`. |
| Password change | Compliant | Requires the current password, revokes other sessions, closes the member's sessions when the manager resets their password or deactivates them. |
| Email address verification and recovery | **Known gap** | Not implemented; tracked by #25. The manager can give a temporary password. |
| Multi-factor authentication | Not applicable at level 1 | — |

### V3 — Session management

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Session cookie | Compliant | `HttpOnly`, `Secure`, `SameSite=Lax` (verified by test), name managed by Better Auth. |
| Expiration | Compliant | 30 days, refreshed at most once every 24 hours; `getSession` without refresh for API checks. |
| Sign-out | Compliant | `DELETE /api/session` closes the session on the server and clears the cookie. |
| Deactivated account | Compliant | Every request refuses a deactivated member (`trouverMembre`), sessions are deleted on deactivation and signing in to a deactivated account is refused without keeping a useful session. |
| Session fixation | Compliant | The session is recreated by Better Auth on sign-in; changing the password revokes other sessions. |
| CSRF protection | Compliant | Any method other than `GET`/`HEAD` requires `Origin` equal to `URL_PUBLIQUE`; `SameSite=Lax` as complementary defence. |

### V4 — Access control

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Server-side authorization | Compliant | Each route checks the session, the role and, where applicable, membership of the workspace, ownership of the voice or active assignment. Rules never rely on the interface. |
| Least privilege by role | Compliant | Manager: campaigns, team, assignments, export; reviewer: listening and decision only on assigned and non-recused revisions, never the campaign manager nor their own voice; contributor: consent, sending and correction of their own voices only. |
| Workspace isolation | Compliant for the current single workspace | All requests carry `espace_id`; multi-workspace isolation will come with #33. |
| Direct object control | Compliant | UUID identifiers validated by schema; resources of another role or another workspace answer `404` or `403` as appropriate, without data leakage. |
| Denial matrix by address | Compliant | Test `chaque adresse de l'API refuse les rôles non autorisés et les visiteurs sans session` covers all protected routes: `401` without session, `403` for each unauthorized role, `404` for out-of-scope resources. |

### V5 — Validation, sanitization and encoding

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Input validation | Compliant | Fastify schemas `additionalProperties: false`, maximum sizes, UUIDs, enumerations; parameterized SQL queries; no user data concatenated into SQL. |
| Body sizes | Compliant | JSON limited to 300 kB; audio to 2 MB; audio type recognized by its header bytes, not by the declared type. |
| XSS and injection | Compliant | Interface built with `textContent`/`createElement` (`h`), no `innerHTML`; strict CSP `default-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`; CSV neutralizes formulas. |
| Path traversal | Compliant | Generated audio file names (UUID) checked by regular expression before any read or write. |

### V7 — Logging and error handling

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Generic error messages | Compliant | `500` errors return a generic message, details stay in logs; no stack trace exposed. |
| Log protection | Compliant | Cookies and `Authorization` header masked (`redact`); no request body logging. |
| Sensitive action audit log | **Known gap** | Decisions, versions and assignments are kept in the database with author and date, but there is no centralized audit log or alerting yet; tracked by #24. |

### V8, V9, V10, V11, V12, V13 — Data protection and business logic

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Financial data integrity | Compliant | Database constraints and triggers: append-only decisions and histories, immutable used versions, a single active consent, a single accepted record per item. |
| Idempotent operations | Compliant | Resending the same item or revision: no duplicate; consent and assignments protected by constraints and locks. |
| Uploaded files | Compliant within scope | Size, audio format, SHA-256 fingerprint, storage outside web root, random names, `0600` permissions; server-side sound check planned by #27. |
| Communication | Compliant on the application side | Application behind an HTTPS relay; HSTS header added to responses when `URL_PUBLIQUE` is HTTPS; `Secure` cookies. |
| Secrets | Compliant | No secret in the repository; `SECRET_SESSION` of at least 32 characters and `CODE_INSTALLATION` checked at startup; S3 copy encrypted with AES-256-GCM. |
| Personal data protection | Partial, outside technical scope | Name minimization in exports, effective deletion of voices and copies; retention duration and legal basis to be validated (#18, #23, #30). |

### V14 — Configuration

| ASVS level 1 item | Status | Evidence or remark |
| --- | --- | --- |
| Security headers | Compliant | `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-store` by default and HSTS over HTTPS. |
| Exposed files | Compliant | Only `index.html`, `style.css` and `js/*.js` are served; the rest answers `404` (dedicated test). |
| Dependencies | Compliant with continuous monitoring | Exact versions in `package.json` and `package-lock.json`, `npm ci --ignore-scripts` install, `npm audit` with no known vulnerability as of 31 December 2026; Dependabot and CodeQL enabled in `.github/`. |
| Development mode | Compliant | No source map or exposed debugging; logs disabled in tests, enabled in production with masking. |
| Proxy headers | To verify at deployment | `RELAIS` must match the number of HTTPS relays in front of the application so that the throttling IP address is correct. Dependabot and CodeQL hooks to be verified as enabled in GitHub settings after merge. |

## 3. Usage limits and disk space added

- `serveur/src/limites.ts` defines 12 action types (`inscription`, `session`, `invitation`, `compte`, `equipe`, `campagne`, `affectation`, `accord`, `envoi`, `decision`, `lecture`, `audio`). Each action has a limit per account (or per IP address for public actions) and a global limit, with a 5-minute window (10 minutes for registration). The detailed table is in [`serveur/README.md`](https://github.com/digitaleflex/ORQELYA/blob/master/serveur/README.md#limites-dusage), on `master`.
- A reached limit returns `429`, an action-specific message and `Retry-After`. For sending a voice, the message states that the recording stays on the phone; the interface already keeps the take on error and allows retrying without losing it.
- Counters are in memory, therefore per instance and reset on restart: sufficient for the current single server, to be replaced by shared storage if several instances are added.
- `serveur/src/voix.ts` exposes the free space of the voices volume (`statfs`). Before any write of a new sending or a correction, the API compares this space to `ESPACE_DISQUE_MIN_MO` (200 MB by default). Below the threshold, it answers `507` without writing anything, with a message inviting the user to keep the take on the phone and to notify the manager. Review, export and decisions remain available.
- The `@fastify/rate-limit` dependency was removed: throttling is done by the internal module, with no additional third-party dependency.

## 4. Residual risks and points to follow

1. **Review by a named person not done**: see §5. This is the only acceptance criterion of #26 that cannot be automated.
2. **Address verification and password recovery** missing (#25); a manager can give a temporary password.
3. **Dedicated audit log** missing (#24); business traces are in the database but are neither centralized nor alerted.
4. **Retention and restore** of voices to validate (#30) and legal framework of the consent to be reviewed (#18, #23).
5. **In-memory limits**: no shared ceiling between several instances; a restart resets counters to zero.
6. **`SameSite=Lax`** kept to avoid breaking navigation; CSRF protection relies first on the strict `Origin` check, tested.
7. **No external penetration test**: out of scope for the issue and not performed.
8. **GitHub configuration**: Dependabot and CodeQL are declared in `.github/`; their actual execution and the activation of private vulnerability reporting are verified in the repository settings after merge.

## 5. What remains to be done by a named person

The criterion "The review is done by a person named in the issue" of #26 **is not met** by this technical review. A person named in the issue must:

- [ ] review this document and the diff of branch `issue/26-security` (limits, disk threshold, headers, account hardening, denial tests);
- [ ] verify GitHub settings: Dependabot, CodeQL and private vulnerability reporting;
- [ ] confirm that known gaps (#24, #25, #30) are accepted as debts before public opening, or open a private alert according to `SECURITY.md` if they find a flaw;
- [ ] record their name and review date in issue #26. Without this name, the issue cannot be considered done, even if tests and automated analysis pass.

Any flaw discovered during this human review must be reported privately according to [`SECURITY.md`](../../SECURITY.md), never in the issue.
