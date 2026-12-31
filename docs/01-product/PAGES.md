# ORQELYA pages

List of the pages of the first version, with their role and address. They live in `interface/`, delivered by [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14). The style comes from a mock-up that [still has to be validated](https://github.com/digitaleflex/ORQELYA/issues/18).

## Without an account

| Page | Address | What you do there |
|---|---|---|
| Home | `#accueil` | Understand the project and get started |
| Create an account | `#inscription` | Become a contributor, if registration is open |
| Invitation | `#invitation=CODE` | Create an account with the role planned by the link |
| Sign in | `#connexion` | Enter your account |
| Forgot password | `#oublie` | Request an email link if SMTP is configured; otherwise find out who to contact |
| New password | `#mot-de-passe/JETON` | Choose a new password with a link valid for 30 minutes, single use |
| Verify my email address | `#verifier-courriel/JETON` | Open the link received after creating the account |

With the SMTP setting, the **Forgot password** page answers the same whether the address has an account or not. Without SMTP, it only displays the manager's contact, as before.

## Contributor

| Page | Address | What you do there |
|---|---|---|
| Campaigns | `#campagnes` | Choose a campaign |
| Consent | `#campagnes/ID` | Read the text and give consent |
| Studio | `#studio/ID` | Read a sentence, record yourself, listen again, send |
| My voices | `#mes-voix` | Track each decision |
| My earnings | `#gains` | View amounts due |

## Reviewer

| Page | Address | What you do there |
|---|---|---|
| To review | `#a-verifier` | See voices waiting for review |
| Listening | `#ecoute/ID` | Listen, then accept or reject with a reason |
| Decisions | `#decisions` | Review your decisions and cancel one |

## Manager

The manager does not decide in their campaigns: they assign reviewers to pending voices.

| Page | Address | What you do there |
|---|---|---|
| Overview | `#apercu` | See what is waiting and what is due |
| Campaigns | `#campagnes` | Track all campaigns |
| New campaign | `#campagnes/nouvelle` | Write the sentences, the price and the consent |
| A campaign | `#campagnes/ID` | Track each sentence, approve a version, export |
| New version | `#campagnes/version/ID` | Propose sentences, a price, a consent and an effective date |
| Amounts due | `#sommes` | See how much is due to each person |
| Team | `#equipe` | Invite, change a role, deactivate an account, give a new password |
| History | `#historique` | See recorded sensitive actions: invitations, accounts, consents, campaigns, decisions and exports |

## All roles

| Page | Address | What you do there |
|---|---|---|
| Account | `#compte` | Profile, password, "Give my feedback" button, and consents to withdraw for a contributor |
| Give my feedback | `#avis` | Write feedback, see what is sent with your text (page, role, browser); the manager also sees received feedback, from newest to oldest, and marks it as handled |

The "Give my feedback" button is also offered at the end of a campaign, in the studio.

## Interface rules

- Mobile first: every page works at 360 pixels wide.
- The studio screen is orange only while the microphone is open.
- The consent checkbox is never pre-checked.
- Accept and reject remain locked until listening ends.
- Color never carries information alone.
- Every page provides four states: empty, loading, error and offline.
- Texts are short, in plain French. The font contains the Fon letters.

## Upcoming pages

| Need | Issue |
|---|---|
| Change a campaign's state | [#20](https://github.com/digitaleflex/ORQELYA/issues/20) |
| Version a campaign's rules | [#21](https://github.com/digitaleflex/ORQELYA/issues/21) |
| Correct a voice at the reviewer's request | [#19](https://github.com/digitaleflex/ORQELYA/issues/19) |
| Appeals, payment batches, datasets and versions | [#34](https://github.com/digitaleflex/ORQELYA/issues/34) to [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |
