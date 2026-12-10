# ORQELYA — Feuille de route produit et plan d'expansion des ressources

**Version :** 1.0 — proposition soumise à la revue du Lead Maintainer  
**État :** pré-MVP  
**Premier cap produit :** ORQELYA Data  
**Principe :** une verticale de ressources validée à la fois

## 1. Objectif et étoile polaire produit

ORQELYA vise à transformer des contributions et modifications proposées en ressources numériques ou scientifiques fiables, examinées, versionnées et réutilisables.

Le mécanisme commun est :

**Proposer → Réviser → Contrôler → Examiner → Décider → Versionner → Publier → Découvrir/Utiliser.**

Cela n'impose pas les mêmes tests, reviewers, droits ou règles de publication à toutes les ressources. La feuille de route sépare les capacités collaboratives communes des domaines spécialisés.

Cette feuille de route est une proposition. Le Founder & Lead Maintainer valide le périmètre canonique et tout changement de cap.

## 2. Vue d'ensemble

| Phase | Axe produit | Résultat attendu | Jalon de décision |
|---|---|---|---|
| 0 | Alignement et validation du pilote | Premier cap confirmé, pilote Data délimité, questions métier bloquantes résolues | Le Lead Maintainer confirme périmètre et faisabilité |
| 1 | MVP ORQELYA Data | Workflow complet et auditable de production de données | Pilote accepté par un partenaire ou commanditaire réel |
| 1.5 | Consolidation opérationnelle | Campagnes répétables, qualité et économie unitaire mesurées | Workflow Data répétable |
| 2 | Une verticale supplémentaire | Pilote limité d'une famille sélectionnée | Demande et validation spécialisée démontrées |
| 3 | Autres verticales | Extension progressive à d'autres familles | Chaque verticale passe ses propres contrôles |
| 4 | Couche écosystème | Catalogue, API, intégrations et marketplace éventuelle | Plusieurs verticales démontrent un usage réel |

Aucune date calendaire n'est fixée à ce stade. Le calendrier dépend de la capacité de l'équipe, du financement, du périmètre et des priorités du Lead Maintainer.

## 3. Phase 0 — Alignement et validation du pilote

**Objectif :** décider précisément ce que le premier produit doit démontrer avant de construire.

### Chantiers
1. Confirmer le cadrage de plateforme et le cap Data-first.
2. Confirmer le responsable produit et le processus de décision.
3. Sélectionner un cas d'usage concret de dataset et son consommateur.
4. Identifier un client, commanditaire, financement ou partenaire pilote engagé.
5. Définir modalité, langues, source, volume cible, usage prévu et exclusions.
6. Définir unités de contribution, consignes, critères d'acceptation, grille qualité et rôles des reviewers.
7. Définir base juridique, consentement lorsqu'il est requis, chaîne des droits, conservation et distribution.
8. Valider budget, rémunération, coût de revue, processus de paiement et économie unitaire.
9. Résoudre les questions métier bloquantes avant le schéma physique et le scaffolding.
10. Approuver le backlog initial et les ADR techniques.

### Critères de sortie
- [ ] Le Lead Maintainer confirme le premier cap produit.
- [ ] Un brief de pilote est approuvé.
- [ ] Un client, commanditaire ou chemin de financement crédible est identifié.
- [ ] Les droits, la collecte et les exigences de confidentialité sont documentés.
- [ ] Les unités de contribution et de rémunération sont définies.
- [ ] Les critères qualité et de revue sont testables.
- [ ] Les critères d'acceptation du MVP sont approuvés.
- [ ] Les questions bloquantes du modèle conceptuel sont résolues ou explicitement reportées.

Ne pas lancer de collecte à grande échelle ni de développement applicatif avant clarification des décisions critiques du pilote, des droits et des workflows.

## 4. Phase 1 — MVP ORQELYA Data

**Objectif :** démontrer un cycle complet de production de données.

### Capacités incluses
- Identité, memberships de workspace et permissions contextualisées.
- Campagnes initiées par ORQELYA ou un commanditaire externe autorisé, avec workspace responsable.
- Tâches, consignes, éligibilité, budgets, tarifs, échéances et règles d'acceptation.
- Enveloppes de contribution, éléments, références de fichiers, métadonnées et révisions immuables.
- Contrôles automatiques de fichiers, schémas et métadonnées.
- Affectation des reviewers, preuves de revue, décisions motivées et historique.
- Provenance de chaque DatasetRecord vers la contribution, la révision et l'élément source exacts.
- Distinction de la personne concernée et preuves de consentement/base juridique lorsque requis.
- Droits et restrictions vérifiés avant intégration et publication.
- Registre des sommes dues et suivi des lots ; l'exécution initiale peut être manuelle.
- Registre des datasets, composition multi-campagnes, snapshots, manifestes de version et notes de publication.
- Livraison privée ou sous licence contrôlée ; publication ouverte uniquement lorsque les droits le permettent.

### Jalon d'acceptation
Le MVP est prêt pour le pilote lorsque :
1. une campagne peut être configurée et ouverte selon des règles explicites ;
2. un contributeur peut soumettre une contribution multi-éléments et suivre son statut ;
3. les contrôles automatiques conservent leurs résultats pour la révision exacte ;
4. un reviewer habilité peut décider sans approuver sa propre contribution ;
5. seul le travail accepté et éligible crée une somme due ;
6. les lots peuvent être rapprochés sans double règlement ;
7. plusieurs campagnes alimentent un dataset avec provenance au niveau de l'enregistrement ;
8. une version fige un ensemble reproductible d'enregistrements ;
9. les contrôles bloquent les enregistrements dont les droits sont insuffisants ;
10. un partenaire reçoit et peut utiliser le dataset selon les conditions documentées.

### Exclusions
Aucun registre de modèles IA, entraînement, inférence hébergée, orchestration GPU, registre de packages logiciels, hébergement Git, produit de revue d'architecture, produit de peer review scientifique, marketplace publique ou moteur universel de plugins.

## 5. Phase 1.5 — Consolidation opérationnelle et répétabilité

**Objectif :** prouver que le workflow est fiable au-delà d'une seule démonstration.

Travaux possibles :
- modèles de campagnes et guides opérationnels réutilisables ;
- nouvelles modalités Data uniquement lorsque l'organisation est prête ;
- calibration des reviewers, échantillonnage, double revue et gestion des litiges ;
- support des contributeurs, surveillance de fraude et examen des anomalies ;
- reporting des coûts, qualité, productivité et marges ;
- rapprochement des lots et gestion des exceptions ;
- workflows de correction, retrait, conservation et takedown ;
- procédures documentées d'onboarding client et de livraison ;
- sauvegardes, observabilité, revue sécurité et gestion des incidents.

### Critères de sortie
- Plus d'une campagne est terminée avec le même processus.
- Le coût par unité acceptée et l'effort de revue sont mesurés.
- La complétude de la provenance et des droits est mesurable.
- Les exceptions de paiement sont traitées de manière sûre.
- Au moins un client ou commanditaire souhaite renouveler ou élargir la collaboration.
- Le Lead Maintainer confirme la préparation à l'exploration d'une deuxième verticale.

## 6. Phase 2 — Sélection et pilote d'une verticale supplémentaire

**Objectif :** vérifier si le modèle collaboratif se généralise à une autre famille de ressources.

Ne développez pas toutes les verticales en parallèle. Sélectionnez un seul candidat selon :
- un problème utilisateur et une audience identifiés ;
- un commanditaire, client ou groupe communautaire engagé ;
- des reviewers spécialistes ou une capacité d'évaluation ;
- un processus clair de preuve et d'acceptation ;
- des contraintes de droits, licences et sécurité comprises ;
- un pilote limité qui ne détourne pas l'effort du produit Data.

### Candidat A — ORQELYA AI
Registre de modèles, versions d'artefacts, model cards, benchmarks reproductibles, preuves d'évaluation et revue des licences/sécurité.

### Candidat B — ORQELYA Software
Propositions de bibliothèques, packages et frameworks ; intégration aux dépôts existants ; build, tests, dépendances, sécurité, compatibilité, licences, revue de code et releases.

### Candidat C — ORQELYA Architecture
Propositions d'architecture, diagrammes, contraintes, revue des menaces/coûts/fiabilité et validation par scénarios.

### Candidat D — ORQELYA Research
Soumission et révision de manuscrits, contrôle éditorial, peer review spécialisé, méthodologie, citations, éthique et historique de correction.

### Critères de sortie
- La verticale retenue termine un pilote avec ses propres règles d'acceptation.
- Les capacités réutilisables depuis Data sont identifiées sur preuves, pas par hypothèse.
- Les composants spécifiques restent isolés.
- Le Lead Maintainer approuve l'intégration éventuelle de la verticale au produit.

## 7. Phase 3 — Autres domaines spécialisés

Ajouter d'autres familles une par une, selon la demande et la capacité de l'équipe.

Pour chaque verticale :
1. valider l'utilisateur cible et son problème ;
2. spécifier le cycle de vie de la ressource ;
3. définir validations spécialisées et qualifications des reviewers ;
4. définir licences, droits, sécurité et distribution ;
5. concevoir un pilote limité ;
6. réutiliser uniquement les capacités collaboratives prouvées ;
7. mesurer adoption et coût opérationnel avant extension.

## 8. Phase 4 — Couche écosystème

Uniquement lorsque plusieurs verticales démontrent un usage réel, envisager :
- catalogue et découverte inter-domaines ;
- recherche, collections et recommandations ;
- profils publics et historique des contributions ;
- API documentées et intégrations partenaires ;
- gestion des ressources au niveau organisation ;
- marketplace et workflows de licence ;
- analytique avancée et reporting d'usage ;
- interopérabilité avec des dépôts externes.

Une marketplace est une couche ultérieure de distribution et de modèle économique, pas un prérequis du premier MVP.

## 9. Capacités partagées et responsabilités propres aux verticales

| Capacité | Potentiellement partagée | Reste spécifique |
|---|---|---|
| Identité et accès | User, membership, rôles, permissions | Éligibilité métier |
| Historique de contribution | Soumission, révision, commentaires, audit | Schéma des éléments et différences de ressource |
| Orchestration des revues | Affectation, reviewer, décision | Grilles, expertise, quorum |
| Orchestration de validation | Exécution, résultat, preuve, version de règle | Contrôles Data, benchmarks modèles, tests logiciels, revue scientifique |
| Versionnement | Version immuable et référence de publication | Manifeste dataset, artefact modèle, package ou article |
| Droits et accès | Autorisation, restriction, décision et audit | Consentement Data, licences logicielles/modèles, politique éditoriale |
| Rémunération | Service optionnel | Barèmes Data ; d'autres domaines peuvent être non rémunérés |

Ne pas imposer à chaque verticale les mêmes campagnes, la même rémunération ou la même sémantique de publication.

## 10. Indicateurs

**MVP Data :** délai de lancement, réalisation et acceptation des contributions, délai et accord des reviewers, taux de correction, coût par unité acceptée, délai de règlement, taux d'échec, complétude provenance/droits, acceptation de livraison et intention de renouvellement.

**Expansion :** nombre de verticales avec pilotes validés, réutilisation de capacités communes sans contournements, coût de lancement d'une deuxième verticale, qualité des revues spécialisées et défauts de publication.

## 11. Gouvernance et actions immédiates

- Le Founder & Lead Maintainer approuve le périmètre stratégique, les jalons et les changements canoniques de la feuille de route.
- Les collaborateurs proposent les changements par issues et Pull Requests.
- Une nouvelle verticale nécessite une décision explicite de découverte et un jalon pilote séparé.
- Une phase n'est pas un engagement de livraison tant que capacité, responsable, financement et critères de sortie ne sont pas acceptés.
- La feuille de route évolue à partir des preuves issues des pilotes, pas de l'enthousiasme seul.

Actions immédiates :
1. Confirmer le cap Data-first et le cadrage de plateforme avec le Lead Maintainer.
2. S'accorder sur le premier problème pilote et son consommateur cible.
3. Résoudre les issues Data P0 : unités de travail, provenance par enregistrement, distinction de la personne concernée, lots de paiement et restrictions de droits.
4. Finaliser le modèle conceptuel Data et les critères d'acceptation du MVP.
5. Approuver les ADR techniques avant le scaffolding.
