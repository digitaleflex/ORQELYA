# Le moteur : règles actuelles et écart avec la spécification

Le moteur est l'ensemble des règles qui font avancer une voix, de la campagne à l'export. Cette page décrit celui de la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), puis ce qui le sépare de la [spécification du domaine](../02-domain/DOMAIN_SPECIFICATION.md). La spécification reste la référence : en cas de désaccord, c'est le code qui doit changer.

## Les mots du code et ceux de la spécification

| Dans le code | Dans la spécification |
|---|---|
| Espace, membre, appartenance | `Workspace`, `User`, `Membership` |
| Campagne, tâche (une phrase à lire) | `Campaign`, `CampaignTask` |
| Élément (un enregistrement) | `ContributionItem` avec une seule `ContributionRevision` |
| Accord | `ConsentRecord` |
| Décision | `ReviewDecision` |
| Somme due (calculée, pas enregistrée) | `Payable` |

## L'état d'un enregistrement

```mermaid
stateDiagram-v2
  [*] --> envoyé: voix reçue
  envoyé --> accepté: décision
  envoyé --> rejeté: décision avec motif, ou délai dépassé
  accepté --> envoyé: décision annulée
  rejeté --> envoyé: décision annulée
  accepté --> [*]
  rejeté --> [*]
```

- Une décision s'annule tant que le son existe.
- Après un rejet, la phrase est proposée de nouveau. La nouvelle prise est un nouvel enregistrement.
- Le retrait de l'accord est un marqueur à part : il efface le son et sort l'enregistrement des exports, quel que soit son état.

## Les règles déjà appliquées

| Règle | Où elle est garantie |
|---|---|
| Pas d'envoi sans accord actif pour cette campagne | API, avec un verrou pendant l'envoi |
| Un seul enregistrement actif par personne et par phrase | Contrainte de la base |
| Le prix est figé à l'envoi | Colonne de l'enregistrement |
| Personne ne juge sa propre voix | API |
| Deux reviewers ne décident pas en même temps | Verrou dans la base |
| Un rejet a un motif | Règles du parcours |
| Une campagne suit `draft → configured → open → paused → completed`, plus `cancelled` et `archived` | Règles du parcours, API et base |
| Aucun accord ni envoi tant que la campagne n'est pas ouverte | Règles du parcours et API |
| La pause ou la fin bloque les nouvelles voix, pas la revue ni l'export | API et règles du parcours |
| Une campagne se modifie seulement avant son ouverture | API |
| L'historique des états d'une campagne ne se modifie pas | Déclencheur dans la base |
| L'historique des décisions ne se modifie pas | Déclencheur dans la base |
| Une somme n'est comptée qu'une fois | Calcul à partir des voix acceptées |
| L'export exclut les voix rejetées ou retirées, et les noms | Règles du parcours |
| Un envoi répété après une coupure ne crée pas de doublon | Identifiant choisi par le navigateur |

L'écran bloque aussi la décision avant la fin de l'écoute. C'est une aide au reviewer, pas une garantie du serveur.

## Ce qui manque

| Sujet | Aujourd'hui | Attendu | Issue |
|---|---|---|---|
| Contribution | Un enregistrement seul | Contribution, éléments et révisions, avec « à corriger » (#3) | [#19](https://github.com/digitaleflex/ORQELYA/issues/19) |
| Règles | Fixes après la création | Versions immuables et non rétroactives (#9) | [#21](https://github.com/digitaleflex/ORQELYA/issues/21) |
| Revue | Tous les reviewers voient tout, et le responsable peut décider dans sa campagne | Affectation, et exclusion du gestionnaire (#10) | [#22](https://github.com/digitaleflex/ORQELYA/issues/22) |
| Personne concernée | Toujours le contributeur | Personne, base juridique et consentement séparés (#5) | [#23](https://github.com/digitaleflex/ORQELYA/issues/23) |
| Traces | Décisions seulement | Toute action sensible | [#24](https://github.com/digitaleflex/ORQELYA/issues/24) |
| Contrôles du son | Format et taille | Durée, silence et volume mesurés par le serveur | [#27](https://github.com/digitaleflex/ORQELYA/issues/27) |
| Rôles | Un espace, trois rôles | Plusieurs espaces, gestionnaires et commanditaires (#8) | [#33](https://github.com/digitaleflex/ORQELYA/issues/33) |
| Recours | Aucun | Double revue et recours indépendant (#10) | [#34](https://github.com/digitaleflex/ORQELYA/issues/34) |
| Paiement | Total dû | Lots, tentatives et règlements (#6) | [#35](https://github.com/digitaleflex/ORQELYA/issues/35) |
| Dataset | Export d'une campagne | Dataset, origine, droits et versions figées (#4, #7, #11) | [#36](https://github.com/digitaleflex/ORQELYA/issues/36), [#37](https://github.com/digitaleflex/ORQELYA/issues/37), [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |

Le mode du premier test efface aussi le son accepté. Un dataset complet demande donc d'abord la conservation des voix ([#30](https://github.com/digitaleflex/ORQELYA/issues/30)).

## Changer une règle

1. Vérifiez la règle dans la spécification. Si elle n'y est pas, posez la question dans l'issue.
2. Mettez-la dans `domaine.js` si l'écran en a aussi besoin, et vérifiez-la toujours sur le serveur.
3. Si elle protège l'argent ou une preuve, ajoutez une contrainte dans la base.
4. Testez le cas permis et le cas refusé, pour chaque rôle.
5. Mettez cette page à jour dans la même pull request.
