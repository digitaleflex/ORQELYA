# Journal des modifications

Toutes les modifications importantes du projet seront consignées dans ce fichier.

Le projet est actuellement dans sa phase initiale de documentation. Aucune version logicielle n'a encore été publiée.

Ce journal suit une structure simple inspirée de Keep a Changelog. Dans la mesure du possible, les entrées doivent décrire les changements visibles par les utilisateurs et renvoyer vers les publications ou pull requests correspondantes.

## Non publié

### Ajouté

- Pages d'ORQELYA dans `interface/` : accueil, comptes, studio d'enregistrement, poste d'écoute, gains, campagnes, sommes dues et équipe.
- Guide du premier test pour les collaborateurs.
- Serveur dans `serveur/` pour un usage réel : comptes sur invitation, rôles, retrait de l'accord, copie de secours chiffrée des voix et mise en ligne sur EFLEX.
- Affectation des reviewers par révision, exclusion du gestionnaire de campagne et récusation pour conflit d'intérêts (#22).
- Trace en ajout seul des actions sensibles, signalement des exports au serveur et page Historique pour le responsable (#24).
- Limites d'usage par compte et globales pour chaque action, seuil d'espace disque avant envoi, Dependabot et analyse CodeQL (#26).
- Contrôles du son sur le serveur avec FFmpeg et pg-boss : durée, silence, volume et saturation mesurés en arrière-plan, résultats versionnés et alertes montrées au reviewer ; un fichier illisible est refusé avec un motif clair (#27).

### Sécurité

- Relecture OWASP ASVS niveau 1 documentée dans [`docs/05-operations/REVUE_SECURITE_ASVS_N1.md`](docs/05-operations/REVUE_SECURITE_ASVS_N1.md) : en-têtes renforcés, mot de passe de 12 caractères minimum, dépendance de limitation d'essais maison, et critère de relecture par une personne nommée encore à remplir.
