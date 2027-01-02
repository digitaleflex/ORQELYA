# Serveur ORQELYA

Il gère les comptes, les rôles, les accords, les voix, les décisions, les sommes dues, les lots et les règlements, et il sert les pages de [`interface/`](../interface/README.md).

Une seule application Node.js (Fastify), une base PostgreSQL et un dossier pour les voix. Il n'y a pas d'étape de compilation.

## Mettre en ligne sur EFLEX

EFLEX lit `eflex.json` et `Dockerfile` à la racine du dépôt, et s'occupe de HTTPS.

1. Dans EFLEX, cliquez sur **Nouveau projet** et choisissez le dépôt `digitaleflex/orqelya` et la branche `master`.
2. Vérifiez le plan proposé : Docker, port `3000`, contrôle de santé `/api/sante`.
3. Ajoutez une base **PostgreSQL gérée**. EFLEX crée lui-même `DATABASE_URL`.
4. Dans **Variables**, collez le modèle [`.env.example`](.env.example). Il suffit de remplir `SECRET_SESSION` et `CODE_INSTALLATION` pour un premier test.
5. Donnez à l'application l'adresse `orqelya.eflex.app`. Elle doit être identique à `URL_PUBLIQUE`, sinon toutes les actions sont refusées.
6. Déployez, puis ouvrez `https://orqelya.eflex.app/#invitation=` suivi de votre `CODE_INSTALLATION`. Ce lien crée le premier compte responsable et ne marche qu'une fois.
7. Dans la page **Équipe**, créez un lien pour chaque collaborateur, et invitez un deuxième responsable. Sans réglage SMTP, l'application n'envoie pas de courriel : un responsable donne un nouveau mot de passe à la personne qui a perdu le sien. Indiquez comment le joindre dans `CONTACT_RESPONSABLE`. Avec `SMTP_URL` et `SMTP_EXPEDITEUR`, l'invitation, la vérification de l'adresse et le lien de nouveau mot de passe partent par e-mail ; le lien d'invitation reste affiché pour le copier.
8. Envoyez-leur le [guide du premier test](../docs/05-operations/GUIDE_PREMIER_TEST.md).

## Garder les voix ou non

**Premier test : `CONSERVER_VOIX=non`.** Une voix reste le temps de la revue.

- Le reviewer a une heure pour corriger une décision, puis le son est effacé.
- Une voix non revue après 7 jours est effacée. Une mise à jour efface aussi les sons présents. Dans les deux cas, une phrase pas encore revue est proposée de nouveau au contributeur.
- L'export garde toujours la phrase, la durée, l'empreinte, l'accord, la décision et le prix. Il ne contient que les sons encore présents.

**Plus tard, sur le serveur dédié : `CONSERVER_VOIX=oui`.** Il faut alors un volume persistant sur `/app/voix` (ou un autre chemin, à mettre dans `DOSSIER_VOIX`) et une copie de secours. Sans volume, l'application refuse de démarrer, car chaque mise à jour effacerait les voix. Avant une vraie collecte, envoyez une voix d'essai, redéployez, puis réécoutez-la.

## Envoi de courriels (facultatif)

Deux variables d'environnement règlent l'envoi SMTP : `SMTP_URL` (par exemple `smtp://utilisateur:motdepasse@hote:587` ou `smtps://...`) et `SMTP_EXPEDITEUR` (l'adresse d'expédition). Les deux vont ensemble ; si elles sont vides, l'application fonctionne comme avant, sans aucun e-mail.

Avec SMTP :
- un nouveau compte reçoit un lien de vérification d'adresse, valable 30 minutes ; il doit vérifier son adresse avant de se connecter ;
- la page **Mot de passe oublié** répond toujours la même chose, que l'adresse ait un compte ou non, et envoie un lien valable 30 minutes ; ce lien ne sert qu'une fois et ferme les autres sessions ;
- la page **Équipe** permet d'envoyer une invitation par e-mail en plus du lien à copier, qui reste affiché.

Le service d'envoi lui-même (compte chez un fournisseur SMTP) reste à choisir et à créer par l'équipe : ce dépôt ne contient ni identifiants ni serveur SMTP réel. Les tests utilisent un faux serveur SMTP local (`serveur/tests/faux-smtp.ts`).

## Mettre à jour

Un push sur la branche suivie redéploie l'application. Si la nouvelle version échoue, l'ancienne reste en ligne.

