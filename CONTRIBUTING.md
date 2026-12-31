# Contribuer à ORQELYA

Merci d'envisager une contribution à ORQELYA. Le projet accueille les contributions constructives qui l'améliorent tout en respectant ses utilisateurs, ses contributeurs et les personnes concernées par les données.

## Avant de commencer

1. Lisez le [README](README.md), le [code de conduite](CODE_OF_CONDUCT.md) et la [politique de licence](LICENSING.md).
2. Consultez les issues et pull requests existantes afin d'éviter les doublons.
3. Pour toute modification importante, ouvrez d'abord une issue ou une discussion et attendez le retour des mainteneurs.
4. Ne publiez aucune donnée personnelle, information confidentielle, identifiant d'accès, jeu de données privé ou contenu que vous n'êtes pas autorisé à partager.

## Comment contribuer

- Signaler des anomalies reproductibles.
- Proposer des améliorations du produit ou de la documentation.
- Améliorer l'architecture, les tests, l'accessibilité et l'expérience développeur.
- Soumettre du code, des exemples, des traductions ou des recherches techniques.
- Examiner les issues et pull requests ouvertes.

## Processus de développement

1. Forkez le dépôt et créez une branche de travail ciblée à partir de `master`, qui reçoit le code. Choisissez l'issue dans la [ligne directrice](docs/04-delivery/LIGNE_DIRECTRICE.md).
2. Limitez chaque pull request à une seule modification logique.
3. Expliquez le problème, la solution proposée et les compromis éventuels.
4. Ajoutez ou mettez à jour les tests et la documentation lorsque cela est pertinent.
5. Exécutez les commandes de formatage, d'analyse statique et de test applicables avant de soumettre votre travail.
6. Ouvrez une pull request en utilisant le modèle du dépôt et liez les issues associées.

Les commandes pour lancer et tester l'application sont dans `serveur/README.md`, section « Travailler en local ». Il n'y a pas d'étape de compilation.

## Attentes pour les pull requests

Une pull request doit :

- Avoir un titre clair et descriptif.
- Expliquer pourquoi la modification est nécessaire et ce qu'elle change.
- Inclure des captures d'écran ou des exemples pour les changements visibles par les utilisateurs, lorsque cela est utile.
- Inclure des tests ou expliquer clairement pourquoi ils ne sont pas applicables.
- Éviter les refactorisations sans rapport avec le sujet et les fichiers générés inutiles.
- Signaler les changements incompatibles, les implications de sécurité, les migrations et les modifications du traitement des données.
- Être prête à être examinée et permettre de répondre de manière constructive aux retours.

Les mainteneurs peuvent demander des modifications, fermer les propositions en doublon ou hors périmètre, ou demander la création d'une issue avant d'examiner une implémentation importante.

## Messages de commit

Utilisez des messages concis et descriptifs. Les Conventional Commits sont encouragés, par exemple :

- `docs: clarify dataset licensing`
- `feat: add audio task schema`
- `fix: validate annotation payload`
- `test: cover dataset export`

## Qualité du code et sécurité

- Privilégiez un code lisible et maintenable plutôt que des abstractions inutilement complexes.
- Validez les entrées non fiables aux frontières du système.
- Ne versionnez jamais de secrets, jetons, clés privées, données de production ou véritables données personnelles.
- Utilisez des données synthétiques ou explicitement autorisées dans les tests et la documentation.
- Ajoutez des tests pour les comportements sensibles en matière de sécurité et les contrôles d'autorisation.
- N'affaiblissez pas les exigences de confidentialité, de consentement, de conservation ou de contrôle d'accès pour simplifier une fonctionnalité.

## Contributions assistées par IA

L'utilisation d'outils d'IA est autorisée. Chaque contributeur reste responsable de toutes les lignes soumises et doit :

- Examiner et comprendre le code et les textes générés.
- Signaler dans la pull request toute assistance substantielle de l'IA lorsqu'elle a influencé de manière importante la contribution.
- Vérifier les affirmations factuelles, les dépendances, les licences et les propriétés de sécurité.
- S'assurer que les prompts ou les résultats générés n'ont exposé aucune information confidentielle ou personnelle.
- Ne jamais soumettre du code généré sans l'avoir vérifié.

## Licences et droits des contributeurs

En soumettant une contribution, vous confirmez que :

- Vous en êtes l'auteur ou disposez du droit de la soumettre.
- Vous êtes autorisé à la distribuer selon les conditions de la licence Apache 2.0 du dépôt.
- Vous avez identifié les codes, ressources ou données de tiers ainsi que leurs licences.
- Votre contribution ne porte pas sciemment atteinte aux droits d'un tiers.

Aucun accord de licence de contribution distinct (CLA) n'est actuellement exigé. Cette politique pourra être mise à jour de manière transparente si le projet adopte ultérieurement un accord formel.

## Signaler une vulnérabilité de sécurité

Ne signalez pas les vulnérabilités exploitables dans les issues ou pull requests publiques. Suivez les indications de [SECURITY.md](SECURITY.md).

## Questions

Pour toute question sur le projet ou les contributions, consultez [SUPPORT.md](SUPPORT.md).
