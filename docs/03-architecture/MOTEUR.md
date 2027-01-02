# Le moteur : règles actuelles et écart avec la spécification

Le moteur est l'ensemble des règles qui font avancer une voix, de la campagne à l'export. Cette page décrit celui de la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), puis ce qui le sépare de la [spécification du domaine](../02-domain/DOMAIN_SPECIFICATION.md). La spécification reste la référence : en cas de désaccord, c'est le code qui doit changer.

## Les mots du code et ceux de la spécification

| Dans le code | Dans la spécification |
|---|---|
| Espace, membre, appartenance | `Workspace`, `User`, `Membership` |
| Campagne, tâche (une phrase à lire) | `Campaign`, `CampaignTask` |
| Contribution (enveloppe de soumission) | `Contribution` |
| Élément (unité de travail) | `ContributionItem` |
| Révision (fichier, empreinte et décision) | `ContributionRevision` |
| Accord | `ConsentRecord` |
| Décision | `ReviewDecision` |
| Somme due enregistrée (`sommes_dues`), lot, tentative, rapprochement, règlement, correction | `Payable`, `PaymentBatch`, `PaymentAttempt`, `PaymentReconciliation`, `Settlement`, `PaymentReversal` |

## L'état d'un élément et de ses révisions

```mermaid
stateDiagram-v2
  [*] --> envoyé: voix reçue
  envoyé --> accepté: décision
  envoyé --> à_corriger: décision avec motif
  envoyé --> rejeté: décision avec motif, ou délai dépassé
  accepté --> envoyé: décision annulée
  à_corriger --> envoyé: décision annulée ou nouvelle révision
  rejeté --> envoyé: décision annulée ou nouvelle révision
  accepté --> [*]
  rejeté --> [*]
```

- Une décision s'annule tant que le son de la révision courante existe.
- Après un rejet ou une demande de correction, la phrase est proposée de nouveau. La nouvelle prise est une **nouvelle révision du même élément** ; l'ancienne révision, son fichier et sa décision restent dans l'historique.
- L'état d'une contribution (`acceptee`, `rejetee`, `a_corriger`, `en_verification`, `partiellement_acceptee`, `vide`) est calculé depuis ses éléments ; la contribution ne porte pas de décision propre.
- Le retrait de l'accord est un marqueur à part : il efface les sons de toutes les révisions et sort l'élément des exports, quel que soit son état.

## Les règles déjà appliquées

