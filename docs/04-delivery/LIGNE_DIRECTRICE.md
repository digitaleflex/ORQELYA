# Ligne directrice du développement

**Mise à jour :** 31 décembre 2026

Ce document dit ce que nous construisons, dans quel ordre, et comment prendre une issue. Il complète la [feuille de route](../RESOURCE_EXPANSION_ROADMAP.md), qui reste la référence pour la vision à long terme.

## L'objectif

Mettre en ligne un prototype qui fonctionne, le faire essayer par les collaborateurs, puis améliorer le produit d'après leurs avis. L'infrastructure définitive vient après cette validation.

Le prototype couvre un seul parcours, la collecte de voix en fon :

**campagne → accord → enregistrement → revue → somme due → export**

## Ce qui est décidé et ce qui ne l'est pas

### Décidé

Priorités données par Giovany le 31 décembre 2026, et décisions métier déjà acceptées dans le dépôt.

- Un seul parcours pour commencer : la voix, en fon.
- D'abord la maquette de toutes les pages et les comptes, puis un premier moteur solide et sécurisé.
- Première mise en ligne sur EFLEX, à l'adresse `orqelya.eflex.app`.
- Pas de stockage durable des voix pour l'instant.
- Migration vers un serveur réservé à ORQELYA après la validation du prototype.
- Les règles métier des issues #3 à #11, dans la [spécification du domaine](../02-domain/DOMAIN_SPECIFICATION.md).

### Appliqué dans le prototype, mais à confirmer

Ces points sont suivis dans l'issue [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

| Hypothèse | Qui doit confirmer |
|---|---|
| Le son est effacé une heure après la décision, ou après 7 jours sans revue | Giovany |
| Une somme déjà acceptée reste due après le retrait de l'accord | Giovany, puis un juriste |
| Le style de la maquette : ondes de voix, cobalt, mangue, soleil et hibiscus | Giovany |
| Les [choix techniques](../03-architecture/DECISIONS_TECHNIQUES.md) | Le responsable principal de la maintenance |
| Le modèle d'accord proposé aux contributeurs | Un juriste |

### Hors périmètre pour l'instant

Paiement réel, intelligence artificielle, marketplace, plusieurs langues d'interface, et les autres familles de ressources (modèles, logiciels, recherche).

## Les quatre jalons

On passe au jalon suivant quand sa condition est remplie, et non à une date. Le jalon 2 peut avancer pendant les essais du jalon 1, mais un problème qui bloque un testeur passe avant.

