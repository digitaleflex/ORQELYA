# Journal des modifications

Toutes les modifications importantes du projet seront consignées dans ce fichier.

Le projet est actuellement dans sa phase initiale de documentation. Aucune version logicielle n'a encore été publiée.

Ce journal suit une structure simple inspirée de Keep a Changelog. Dans la mesure du possible, les entrées doivent décrire les changements visibles par les utilisateurs et renvoyer vers les publications ou pull requests correspondantes.

## Non publié

### Ajouté

- Pages d'ORQELYA dans `interface/` : accueil, comptes, studio d'enregistrement, poste d'écoute, gains, campagnes, sommes dues et équipe.
- Guide du premier test pour les collaborateurs.
- Conception du traitement des voix, du micro au dataset, dans `docs/03-architecture/TRAITEMENT_DES_VOIX.md`.
- Serveur dans `serveur/` pour un usage réel : comptes sur invitation, rôles, retrait de l'accord, copie de secours chiffrée des voix et mise en ligne sur EFLEX.
- Affectation des reviewers par révision, exclusion du gestionnaire de campagne et récusation pour conflit d'intérêts (#22).
- Affectation automatique de chaque nouvelle voix au reviewer qui a le moins de voix à écouter, réglable avec `AFFECTATION_AUTOMATIQUE`.
- Trace en ajout seul des actions sensibles, signalement des exports au serveur et page Historique pour le responsable (#24).
- Limites d'usage par compte et globales pour chaque action, seuil d'espace disque avant envoi, Dependabot et analyse CodeQL (#26).
- Contrôles du son sur le serveur avec FFmpeg et pg-boss : durée, silence, volume et saturation mesurés en arrière-plan, résultats versionnés et alertes montrées au reviewer ; un fichier illisible est refusé avec un motif clair (#27).
- Envoi SMTP facultatif réglé par variables d'environnement : vérification de l'adresse par lien valable 30 minutes, nouveau mot de passe par lien à usage unique qui ferme les autres sessions, réponse identique que l'adresse ait un compte ou non, et invitation par e-mail en gardant le lien à copier ; sans SMTP, l'application garde son fonctionnement manuel (#25). Le service d'envoi reste à choisir et à créer par l'équipe.

### Modifié

- Pendant un recours, le son contesté est gardé et la phrase ne se réenregistre pas. Un recours est refusé sur une voix retirée, effacée ou remplacée par une autre, et « Mes voix » montre les voix en recours à part (#46).
- La page d'accueil explique ce qu'est ORQELYA, pour qui et où en est le projet, avec une démonstration du studio sans micro et des parties à glisser de côté sur téléphone. Elle reste lisible hors ligne (#72).
- Chaque voix acceptée est payée une seule fois : une seule somme active par personne et par phrase, garantie par la base, même après un retrait, un nouvel accord et une nouvelle prise acceptée. « À payer » vient des sommes réelles, compte les sommes à payer et en lot, et baisse après un règlement (#44, #64).
- L'état d'une somme due se déduit des faits à un seul endroit : un paiement réussi ou au résultat inconnu ne s'annule plus, un paiement échoué libère la somme pour un autre lot, un recours ne change pas une somme déjà réglée, une correction totale du règlement remet la somme à payer si la voix reste acceptée, et chaque changement d'état laisse une ligne dans l'historique de la somme (#44, #64).
- Un refus sans reviewer (fichier illisible, son disparu ou délai dépassé) libère aussi les affectations ouvertes, et un recours ouvert garde le son jusqu'à sa décision (#64). Le reste de ce travail continue dans #47.
- Un retrait, une voix expirée ou illisible, une récusation ou un départ ferme les recours et affectations sans objet, avec historique ; un recours fermé ne peut plus être affecté ni décidé (#45).
- La migration `018` referme ce qui restait ouvert : avis annulés, affectations et recours sans objet, sommes suspendues d'une voix retirée. Chaque changement garde son historique (#64).
- Une transaction arrêtée par PostgreSQL à cause d'un blocage avec une autre est rejouée, trois essais au plus (#64).
- Un envoi ou une correction identique arrivé deux fois en même temps ne crée pas de doublon : l'auteur reçoit la réponse du premier envoi, un autre contributeur reçoit 409 sans révéler la voix, et seul le fichier de la demande en double est supprimé. Le rejeu des interblocages PostgreSQL (`40P01`, trois essais au plus) est testé (#48).

### Corrigé

- « Contester » n'est plus proposé pour une décision déjà contestée (#46).
- Quand le même envoi arrive deux fois en même temps, le fichier en double est supprimé avant la réponse, et non juste après (#48).
- Les tests du serveur déduisent la liste des migrations du dossier `serveur/migrations/`, et la migration `018` est testée sur une base déjà remplie (#73).
- La migration `017` est testée sur une base déjà remplie : elle ne change aucune somme existante et refuse une seconde somme active pour la même personne et la même phrase (#44).

### Sécurité

- Relecture OWASP ASVS niveau 1 documentée dans [`docs/05-operations/REVUE_SECURITE_ASVS_N1.md`](docs/05-operations/REVUE_SECURITE_ASVS_N1.md) : en-têtes renforcés, mot de passe de 12 caractères minimum, dépendance de limitation d'essais maison, et critère de relecture par une personne nommée encore à remplir.
- Liens de vérification et de nouveau mot de passe valables 30 minutes ; le lien de nouveau mot de passe ne sert qu'une fois et ferme les autres sessions (#25).