Au démarrage, les fichiers numérotés de `migrations/` qui n'ont pas encore été joués le sont dans une seule transaction. Revenir à une ancienne version ne ramène pas l'ancienne base : une migration doit seulement **ajouter**, jamais supprimer ni renommer. Ne modifiez pas un fichier déjà mis en ligne.

## Sauvegardes

| Donnée | Qui la copie | À faire |
| --- | --- | --- |
| Base PostgreSQL | EFLEX, chaque jour | Régler un stockage S3 dans EFLEX, sinon la copie reste sur le même serveur |
| Voix, avec `CONSERVER_VOIX=oui` | L'application, toutes les 2 minutes, chiffrées avant l'envoi | Remplir les variables `COPIE_S3_*` |

Au démarrage, une voix absente du disque est remise en place à partir de sa copie, après contrôle de son empreinte. N'activez pas l'historique des versions sur le bucket : une voix retirée doit vraiment disparaître.

## Changer de serveur

L'application ne dépend pas d'EFLEX : l'image Docker, PostgreSQL et les variables suffisent. Pour passer sur un serveur dédié, restaurez une copie de la base, reprenez les mêmes variables et changez `URL_PUBLIQUE`. Il faut un relais HTTPS devant l'application, sinon le micro et la connexion ne marchent pas. S'il y a plus d'un relais, indiquez leur nombre dans `RELAIS`.

## Où trouver quoi

| Fichier | Rôle |
| --- | --- |
| `../interface/js/domaine.js` | Règles du parcours, communes au navigateur et au serveur |
| `src/api.ts` | Crée l'application : protections, erreurs, transactions et santé, puis branche les routes |
| `src/acces.ts` | Rôles, espace actif, mandats et autorisations d'accès |
| `src/outils.ts` | Ce que les routes partagent : refus, schémas des demandes et outils |
| `src/routes/comptes.ts` | Session, inscription, profil, mot de passe, adresse e-mail |
| `src/routes/equipe.ts` | Espaces, invitations, membres, rôles et avis des testeurs |
| `src/routes/campagnes.ts` | Campagnes, versions, gestionnaires, commanditaires, accords, résultats, export |
| `src/routes/voix.ts` | Envoi, correction, écoute et contrôles du son |
| `src/routes/revue.ts` | Affectations et décisions |
| `src/routes/recours.ts` | Dépôt, affectation et décision d'un recours |
| `src/routes/paiements.ts` | Lots, tentatives, rapprochements, règlements, corrections |
| `src/routes/donnees.ts` | `GET /api/donnees` : tout ce que les pages affichent, selon le rôle |
| `src/audit.ts` | Trace en ajout seul des actions sensibles |
| `src/comptes.ts` | Comptes, invitations et mots de passe |
| `src/courriel.ts` | Envoi SMTP facultatif réglé par variables d'environnement |
| `src/limites.ts` | Limites d'usage par compte et globales, par type d'action |
| `src/voix.ts`, `src/revue-courte.ts`, `src/copies.ts` | Fichiers audio, effacement après revue, copie de secours |
| `src/controles.ts` | Mesures FFmpeg en arrière-plan avec pg-boss, résultats par version |
| `migrations/` | Tables et contraintes de la base |

## Droits

| | Responsable | Reviewer | Contributeur |
| --- | --- | --- | --- |
| Créer une campagne, affecter les reviewers, exporter, gérer l'équipe | oui | non | non |
| Consulter l'historique des actions sensibles | oui | non | non |
| Créer des lots, noter les tentatives, rapprochements, règlements et corrections | oui | non | non |
| Donner son avis | oui | oui | oui |
| Lire les avis de l'espace et les marquer traités | oui | non | non |
| Écouter et décider | non | oui, si affecté à la révision | non |
| Se récuser pour un conflit d'intérêts | non | oui | non |
| Donner ou retirer son accord, envoyer sa voix | non | non | oui |
| Voir le nom des contributeurs | oui | non | le sien |

