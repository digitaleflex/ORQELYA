# Serveur ORQELYA

Il rend le prototype utilisable par de vraies personnes : comptes, rôles, accords, voix, décisions et sommes dues. L'interface est celle de `prototype/`. Sans serveur, elle reste une démonstration.

Une seule application Node.js (Fastify), une base PostgreSQL et un dossier pour les voix. Il n'y a pas d'étape de compilation.

## Mettre en ligne sur EFLEX

EFLEX lit `eflex.json` et `Dockerfile` à la racine du dépôt, et s'occupe de HTTPS.

1. Dans EFLEX, cliquez sur **Nouveau projet** et choisissez le dépôt `digitaleflex/orqelya` et la branche `master`.
2. Vérifiez le plan proposé : Docker, port `3000`, contrôle de santé `/api/sante`, volume `voix`.
3. Ajoutez une base **PostgreSQL gérée**. EFLEX crée lui-même `DATABASE_URL`.
4. Dans **Variables**, collez [`.env.example`](.env.example) avec vos valeurs.
5. Donnez à l'application l'adresse `orqelya.eflex.app`. Elle doit être identique à `URL_PUBLIQUE`, sinon toutes les actions sont refusées.
6. Déployez, puis ouvrez `https://orqelya.eflex.app/#invitation=` suivi de votre `CODE_INSTALLATION`. Ce lien crée le premier compte responsable et ne marche qu'une fois.
7. Invitez un deuxième responsable avec le bouton **Équipe**. Il n'y a pas de courriel « mot de passe oublié ».

**Vérifiez la conservation avant toute vraie collecte** : envoyez une voix d'essai, redéployez, puis réécoutez-la.

Si le journal dit que le dossier « n'est pas un volume persistant », le volume manque ou est monté ailleurs. Mettez son chemin réel dans `DOSSIER_VOIX`. Ce refus est voulu : sans volume, chaque mise à jour effacerait les voix.

## Mettre à jour

Un push sur la branche suivie redéploie l'application. Si la nouvelle version échoue, l'ancienne reste en ligne.

Au démarrage, les fichiers numérotés de `migrations/` qui n'ont pas encore été joués le sont dans une seule transaction. Revenir à une ancienne version ne ramène pas l'ancienne base : une migration doit seulement **ajouter**, jamais supprimer ni renommer. Ne modifiez pas un fichier déjà mis en ligne.

## Sauvegardes

| Donnée | Qui la copie | À faire |
| --- | --- | --- |
| Base PostgreSQL | EFLEX, chaque jour | Régler un stockage S3 dans EFLEX, sinon la copie reste sur le même serveur |
| Voix | L'application, toutes les 2 minutes, chiffrées avant l'envoi | Remplir les variables `COPIE_S3_*` |

Au démarrage, une voix absente du disque est remise en place à partir de sa copie, après contrôle de son empreinte. N'activez pas l'historique des versions sur le bucket : une voix retirée doit vraiment disparaître.

## Droits

| | Responsable | Reviewer | Contributeur |
| --- | --- | --- | --- |
| Créer une campagne, exporter, gérer l'équipe | oui | non | non |
| Écouter et décider | oui | oui | non |
| Donner ou retirer son accord, envoyer sa voix | non | non | oui |
| Voir le nom des contributeurs | oui | non | le sien |

- L'inscription demande une invitation. Personne ne peut juger sa propre voix.
- Chaque décision et chaque annulation reste dans un historique que la base refuse de modifier.
- Retirer son accord efface les voix et leurs copies, et les sort des exports suivants. Une somme déjà acceptée reste due. Cette règle est à valider.

## Travailler en local

Il faut Node.js 26 et Docker.

```sh
docker run -d --name orq-test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:18-alpine
cd serveur
npm ci
npm run types
npm test
```

`tests/parcours.cjs` rejoue le parcours complet dans un navigateur, sur une installation vide. Il demande Playwright, Chromium et Python 3.

## Limites

- Aucun essai sur un vrai téléphone, ni dans Safari.
- Le modèle d'accord n'a pas été relu par un juriste.
- Il faut une adresse électronique pour s'inscrire. L'application n'envoie aucun courriel et ne vérifie pas l'adresse.
- L'application calcule les sommes dues. Elle ne paie pas et ne note pas les paiements faits.
- L'export est préparé dans le navigateur du responsable. Au-delà de quelques milliers de voix, il faudra le faire sur le serveur.
