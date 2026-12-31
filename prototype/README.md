# Prototype : collecte vocale

Ce prototype sert à montrer ORQELYA Data à un premier client. Il couvre un seul parcours, avec des données fictives. **N'utilisez pas la démonstration pour collecter de vraies voix.** Pour de vraies personnes, la même interface fonctionne avec le [serveur](../serveur/README.md), qui ajoute les comptes, les droits et le retrait de l'accord.

## Le parcours

1. **Responsable** : crée une campagne avec des phrases à lire et un prix par enregistrement.
2. **Contributeur** : donne son accord, lit chaque phrase et envoie son enregistrement.
3. **Reviewer** : écoute jusqu'au bout, puis accepte ou rejette avec un motif. Au clavier : Espace, A et R. Une phrase rejetée peut être relue.
4. **Responsable** : voit la somme due à chaque contributeur et exporte le jeu de données.

L'export est un fichier ZIP avec les sons acceptés, `metadonnees.csv` et `manifeste.json`. Chaque enregistrement y garde sa phrase, son empreinte SHA-256, l'identifiant du contributeur et l'accord exact qui a été donné. Le pseudonyme n'est pas exporté, mais une voix reste une donnée personnelle.

## Lancer en local

Il faut Node.js 20 ou plus. Il n'y a rien à installer.

```sh
cd prototype
npm start        # http://localhost:4173
npm test         # règles métier
npm run test:parcours   # parcours complet, demande Playwright, Chromium et Python 3
```

En local, les données restent dans le navigateur (IndexedDB). Quand la page est publiée comme artefact Claude, elle utilise la base partagée de l'artefact et plusieurs appareils voient les mêmes données. Un téléphone n'autorise le micro que sur une adresse HTTPS.

## Hypothèses à valider

Elles permettent de montrer le parcours et ne ferment aucune issue.

- **Unité de travail** ([#3](https://github.com/digitaleflex/ORQELYA/issues/3)) : une tâche est une phrase. L'enregistrement est l'unité que l'on valide, paie et exporte.
- **Origine** ([#4](https://github.com/digitaleflex/ORQELYA/issues/4)) : chaque ligne exportée renvoie à sa campagne, sa phrase, son contributeur et son accord. L'export s'arrête si un lien manque.
- **Somme due** ([#6](https://github.com/digitaleflex/ORQELYA/issues/6)) : elle est calculée à partir des enregistrements acceptés, au prix figé à l'envoi. Il n'y a ni lot ni paiement.
- **Personne concernée** ([#5](https://github.com/digitaleflex/ORQELYA/issues/5)) : le contributeur est supposé être la personne qui parle.

## Limites de la démonstration

- Il n'y a ni compte ni contrôle des rôles : chacun peut ouvrir les trois écrans et revoir ses propres enregistrements.
- Le texte de l'accord n'a pas été relu par un juriste. Le retrait individuel d'une voix n'existe pas, seul l'effacement complet est possible.
- Les phrases en fon de l'exemple ont été écrites par une IA et **aucun locuteur ne les a relues**. L'écran et l'export le signalent.
- Un enregistrement dure 20 secondes au maximum. Les sons gardent le format du navigateur (WebM, ou M4A sur iPhone).
- Annuler une décision efface la précédente : il n'y a pas d'historique des décisions.