- Un responsable ou un reviewer entre toujours par invitation. Avec `INSCRIPTION_OUVERTE=oui`, chacun peut créer un compte contributeur. Personne ne peut juger sa propre voix.
- Le responsable affecte les reviewers aux voix en attente d'une campagne, révision par révision. Un reviewer ne voit et n'écoute que les révisions qui lui sont affectées. Le gestionnaire de la campagne ne peut jamais y décider.
- La politique de revue est portée par la version des règles : un reviewer par défaut, ou deux pour une double revue. Les deux premiers reviewers décident sans voir l'avis de l'autre ; en cas de désaccord, un troisième reviewer indépendant tranche et les avis divergents restent conservés.
- Un contributeur peut contester une décision finale avec un motif, une seule fois par décision, dans le délai configuré (14 jours par défaut, 30 au plus ; un conflit non déclaré ou un élément nouveau part de sa découverte, sans dépasser 60 jours). Le recours est confié à un reviewer qui n'a pas pris la décision initiale ; l'export et la somme due sont suspendus jusqu'à sa décision, la décision initiale reste visible et la somme due est mise à jour sans effacer l'historique.
- Un reviewer peut se récuser en déclarant un conflit d'intérêts : la voix redevient libre pour un autre reviewer et l'affectation récusée reste dans l'historique.
- Chaque action sensible (invitation, rôle, mot de passe, désactivation, accord, campagne, version, affectation, décision, recours, export, somme due, lot, tentative, rapprochement, règlement, correction) laisse une trace écrite dans la même transaction que l'action. La base refuse de modifier ou d'effacer cette trace, qui ne contient ni mot de passe, ni code d'invitation, ni contenu de voix, ni preuve de paiement. Seul un responsable la consulte, dans la page **Historique**.
- Un responsable peut changer le rôle d'un membre de l'équipe, sauf si ce reviewer a encore des voix en attente.
- Une voix rejetée ou à corriger peut être refaite par son contributeur : la nouvelle prise crée une révision du même élément. Un élément accepté n'est payé qu'une fois, même après plusieurs révisions.
- Une voix acceptée crée une somme due avec la version exacte de son barème. Un lot regroupe des sommes dues d'un seul moyen de paiement et d'une seule devise ; une somme due n'est jamais dans deux lots actifs à la fois. Le responsable note à la main chaque tentative (réussie, échouée ou au résultat inconnu), chaque rapprochement, chaque règlement avec sa preuve et, éventuellement, une correction. Un résultat inconnu bloque toute nouvelle tentative jusqu'au rapprochement ; une somme due réglée ne l'est jamais deux fois ; tentatives, rapprochements, règlements et corrections sont en ajout seul, et une correction ne modifie jamais l'écriture précédente.
- Retirer son accord efface les voix et leurs copies, et les sort des exports suivants. Une somme déjà acceptée reste due. Cette règle est à valider.
- Chaque rôle peut donner son avis depuis la page **Compte** ou après la fin d'une campagne dans le studio : le texte, la page, le rôle et le navigateur sont enregistrés, sans capture automatique ni voix. La personne voit ce qui part avec son texte. Seul le responsable de l'espace lit les avis, du plus récent au plus ancien, et les marque traités ; l'envoi et « traité » sont tracés dans l'audit sans recopier le texte.
- Chaque voix envoyée passe en arrière-plan un contrôle FFmpeg par pg-boss : durée, silence, volume et saturation. Les résultats gardent la version des contrôles utilisée ; relancer (`POST /api/elements/:id/controles` par un reviewer affecté ou un responsable) ajoute un résultat sans effacer l'ancien. Les alertes sont montrées au reviewer, jamais transformées en décision pour une voix lisible ; un fichier illisible est refusé par le moteur avec un motif compréhensible. Une tâche interrompue est reprise au redémarrage.

## Limites d'usage

Chaque action a une limite par compte (par adresse IP pour les actions publiques) et une limite globale, fenêtres de 5 minutes sauf indication. Les compteurs vivent en mémoire : ils protègent l'instance unique actuelle et repartent à zéro au redémarrage. Une limite atteinte répond `429` avec un message clair et l'en-tête `Retry-After` ; pour un envoi, la prise reste dans le téléphone et peut être renvoyée plus tard. Pour les tests, l'option `limite` de `creerApi` relève toutes les limites et `limites` les ajuste action par action.

