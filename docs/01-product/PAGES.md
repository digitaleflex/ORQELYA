# Les pages d'ORQELYA

Liste des pages de la première version, avec leur rôle et leur adresse. Elles sont dans `interface/`, livrées par la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14). Le style vient d'une maquette qui [reste à valider](https://github.com/digitaleflex/ORQELYA/issues/18).

## Sans compte

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| Accueil | `#accueil` | Comprendre le projet et commencer |
| Créer un compte | `#inscription` | Devenir contributeur, si l'inscription est ouverte |
| Invitation | `#invitation=CODE` | Créer un compte avec le rôle prévu par le lien |
| Connexion | `#connexion` | Entrer dans son compte |
| Mot de passe oublié | `#oublie` | Demander un lien par e-mail si SMTP est réglé ; sinon savoir qui contacter |
| Nouveau mot de passe | `#mot-de-passe/JETON` | Choisir un nouveau mot de passe avec un lien valable 30 minutes, à usage unique |
| Vérifier mon adresse e-mail | `#verifier-courriel/JETON` | Ouvrir le lien reçu après la création du compte |

Avec le réglage SMTP, la page **Mot de passe oublié** répond la même chose que l'adresse ait un compte ou non. Sans SMTP, elle affiche seulement le contact du responsable, comme avant.

## Contributeur

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| Campagnes | `#campagnes` | Choisir une campagne |
| Accord | `#campagnes/ID` | Lire le texte et donner son accord |
| Studio | `#studio/ID` | Lire une phrase, s'enregistrer, réécouter, envoyer |
| Mes voix | `#mes-voix` | Suivre chaque décision |
| Mes gains | `#gains` | Voir les sommes dues |

## Reviewer

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| À vérifier | `#a-verifier` | Voir les voix en attente |
| Écoute | `#ecoute/ID` | Écouter, puis accepter ou rejeter avec un motif |
| Décisions | `#decisions` | Relire ses décisions et en annuler une |

## Responsable

Le responsable ne décide pas dans ses campagnes : chaque nouvelle voix est affectée automatiquement à un reviewer. Il choisit lui-même le reviewer d'un troisième avis ou d'un recours.

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| Vue d'ensemble | `#apercu` | Voir ce qui attend et ce qui est dû |
| Campagnes | `#campagnes` | Suivre toutes les campagnes |
| Nouvelle campagne | `#campagnes/nouvelle` | Écrire les phrases, le prix et l'accord |
| Une campagne | `#campagnes/ID` | Suivre chaque phrase, approuver une version, exporter |
| Nouvelle version | `#campagnes/version/ID` | Proposer des phrases, un prix, un accord et une date d'effet |
| Sommes dues | `#sommes` | Voir combien est dû à chacun |
| Équipe | `#equipe` | Inviter, changer un rôle, désactiver un compte, donner un nouveau mot de passe |
| Historique | `#historique` | Voir les actions sensibles enregistrées : invitations, comptes, accords, campagnes, décisions et exports |

## Tous les rôles

| Page | Adresse | Ce qu'on y fait |
|---|---|---|
| Compte | `#compte` | Profil, mot de passe, bouton « Donner mon avis », et accords à retirer pour un contributeur |
| Donner mon avis | `#avis` | Écrire un avis, voir ce qui part avec son texte (page, rôle, navigateur) ; le responsable voit aussi les avis reçus, du plus récent au plus ancien, et les marque traités |

Le bouton « Donner mon avis » est aussi proposé à la fin d'une campagne, dans le studio.

## Règles de l'interface

- Le téléphone d'abord : chaque page marche à 360 pixels de large.
- Les plateformes dont nous nous inspirons sont dans les [décisions 9 et 10](../03-architecture/DECISIONS_TECHNIQUES.md#9-plateformes-dinspiration-pour-les-parcours).
- L'écran du studio est orange seulement quand le micro est ouvert.
- La case de l'accord n'est jamais cochée d'avance.
- Accepter et rejeter restent bloqués avant la fin de l'écoute.
- La couleur ne porte jamais seule une information.
- Chaque page prévoit quatre situations : vide, chargement, erreur et hors ligne.
- Les textes sont courts, en français simple. La police contient les lettres du fon.

## Pages à venir

| Besoin | Issue |
|---|---|
| Changer l'état d'une campagne | [#20](https://github.com/digitaleflex/ORQELYA/issues/20) |
| Versionner les règles d'une campagne | [#21](https://github.com/digitaleflex/ORQELYA/issues/21) |
| Corriger une voix à la demande du reviewer | [#19](https://github.com/digitaleflex/ORQELYA/issues/19) |
| Recours, lots de paiement, datasets et versions | [#34](https://github.com/digitaleflex/ORQELYA/issues/34) à [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |
