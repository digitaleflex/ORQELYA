# Ligne directrice du développement

**Mise à jour :** 1er janvier 2027

Ce document dit ce que nous construisons, dans quel ordre, et comment prendre une issue. Il complète la [feuille de route](../RESOURCE_EXPANSION_ROADMAP.md), qui reste la référence pour la vision à long terme.

## L'objectif

Le prototype est en ligne. Il reste à le faire essayer par les collaborateurs, puis à améliorer le produit d'après leurs avis, jusqu'à un MVP stable. L'infrastructure définitive vient après cette validation.

Le prototype couvre un seul parcours, la collecte de voix en fon :

**campagne → accord → enregistrement → revue → somme due → export**

## Ce qui change, ce qui reste, ce qui attend

| | Quoi |
|---|---|
| **Change** | Le moteur est corrigé avant toute vraie collecte ([#44](https://github.com/digitaleflex/ORQELYA/issues/44) à [#54](https://github.com/digitaleflex/ORQELYA/issues/54)). Le responsable et le reviewer reçoivent des écrans à l'organisation proche de GitHub, plus sobres ([#56](https://github.com/digitaleflex/ORQELYA/issues/56) à [#62](https://github.com/digitaleflex/ORQELYA/issues/62)) |
| **Reste** | Un seul parcours, la voix en fon. L'écran simple du contributeur. L'identité de la maquette, inspirée des tentures d'Abomey. Une seule application, sans framework d'interface ni microservices. Les règles métier acceptées |
| **Attend** | Autres langues, autres types de données, nouveaux rôles et gros volumes. Ce qui est déjà prêt et le signal pour commencer sont dans la [décision 11](../03-architecture/DECISIONS_TECHNIQUES.md#11-évoluer-sans-tout-refaire) |

## Ce qui est décidé et ce qui ne l'est pas

### Décidé

Priorités données par Giovany les 31 décembre 2026 et 1er janvier 2027, et décisions métier déjà acceptées dans le dépôt.

- Un seul parcours pour commencer : la voix, en fon.
- D'abord la maquette de toutes les pages et les comptes, puis un premier moteur solide et sécurisé.
- Première mise en ligne sur EFLEX, à l'adresse `orqelya.eflex.app`.
- Pas de stockage durable des voix pour l'instant.
- Migration vers un serveur réservé à ORQELYA après la validation du prototype.
- Une [organisation inspirée de GitHub](../03-architecture/DECISIONS_TECHNIQUES.md#10-organisation-des-écrans-inspirée-de-github) pour le responsable et le reviewer, et un écran très simple pour le contributeur.
- Un style professionnel, à l'identité africaine, et des fonctionnalités propres à ORQELYA.
- Les règles métier des issues #3 à #11, dans la [spécification du domaine](../02-domain/DOMAIN_SPECIFICATION.md).
- Pour le prototype, pas de stockage durable des voix : le son est effacé une heure après la décision, ou après 7 jours sans revue. Les règles de conservation du MVP sont dans [#51](https://github.com/digitaleflex/ORQELYA/issues/51).
- Une somme déjà acceptée reste due après un retrait de l'accord ([#45](https://github.com/digitaleflex/ORQELYA/issues/45)).
- L'administrateur de la plateforme est un rôle distinct du responsable, dès le MVP ([#77](https://github.com/digitaleflex/ORQELYA/issues/77)).
- Les [choix techniques](../03-architecture/DECISIONS_TECHNIQUES.md) sont approuvés par le responsable principal de la maintenance ([#18](https://github.com/digitaleflex/ORQELYA/issues/18)).

### Appliqué dans le prototype, mais à confirmer

Ces points sont suivis dans l'issue [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

| Hypothèse | Qui doit confirmer |
|---|---|
| Le modèle d'accord proposé aux contributeurs (usages : recherche, entraînement de modèles, publication, usage commercial ; 18 ans au MVP) | Un juriste ([#23](https://github.com/digitaleflex/ORQELYA/issues/23), [#52](https://github.com/digitaleflex/ORQELYA/issues/52)) |

### Hors périmètre pour l'instant

Paiement réel, intelligence artificielle, marketplace, plusieurs langues d'interface, et les autres familles de ressources (modèles, logiciels, recherche).

## Les quatre jalons

On passe au jalon suivant quand sa condition est remplie, et non à une date. Le jalon 2 peut avancer pendant les essais du jalon 1, mais un problème qui bloque un testeur passe avant.

| Jalon | Résultat attendu | Condition pour passer au suivant |
|---|---|---|
| **1. Prototype en ligne** | Les collaborateurs essaient le parcours sur leur téléphone et donnent leur avis | Le parcours est validé par les testeurs |
| **2. Moteur solide et sécurisé** | Le moteur suit les règles métier de base, les comptes sont protégés, et les écrans de travail sont clairs | Les issues P0 du jalon sont fermées |
| **3. Serveur dédié** | ORQELYA tourne sur son propre serveur, avec des voix conservées et restaurables | Une restauration complète a réussi |
| **4. MVP Data complet** | Datasets avec leur origine, droits vérifiés, versions figées et livrables | Les [critères du MVP](../02-domain/DOMAIN_SPECIFICATION.md#10-critères-dacceptation-du-mvp-data) sont remplis |

### Avant d'enregistrer de vraies voix

Le prototype sert à des essais avec des données fictives ou des testeurs informés. Une vraie collecte demande que les issues citées sous « Première vraie collecte » dans [#43](https://github.com/digitaleflex/ORQELYA/issues/43) soient fermées. Les phrases à lire doivent aussi être relues par un locuteur.

## L'ordre des issues

**L'ordre du travail est dans l'issue [#43](https://github.com/digitaleflex/ORQELYA/issues/43), et nulle part ailleurs.** Elle dit ce qui peut avancer en même temps et ce qui attend. L'état de chaque issue est dans [les jalons GitHub](https://github.com/digitaleflex/ORQELYA/milestones). P0 est indispensable au jalon, P1 est important, P2 peut attendre.

Le travail suit deux pistes, qui se gênent peu :

1. **Moteur :** paiements et recours justes ([#44](https://github.com/digitaleflex/ORQELYA/issues/44), [#45](https://github.com/digitaleflex/ORQELYA/issues/45), [#46](https://github.com/digitaleflex/ORQELYA/issues/46), [#47](https://github.com/digitaleflex/ORQELYA/issues/47), [#48](https://github.com/digitaleflex/ORQELYA/issues/48)), découpage de l'API ([#49](https://github.com/digitaleflex/ORQELYA/issues/49)), puis consentement, conservation et datasets.
2. **Écrans :** rangement des pages ([#56](https://github.com/digitaleflex/ORQELYA/issues/56)), style ([#57](https://github.com/digitaleflex/ORQELYA/issues/57)), puis les écrans du reviewer et du responsable ([#58](https://github.com/digitaleflex/ORQELYA/issues/58), [#59](https://github.com/digitaleflex/ORQELYA/issues/59), [#60](https://github.com/digitaleflex/ORQELYA/issues/60), [#61](https://github.com/digitaleflex/ORQELYA/issues/61), [#62](https://github.com/digitaleflex/ORQELYA/issues/62)).

Un problème qui bloque un testeur passe avant ces deux pistes.

## Prendre une issue

1. Lisez le guide commun [#43](https://github.com/digitaleflex/ORQELYA/issues/43). Choisissez la première issue libre dont les dépendances sont fermées, puis assignez-la-vous.
2. Lisez la section de la spécification qu'elle cite, puis la [page du moteur](../03-architecture/MOTEUR.md).
3. Créez une branche à partir de `master`, pour cette seule issue.
4. Écrivez le test de la règle avant ou avec le code. Vérifiez les droits sur le serveur, jamais seulement à l'écran.
5. Ouvrez une pull request avec `Closes #numéro`.

**Une issue est terminée quand :**

- chaque critère d'acceptation est rempli ;
- les tests passent sur GitHub ;
- la documentation touchée est à jour ;
- une personne a relu le code, même s'il a été écrit avec une IA ;
- aucune donnée personnelle, aucun secret et aucun vrai enregistrement n'est dans le dépôt.

Une question de fond se pose dans l'issue avant de coder. La réponse est ensuite ajoutée ici ou dans la spécification.