| Action | Adresses | Par compte | Globale | Fenêtre |
| --- | --- | --- | --- | --- |
| Inscription | `POST /api/inscription` | 5 | 50 | 10 min |
| Session | `POST /api/session`, `DELETE /api/session` | 10 | 100 | 5 min |
| Invitation | `POST /api/invitation`, `POST /api/invitations`, `DELETE /api/invitations/:code` | 20 | 200 | 5 min |
| Compte | `PATCH /api/moi`, `POST /api/moi/mot-de-passe` | 10 | 100 | 5 min |
| Équipe | `DELETE /api/membres/:id`, `PATCH /api/membres/:id/role`, `POST /api/membres/:id/mot-de-passe` | 30 | 300 | 5 min |
| Campagne | `POST/PATCH /api/campagnes`, état, versions, approbation | 60 | 500 | 5 min |
| Affectation | `POST /api/campagnes/:id/reviewers`, `POST /api/affectations/:id/recuser` | 60 | 500 | 5 min |
| Accord | `POST/DELETE /api/campagnes/:id/accord` | 20 | 200 | 5 min |
| Envoi | `PUT /api/elements/:id`, `PUT /api/elements/:id/revisions/:revisionId` | 60 | 600 | 5 min |
| Décision | `POST/DELETE /api/elements/:id/decision` | 120 | 1000 | 5 min |
| Recours | `POST /api/elements/:id/recours`, `POST /api/recours/:id/affecter`, `POST /api/recours/:id/decision` | 60 | 500 | 5 min |
| Lecture / export | `GET /api/moi`, `GET /api/donnees`, `POST /api/campagnes/:id/export` | 120 | 2000 | 5 min |
| Écoute / téléchargement | `GET /api/elements/:id/audio` | 300 | 3000 | 5 min |
| Contrôle du son | `POST /api/elements/:id/controles` | 120 | 1000 | 5 min |
| Paiement | `POST /api/lots`, clôture, annulation, tentatives, rapprochements, règlements, corrections | 600 | 5000 | 5 min |
| Avis | `POST /api/avis`, `POST /api/avis/:id/traite` | 10 | 100 | 5 min |
| Identité | `POST /api/mot-de-passe/oublie`, `POST /api/mot-de-passe/nouveau`, `POST /api/verifier-courriel`, `POST /api/renvoyer-verification`, `POST /api/moi/verifier-courriel` | 5 | 50 | 10 min |

Le volume des voix doit aussi garder de l'espace libre : sous `ESPACE_DISQUE_MIN_MO` mégaoctets libres (200 par défaut), tout nouvel envoi ou correction est refusé par un `507` avant toute écriture, avec le même message qui invite à garder la prise sur le téléphone. Un volume plein n'empêche pas la revue, l'export ni les décisions.

La relecture OWASP ASVS niveau 1 est décrite dans [`../docs/05-operations/REVUE_SECURITE_ASVS_N1.md`](../docs/05-operations/REVUE_SECURITE_ASVS_N1.md).

## Travailler en local

Il faut Node.js 26 et Docker.

```sh
docker run -d --name orq-test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:18-alpine
cd serveur
npm ci
npm run types
npm test
```

`tests/parcours.cjs` rejoue le parcours complet dans un navigateur, sur une installation vide. Il demande Playwright, Chromium et Python 3. GitHub lance les types, les tests et la construction de l'image à chaque pull request.

## Limites

- Aucun essai sur un vrai téléphone, ni dans Safari.
- Le modèle d'accord n'a pas été relu par un juriste.
- Il faut une adresse électronique pour s'inscrire. La vérification de l'adresse, la récupération du mot de passe et l'invitation par e-mail demandent des variables SMTP ; le service d'envoi reste à choisir et à créer par l'équipe, et sans lui l'application garde le fonctionnement manuel.
- Les règles d'une campagne (phrases, prix, accord) sont versionnées et non rétroactives : une nouvelle version est proposée par un responsable, approuvée par un autre, puis s'applique à sa date d'effet. Changer le texte de l'accord redemande l'accord aux contributeurs.
- Le moteur couvre le parcours de base, la double revue avec troisième avis, les recours motivés et le paiement par lots noté à la main.
- L'application ne paie pas : elle calcule les sommes dues et note les tentatives, rapprochements, règlements et corrections. Une correction crée une écriture compensatoire et ne rouvre pas automatiquement la somme due pour un nouveau règlement.
- L'export est préparé dans le navigateur du responsable, même si chaque export est signalé au serveur et tracé. Au-delà de quelques milliers de voix, il faudra le faire sur le serveur.
- Les contrôles du son demandent FFmpeg (installé dans l'image Docker) et pg-boss ; un seul travail est exécuté à la fois pour rester sous 1 Go de mémoire.
- La relecture de sécurité ASVS niveau 1 a été faite sur le code et les tests. Elle doit encore être relue et signée par une personne nommée dans l'issue #26 pour satisfaire ce critère.
- Les limites d'usage sont en mémoire et par instance ; plusieurs instances demanderaient un stockage partagé.
- Avec SMTP, la vérification de l'adresse et la récupération du mot de passe dépendent du service d'envoi, qui reste à créer par l'équipe (voir #25).
