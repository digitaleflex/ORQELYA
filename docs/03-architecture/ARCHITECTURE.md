# Architecture technique

**État :** proposition appliquée dans la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), à approuver. Les raisons de chaque choix sont dans les [décisions techniques](DECISIONS_TECHNIQUES.md).

## Vue d'ensemble

Une seule application, une base de données et un dossier pour les voix. Elle est découpée en modules, sans microservices.

```mermaid
flowchart LR
  C[Contributeur] & V[Reviewer] & R[Responsable] -->|HTTPS| E[Relais HTTPS<br/>EFLEX, puis serveur dédié]
  E --> A[Application ORQELYA<br/>Node.js, TypeScript, Fastify]
  A -->|SQL| P[(PostgreSQL)]
  A -->|lire, écrire, supprimer| F[(Dossier privé des voix)]
  A -. copie chiffrée .-> S[(Stockage S3 externe)]
```

La ligne en pointillés n'est utilisée que si les voix sont conservées, ce qui n'est pas le cas du premier test.

## Les pièces

| Pièce | Où | Rôle |
|---|---|---|
| Pages | `interface/` | HTML, CSS et modules JavaScript, sans dépendance ni compilation |
| Règles du parcours | `interface/js/domaine.js` | Règles partagées par le navigateur et le serveur |
| API et droits | `serveur/src/api.ts` | Vérifie la session, le rôle et la règle métier à chaque demande |
| Comptes | `serveur/src/comptes.ts` | Better Auth, invitations, mots de passe |
| Courriels | `serveur/src/courriel.ts` | Envoi SMTP facultatif : vérification, nouveau mot de passe, invitations |
| Audit | `serveur/src/audit.ts` | Trace en ajout seul des actions sensibles |
| Voix | `serveur/src/voix.ts`, `revue-courte.ts`, `copies.ts` | Fichiers, effacement après la revue, copie de secours |
| Contrôles du son | `serveur/src/controles.ts` | Mesures FFmpeg en arrière-plan avec pg-boss, résultats versionnés |
| Base | `serveur/migrations/` | Tables, contraintes et historique protégé |
| Déploiement | `Dockerfile`, `eflex.json` | Image unique, lancée par EFLEX ou par un autre serveur |

Pour installer, mettre à jour ou travailler en local, suivez `serveur/README.md`. Pour ajouter une page, suivez `interface/README.md`.

## Le trajet d'une voix

```mermaid
sequenceDiagram
  actor C as Contributeur
  participant A as Application
  participant D as Base et dossier des voix
  actor V as Reviewer
  C->>A: Donne son accord
  A->>D: Garde le texte exact et la date
  C->>A: Envoie la voix
  A->>A: Vérifie compte, accord, phrase, format et taille
  A->>D: Range le fichier, son empreinte et le prix du moment
  V->>A: Écoute puis décide
  A->>D: Ajoute la décision à l'historique
  Note over A,D: Voix acceptée : la somme devient due
  Note over A,D: Premier test : le son est effacé une heure après la décision
```

## Règles de sécurité à garder

- Les droits se vérifient sur le serveur. Cacher un bouton ne protège rien.
- Une écriture passe par une transaction, et la base porte aussi les règles qui protègent l'argent et les preuves.
- Une voix ne se lit que par l'application, jamais par une adresse publique.
- Le reviewer ne voit pas le nom du contributeur.
- Le format d'un fichier se reconnaît à son contenu, pas à ce que dit le navigateur.
- Les secrets viennent des variables d'environnement. Ils ne sont ni dans le dépôt ni dans les journaux.
- Une migration ajoute, elle ne supprime ni ne renomme : revenir à l'ancien code ne ramène pas l'ancienne base.

Une vulnérabilité se signale en privé, selon [SECURITY.md](../../SECURITY.md).

## Comment l'architecture grandit

On ajoute un outil quand un besoin réel apparaît.

| Signal | Ce que l'on ajoute | Issue |
|---|---|---|
| Des contrôles du son ou de gros exports ralentissent l'application | FFmpeg et une file de tâches dans PostgreSQL (pg-boss) | [#27](https://github.com/digitaleflex/ORQELYA/issues/27), [#38](https://github.com/digitaleflex/ORQELYA/issues/38) |
| De vraies voix sont conservées | Volume persistant, copie S3 chiffrée, essai de restauration | [#30](https://github.com/digitaleflex/ORQELYA/issues/30) |
| Le prototype est validé | Serveur dédié, site d'essai, alertes | [#31](https://github.com/digitaleflex/ORQELYA/issues/31), [#32](https://github.com/digitaleflex/ORQELYA/issues/32) |
| Plusieurs clients en parallèle | Espaces séparés, stockage S3 principal, base sur un serveur à part | [#33](https://github.com/digitaleflex/ORQELYA/issues/33) |
| L'application ralentit malgré plus de mémoire et de processeur | Plusieurs copies de l'application | Pas encore |

La [structure du projet](../PROJECT_STRUCTURE.md) prévoit des modules (identité, campagnes, contributions, revue, rémunération, datasets, audit). Découpez `serveur/src/api.ts` selon ces frontières au fil des issues, quand un module reçoit du nouveau code. Ne créez pas de dossier vide.
