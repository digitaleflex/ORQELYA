# Contributing to ORQELYA

Thank you for considering a contribution. ORQELYA welcomes constructive contributions that improve the project while respecting its users, contributors, and data subjects.

## Before you start

1. Read the [README](README.md), [Code of Conduct](CODE_OF_CONDUCT.md), and [Licensing Policy](LICENSING.md).
2. Search existing issues and pull requests to avoid duplicate work.
3. For significant changes, open an issue or discussion first and wait for maintainer feedback.
4. Do not publish personal data, confidential information, credentials, private datasets, or material you do not have permission to share.

## Ways to contribute

- Report reproducible bugs.
- Propose product or documentation improvements.
- Improve architecture, tests, accessibility, and developer experience.
- Submit code, examples, translations, or technical research.
- Review open issues and pull requests.

## Which branch to start from

- **Code and features: start from `master`.** `master` is the only branch that receives code and features. Pick the issue in the [development guideline](docs/04-delivery/LIGNE_DIRECTRICE.md).
- **English documentation: start from `main`.** `main` is the English documentation mirror of `master` and must not diverge in code. Documentation changes that also affect the French reference follow the decisions accepted on `master`.
- Do not open a code pull request against `main`; it would be rejected as a divergence.

## Development workflow

1. Fork the repository and create a focused branch from `master` for code, or from `main` for English documentation only.
2. Keep each pull request limited to one logical change.
3. Explain the problem, the proposed solution, and any trade-offs.
4. Add or update tests and documentation when relevant.
5. Run applicable formatting, linting, and test commands before submitting.
6. Open a pull request using the repository template and link related issues.

The commands to run and test the application are in `serveur/README.md` on `master`, section "Travailler en local". There is no build step.

## Pull request expectations

A pull request should:

- Have a clear, descriptive title.
- Explain why the change is needed and what it changes.
- Include screenshots or examples for user-facing changes where useful.
- Include tests or a clear explanation of why tests are not applicable.
- Avoid unrelated refactors and generated files that are not needed.
- Identify breaking changes, security implications, migrations, and data-handling changes.
- Be ready for review and respond constructively to feedback.

Maintainers may request changes, close duplicate or out-of-scope proposals, or ask for an issue before reviewing a large implementation.

## Commit messages

Use concise, descriptive messages. Conventional Commits are encouraged, for example:

- `docs: clarify dataset licensing`
- `feat: add audio task schema`
- `fix: validate annotation payload`
- `test: cover dataset export`

## Code quality and security

- Prefer readable, maintainable code over clever abstractions.
- Validate untrusted input at system boundaries.
- Never commit secrets, tokens, private keys, production data, or real personal data.
- Use synthetic or explicitly authorized sample data in tests and documentation.
- Add tests for security-sensitive behavior and permission checks.
- Do not weaken privacy, consent, retention, or access-control requirements to make a feature easier to implement.

## AI-assisted contributions

AI-assisted work is permitted. Contributors remain responsible for every submitted line and must:

- Review and understand generated code and text.
- Disclose material AI assistance in the pull request when it materially shaped the contribution.
- Verify factual claims, dependencies, licenses, and security properties.
- Ensure prompts or generated outputs did not expose confidential or personal information.
- Never submit unreviewed generated code.

## Licensing and contributor rights

By submitting a contribution, you confirm that:

- You created it or have the right to submit it.
- You can license the contribution under the repository's Apache License 2.0 terms.
- You have identified third-party code, assets, or data and their licenses.
- Your contribution does not knowingly violate another party's rights.

No separate Contributor License Agreement (CLA) is currently required. This policy may be updated transparently if the project adopts a formal contributor agreement in the future.

## Reporting security vulnerabilities

Do not report exploitable vulnerabilities in public issues or pull requests. Follow [SECURITY.md](SECURITY.md).

## Questions

For project questions and contribution guidance, see [SUPPORT.md](SUPPORT.md).