| Règle | Où elle est garantie |
|---|---|
| Pas d'envoi sans accord actif pour cette campagne | API, avec un verrou pendant l'envoi et la correction |
| Un accord vaut pour une version des règles ; changer son texte redemande l'accord | Contrainte de la base et API |
| Un seul élément actif par personne et par phrase | Contrainte de la base |
| Le prix est figé à l'envoi | Colonne de l'élément et de sa contribution |
| Chaque décision désigne la révision exacte examinée | Colonne de la base |
| Un élément ne peut avoir qu'une révision acceptée | Index unique de la base |
| Un élément accepté crée au plus une somme due, même après plusieurs révisions | Index unique et calcul dédupliqué par élément |
| Personne ne juge sa propre voix | API |
| Chaque affectation vise une révision précise, avec un état et un historique en ajout seul | Base et API |
| Chaque nouvelle voix va automatiquement au reviewer possible qui a le moins de voix à écouter (`AFFECTATION_AUTOMATIQUE=oui`) ; le troisième avis et les recours restent affectés par un responsable | `serveur/src/affectation.ts`, après chaque envoi et toutes les 2 minutes |
| Une personne récusée n'est jamais rappelée automatiquement sur la même voix ; un reviewer retiré de l'équipe libère ses voix | API |
| Un reviewer ne voit, n'écoute et ne décide que les révisions qui lui sont affectées | API |
| Le gestionnaire actif d'une campagne ne peut pas y décider ni y être affecté | API |
| Une récusation motivée libère la voix pour un autre reviewer et reste dans l'historique | Base et API |
| Un retrait, une voix expirée ou illisible, une récusation ou un départ ferme les recours et affectations sans objet, avec historique ; un recours fermé ne peut plus être affecté ni décidé | `libererAffectations`, `fermerRecours`, API et test serveur |
| Deux reviewers ne décident pas en même temps | Verrou dans la base |
| Un rejet et une demande de correction ont un motif | Règles du parcours |
| Une campagne suit `draft → configured → open → paused → completed`, plus `cancelled` et `archived` | Règles du parcours, API et base |
| Aucun accord, envoi ou correction tant que la campagne n'est pas ouverte | Règles du parcours et API |
| La pause ou la fin bloque les nouvelles voix et les corrections, pas la revue ni l'export | API et règles du parcours |
| Une campagne se modifie seulement avant son ouverture ; ensuite une nouvelle version à date d'effet future, approuvée par un autre responsable | API et règles du parcours |
| Une version utilisée ne se modifie ni ne s'efface, même en SQL ; une date d'effet passée est refusée | Déclencheur dans la base |
| Chaque contribution, élément, révision et accord garde la version des règles de son envoi | Colonnes de la base, reprises à la migration |
| L'export indique la version des règles de chaque enregistrement | Règles du parcours |
| Changer le prix ne modifie aucune somme déjà due | Prix figé sur l'élément et version propre à chaque envoi |
| L'historique des états d'une campagne ne se modifie pas | Déclencheur dans la base |
| L'historique des décisions ne se modifie pas | Déclencheur dans la base |
| Toute action sensible laisse une trace en ajout seul : acteur, action, ressource, date, résultat | Base et API |
| La trace est écrite dans la même transaction que l'action | API |
| Aucun mot de passe, code d'invitation ni contenu de voix n'est écrit dans la trace | API et test |
| Un export est signalé au serveur, qui en garde la trace | API et interface |
| Changer le rôle d'un membre est réservé au responsable et tracé ; un reviewer avec des voix en attente ne change pas de rôle | API |
| L'historique des actions n'est envoyé qu'au responsable | API et interface |
| Une somme n'est comptée qu'une fois | Sommes dues réelles et une seule somme active par personne et par phrase |
| L'export exclut les voix rejetées ou retirées, et les noms | Règles du parcours |
| Un envoi ou une correction répété, même simultanément, ne crée pas de doublon : l'auteur reçoit la réponse du premier envoi, un autre contributeur reçoit 409 sans apprendre le contenu de la voix, et seul le fichier en double est supprimé | API, contraintes uniques de la base et test serveur |
| Une transaction arrêtée par un interblocage PostgreSQL (`40P01`) est rejouée, trois essais au plus ; aucune autre erreur n'est rejouée | `transaction()` dans `serveur/src/base.ts` et test serveur |
| Une migration conserve les voix, décisions et retraits existants | Test de migration sur une base déjà remplie |
| Durée, silence, volume et saturation d'une voix sont mesurés sur le serveur avec FFmpeg, en arrière-plan avec pg-boss | File PostgreSQL et worker `src/controles.ts` |
| Chaque résultat de contrôle garde la version des contrôles utilisée | Colonne et table `versions_controles_audio` |
| Relancer les contrôles ajoute un résultat sans effacer l'ancien | Table `controles_audio` en ajout seul |
| Les alertes des contrôles sont montrées au reviewer | API et poste d'écoute |
| Un fichier illisible est refusé avec un motif compréhensible | Décision du moteur, sans auteur |
| Un contrôle ne prend jamais la décision d'accepter ou de rejeter une voix lisible | Worker et tests |
| Un travail de contrôle interrompu par un redémarrage est repris | File durable pg-boss et reprise au démarrage |
| Un élément accepté crée une seule somme due, avec la version exacte du barème | Colonne `sommes_dues` et index unique partiel ; API et migration |
| Une seule somme active par personne et par phrase : un retrait suivi d'un nouvel accord ne crée pas une seconde somme, une autre phrase reste payable | Index unique partiel `sommes_dues_une_par_phrase` (migration `017`) et `creerSomme` dans `serveur/src/sommes.ts` |
| L'état d'une somme due se déduit des faits à un seul endroit, dans cet ordre : règlement, paiement réussi ou inconnu, voix non acceptée, recours ouvert, lot actif, sinon « à payer » | `actualiserSommes` dans `serveur/src/sommes.ts` |
| Un lot ou un élément dont un paiement a réussi, ou dont le résultat est inconnu, ne s'annule pas | API et déclencheur `proteger_item_paye` de la migration `017` |
| Un paiement échoué, ou rapproché en échec, libère la somme due, qui peut repartir dans un autre lot | API et `actualiserSommes` |
| Un recours ne change pas une somme déjà réglée ; un paiement en cours pendant un recours se termine, puis la somme suit la décision | `actualiserSommes` et test serveur |
| Une correction totale du règlement remet la somme à payer si la voix est toujours acceptée ; une correction partielle la laisse réglée | API et `actualiserSommes` |
| « À payer » compte les sommes `du` et `en_lot`, jamais les sommes réglées, annulées ou suspendues | `aPayer` dans `interface/js/domaine.js`, sur les sommes dues réelles |
| Chaque changement d'état d'une somme due ajoute une ligne dans `sommes_dues_etats` (précédent, nouveau, motif, auteur, recours) | `actualiserSommes` et historique en ajout seul |
| Un lot regroupe des sommes dues d'un seul moyen et d'une seule devise | API et déclencheur de la base |
| Une somme due n'est que dans un seul lot actif à la fois, sans fractionnement | Index unique partiel et verrou de transaction |
| Une somme due n'est jamais réglée deux fois, même par deux demandes simultanées | Contraintes uniques et verrous de transaction |
| Un paiement au résultat inconnu bloque toute nouvelle tentative, le règlement, la clôture et l'annulation jusqu'au rapprochement | API et historique des tentatives |
| Une tentative échouée, un rapprochement, un règlement et une correction sont en ajout seul ; une correction ajoute une écriture | Déclencheurs de la base et API |
| Les lots, tentatives, rapprochements, règlements et corrections sont tracés dans l'audit, sans preuve recopiée | API et table `audit` |
| Le cas de 100 paiements, 95 réussis et 5 échoués est testé ; les 5 sommes en échec peuvent repartir dans un nouveau lot | Test serveur |
| Le nombre de reviewers (1 ou 2) et le délai de recours sont portés par la version des règles de la campagne | Colonnes de `campagne_versions`, API et interface |
| En double revue, le premier avis ne tranche pas et reste invisible pour le second avant qu'il décide ; un désaccord exige un troisième avis indépendant | API, statuts des affectations et test serveur |
| Un recours est motivé, limité à un par décision, dans le délai (14 jours, 30 au plus ; découverte plafonnée à 60 jours) | Base et API, délai calculé dans `domaine.js`, test serveur |
| Le recours est examiné par un reviewer qui n'a pas pris la décision initiale ; la décision initiale reste visible et marquée remplacée le cas échéant | Contraintes de la base, API et test serveur |
| Un recours est refusé si la voix est retirée, si son fichier est effacé, ou si une autre voix de la même phrase est acceptée, en vérification ou en recours | API et test serveur |
| Tant qu'un recours est ouvert, son fichier est gardé et la phrase ne se réenregistre pas ; envoi, correction, recours et retrait d'une même personne passent l'un après l'autre | `verrouillerAccords` et `recoursOuvertSur` dans `serveur/src/recours.ts`, `terminerRevues` et test serveur |
| Sans conservation, un fichier perdu pendant un recours ferme ce recours : « Le son n'est plus disponible » | `terminerRevues` et test serveur |
| Un recours recevable suspend l'export et la somme due ; la décision d'appel met à jour la somme due et son historique sans rien effacer | Table `sommes_dues_etats` en ajout seul, API et test serveur |
| Chaque rôle envoie un avis en moins d'une minute depuis la page Compte ou la fin du studio | API, interface et test |
| Un avis garde le texte, la page, le rôle et le navigateur, sans capture automatique ni voix | Base, API et test |
| Seul le responsable de l'espace lit les avis, du plus récent au plus ancien, et les marque traités | API et interface |
| La personne voit quelles informations partent avec son texte | Interface et règles du parcours |
| Un avis ne se modifie ni ne s'efface ; seul l'état « traité » s'ajoute une fois | Déclencheur dans la base |