| Jalon | Résultat attendu | Condition pour passer au suivant |
|---|---|---|
| **1. Prototype en ligne** | Les collaborateurs essaient le parcours sur leur téléphone et donnent leur avis | Le parcours est validé par les testeurs |
| **2. Moteur solide et sécurisé** | Le moteur suit les règles métier de base, et les comptes sont protégés | Les issues P0 du jalon sont fermées |
| **3. Serveur dédié** | ORQELYA tourne sur son propre serveur, avec des voix conservées et restaurables | Une restauration complète a réussi |
| **4. MVP Data complet** | Espaces séparés, recours, paiements par lots, datasets et versions livrables | Les [critères du MVP](../02-domain/DOMAIN_SPECIFICATION.md#10-critères-dacceptation-du-mvp-data) sont remplis |

### Avant d'enregistrer de vraies voix

Le prototype sert à des essais avec des données fictives ou des testeurs informés. Une vraie collecte demande que ces issues soient fermées : [#18](https://github.com/digitaleflex/ORQELYA/issues/18) (règles et juriste), [#23](https://github.com/digitaleflex/ORQELYA/issues/23) (personne concernée et consentement), [#24](https://github.com/digitaleflex/ORQELYA/issues/24) (traces), [#26](https://github.com/digitaleflex/ORQELYA/issues/26) (sécurité) et [#30](https://github.com/digitaleflex/ORQELYA/issues/30) (conservation et sauvegarde). Les phrases à lire doivent aussi être relues par un locuteur.

## Les issues, dans l'ordre

L'état à jour est dans [les jalons GitHub](https://github.com/digitaleflex/ORQELYA/milestones). P0 est indispensable au jalon, P1 est important, P2 peut attendre.

### Jalon 1. Prototype en ligne et premiers retours

| Issue | Priorité | Sujet | Attend |
|---|---|---|---|
| [#15](https://github.com/digitaleflex/ORQELYA/issues/15) | P0 | Mettre le prototype en ligne sur EFLEX | PR #14 |
| [#16](https://github.com/digitaleflex/ORQELYA/issues/16) | P0 | Essayer le parcours sur de vrais téléphones et corriger | #15 |
| [#17](https://github.com/digitaleflex/ORQELYA/issues/17) | P1 | Permettre aux testeurs d'envoyer un avis depuis l'application | - |
| [#18](https://github.com/digitaleflex/ORQELYA/issues/18) | P0 | Confirmer les règles laissées en hypothèse dans le prototype | - |

### Jalon 2. Moteur solide et sécurisé

| Issue | Priorité | Sujet | Attend |
|---|---|---|---|
| [#19](https://github.com/digitaleflex/ORQELYA/issues/19) | P0 | Ajouter les révisions et la demande de correction | PR #14 |
| [#20](https://github.com/digitaleflex/ORQELYA/issues/20) | P0 | Ouvrir, mettre en pause et terminer une campagne | - |
| [#21](https://github.com/digitaleflex/ORQELYA/issues/21) | P0 | Versionner les phrases, le prix et l'accord d'une campagne | #20 |
| [#22](https://github.com/digitaleflex/ORQELYA/issues/22) | P0 | Affecter les reviewers et exclure le responsable de la campagne | #19 |
| [#23](https://github.com/digitaleflex/ORQELYA/issues/23) | P0 | Séparer la personne concernée du compte contributeur | #19 #18 |
| [#24](https://github.com/digitaleflex/ORQELYA/issues/24) | P0 | Garder une trace des actions sensibles | - |
| [#25](https://github.com/digitaleflex/ORQELYA/issues/25) | P0 | Vérifier l'adresse e-mail et permettre de retrouver son mot de passe | - |
| [#26](https://github.com/digitaleflex/ORQELYA/issues/26) | P0 | Fixer des limites d'usage et relire la sécurité avant l'ouverture au public | - |
| [#27](https://github.com/digitaleflex/ORQELYA/issues/27) | P1 | Contrôler le son sur le serveur | #19 |
| [#28](https://github.com/digitaleflex/ORQELYA/issues/28) | P2 | Servir la police Onest depuis l'application | PR #14 |
| [#29](https://github.com/digitaleflex/ORQELYA/issues/29) | P1 | Mettre la branche anglaise `main` au même niveau que `master` | - |

### Jalon 3. Serveur dédié

| Issue | Priorité | Sujet | Attend |
|---|---|---|---|
| [#30](https://github.com/digitaleflex/ORQELYA/issues/30) | P0 | Conserver les voix et prouver qu'on sait les restaurer | #18 #23 |
| [#31](https://github.com/digitaleflex/ORQELYA/issues/31) | P0 | Passer sur un serveur dédié à ORQELYA | #30 |
| [#32](https://github.com/digitaleflex/ORQELYA/issues/32) | P1 | Être prévenu d'une panne et suivre l'état du service | #31 |

### Jalon 4. MVP Data complet

| Issue | Priorité | Sujet | Attend |
|---|---|---|---|
| [#33](https://github.com/digitaleflex/ORQELYA/issues/33) | P1 | Séparer les espaces, les gestionnaires et les commanditaires | #22 |
| [#34](https://github.com/digitaleflex/ORQELYA/issues/34) | P1 | Ajouter la double revue et les recours | #22 #21 |
| [#35](https://github.com/digitaleflex/ORQELYA/issues/35) | P1 | Regrouper les sommes dues en lots et noter les règlements | #19 #21 #24 |
| [#36](https://github.com/digitaleflex/ORQELYA/issues/36) | P1 | Créer un dataset avec l'origine de chaque enregistrement | #19 #23 #30 |
| [#37](https://github.com/digitaleflex/ORQELYA/issues/37) | P1 | Vérifier les droits d'usage avant tout export | #36 #23 |
| [#38](https://github.com/digitaleflex/ORQELYA/issues/38) | P1 | Figer des versions et les livrer | #36 #37 |

## Prendre une issue

1. Choisissez la première issue libre du jalon en cours, dont les dépendances sont fermées. Assignez-la-vous.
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