L'écran bloque aussi la décision avant la fin de l'écoute. C'est une aide au reviewer, pas une garantie du serveur.

## Ce qui manque

| Sujet | Aujourd'hui | Attendu | Issue |
|---|---|---|---|
| Personne concernée | Toujours le contributeur | Personne, base juridique et consentement séparés (#5) | [#23](https://github.com/digitaleflex/ORQELYA/issues/23) |
| Rôles | Un espace, trois rôles | Plusieurs espaces, gestionnaires et commanditaires (#8) | [#33](https://github.com/digitaleflex/ORQELYA/issues/33) |
| Paiement | Lots, tentatives, rapprochements et règlements notés à la main (#6, #35) | Envoi réel par Mobile Money ou banque (hors périmètre #35) | future décision |
| Dataset | Export d'une campagne | Dataset, origine, droits et versions figées (#4, #7, #11) | [#36](https://github.com/digitaleflex/ORQELYA/issues/36), [#37](https://github.com/digitaleflex/ORQELYA/issues/37), [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |

Le mode du premier test efface aussi le son accepté. Un dataset complet demande donc d'abord la conservation des voix ([#30](https://github.com/digitaleflex/ORQELYA/issues/30)).

## Changer une règle

1. Vérifiez la règle dans la spécification. Si elle n'y est pas, posez la question dans l'issue.
2. Mettez-la dans `domaine.js` si l'écran en a aussi besoin, et vérifiez-la toujours sur le serveur.
3. Si elle protège l'argent ou une preuve, ajoutez une contrainte dans la base.
4. Testez le cas permis et le cas refusé, pour chaque rôle.
5. Mettez cette page à jour dans la même pull request.
