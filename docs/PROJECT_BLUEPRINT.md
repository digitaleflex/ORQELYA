# ORQELYA — Blueprint fonctionnel du produit

**État :** proposition de socle produit — pré-MVP  
**Orientation :** plateforme collaborative de ressources numériques et scientifiques de confiance  
**Premier cap :** ORQELYA Data

## 1. Structure produit : socle commun et verticales spécialisées

ORQELYA porte une ambition de plateforme, mais son premier produit reste centré sur les données.

### 1.1 Capacités collaboratives communes
- Identité, organisations, workspaces, memberships, rôles et permissions.
- Soumissions, propositions de modification et révisions immuables.
- Affectations de revue, commentaires, décisions et recours.
- Exécutions de validation, preuves et règles versionnées.
- Versionnement, historique des publications et audit.
- Droits, autorisations d'accès et distribution contrôlée.

Le premier MVP n'implémente que le sous-ensemble nécessaire au workflow Data. Il ne doit pas chercher à livrer un moteur universel.

### 1.2 Domaines spécialisés

| Domaine | Ressources | Validation spécialisée | Ordre |
|---|---|---|---|
| Data Operations | Texte, audio, image, vidéo, datasets structurés | Campagnes, annotation, provenance, droits, revue qualité, rémunération, releases | **MVP 1** |
| Modèles IA | Modèles pré-entraînés et adaptés | Métadonnées modèle, benchmarks reproductibles, sécurité et licences | Ultérieur |
| Actifs logiciels | Bibliothèques, packages, frameworks | Build, tests, dépendances, sécurité, compatibilité et licences | Ultérieur |
| Architectures techniques | Conceptions de systèmes et propositions d'ingénierie | Revue de conception, menaces, coûts et fiabilité | Ultérieur |
| Productions scientifiques | Articles et artefacts de recherche | Contrôle éditorial, méthodologie, citations, peer review et éthique | Ultérieur |

Un mécanisme commun de proposition et de revue n'implique pas des critères d'acceptation ou qualifications de reviewers identiques pour tous les types de ressources.

## 2. Acteurs du produit

### 2.1 Administrateur de plateforme
Gère la configuration globale, les contrôles de sécurité et les opérations privilégiées.

### 2.2 Workspace Owner
Gère les membres, les rôles du workspace et les ressources dont le workspace est responsable.

### 2.3 Commanditaire / Client
Exprime un besoin, finance une campagne et reçoit uniquement les droits d'utilisation explicitement accordés par l'accord applicable.

### 2.4 Gestionnaire de campagne
Configure une campagne Data, ses tâches, budgets, contributeurs, critères d'acceptation et opérations.

### 2.5 Contributeur
Soumet des données originales, annotations, corrections ou enregistrements enrichis. Il peut être différent de la personne concernée par les données.

### 2.6 Reviewer
Examine les résultats automatiques et les preuves, puis prend la décision finale lorsqu'il y est habilité. Un reviewer ne peut pas approuver sa propre contribution.

### 2.7 Dataset Manager
Administre les métadonnées, versions et publications du dataset au nom du workspace responsable.

### 2.8 Consommateur / Destinataire
Accède à un dataset publié selon sa licence, sa finalité et les restrictions associées.

## 3. Premier domaine : ORQELYA Data

### 3.1 Gestion des campagnes
- Création par ORQELYA ou un commanditaire externe autorisé.
- Workspace responsable obligatoire pour chaque campagne.
- Séparation des rôles d'initiateur, créateur, commanditaire, gestionnaire et reviewer.
- Brief : objectif, modalité, langues, zone cible, volume, échéance, usage prévu et destinataire.
- Tâches avec consignes, unités de travail, critères d'éligibilité et affectation des reviewers.
- Budget, conditions de rémunération, critères d'acceptation et délais de revue.
- Exigences de droits, base juridique, consentement, conservation et distribution.
- États : brouillon, configurée, ouverte, suspendue, terminée, annulée et archivée.

### 3.2 Contribution et proposition de modification
Le workflow Data s'inspire des Pull Requests sans exiger une véritable Pull Request Git.

- Une contribution est une enveloppe de soumission et peut contenir plusieurs éléments individuellement traçables.
- Chaque élément est relié à la tâche qu'il doit satisfaire.
- Les révisions de la soumission et de ses éléments sont immuables.
- Les références de fichiers, empreintes, métadonnées, provenance, auteur, dates et versions de règles sont conservées.
- Les décisions de revue référencent la révision exacte examinée.
- Une acceptation partielle est possible lorsqu'une soumission contient plusieurs éléments.
- Un fichier n'est pas automatiquement équivalent à une unité de travail ou à une somme due.

### 3.3 Collecte et annotation
- Workflows configurables pour texte, audio, images, vidéo et données structurées.
- Instructions, exemples, métadonnées obligatoires et règles d'acceptation propres à la campagne.
- Types de tâches : collecte, transcription, classification, segmentation, étiquetage et correction.
- Assets binaires stockés hors de la base relationnelle ; métadonnées et références conservées dans l'application.
- Parcours contributeur adaptés au mobile.
- Collecte hors ligne uniquement si le pilote retenu la nécessite.

### 3.4 Revue et qualité
- Contrôles automatiques : format, taille, durée, résolution, schéma, champs obligatoires, corruption et candidats doublons.
- Revue humaine selon des grilles propres aux campagnes.
- Habilitation et affectation des reviewers, commentaires et décisions motivées.
- Décisions : accepter, rejeter ou demander une correction.
- Échantillonnage, double revue, calibration et arbitrage facultatifs selon la catégorie.
- Contrôle des conflits d'intérêts.
- Règles de validation versionnées et résultats conservés.

Les contrôles automatiques fournissent des preuves ; un reviewer humain habilité prend la décision finale.

### 3.5 Droits, consentement et provenance
- Séparer le contributeur de la personne concernée par les données.
- Enregistrer la provenance au niveau nécessaire pour relier chaque enregistrement à sa contribution, révision, élément et ressource source.
- Conserver les preuves de consentement lorsque le consentement constitue la base juridique applicable.
- Représenter les autres bases juridiques et licences sources pertinentes.
- Attacher droits et restrictions aux sources et enregistrements ; évaluer les restrictions lors de la composition des versions et publications.
- Bloquer l'intégration ou la distribution lorsque les droits sont absents, incompatibles, expirés ou insuffisants.
- Définir les procédures de correction, retrait, conservation et takedown.

Un workspace administre un dataset, mais n'acquiert pas automatiquement la propriété de toutes les données qu'il contient. Le financement d'une campagne ne transfère pas automatiquement les droits au commanditaire.

### 3.6 Rémunération et lots de paiement
- Une somme due est créée uniquement pour un travail accepté et éligible selon les règles publiées de la campagne.
- Elle conserve montant, devise, base de calcul, bénéficiaire et version du barème.
- Les sommes dues éligibles sont regroupées en lots.
- Les éléments de lot, tentatives de paiement, confirmations de règlement et rapprochements sont distincts.
- Les nouvelles tentatives doivent être idempotentes pour éviter les doubles règlements.
- L'exécution peut être manuelle ou assistée par un prestataire au départ ; les intégrations automatisées nécessitent une décision séparée.

### 3.7 Registre et versionnement des datasets
- Métadonnées : titre, finalité, modalité, langues, schéma, couverture, limites, rapport qualité et workspace responsable.
- Un dataset peut agréger des enregistrements éligibles de plusieurs campagnes ; une campagne peut alimenter plusieurs datasets.
- Chaque enregistrement conserve sa provenance vers la révision et l'élément/asset source exacts.
- Les droits et restrictions sont vérifiés avant intégration.
- Une version fige l'ensemble exact des enregistrements et ses métadonnées de construction.
- Les versions publiées sont immuables et accompagnées de notes de version.

### 3.8 Distribution et accès
- Livraison privée aux destinataires autorisés.
- Accès sous licence avec conditions, finalités, durée et restrictions explicites.
- Publication ouverte uniquement après vérification des droits, de la confidentialité et du financement.
- Exports associés à une version, autorisations d'accès, révocation et audit de livraison.
- API et catalogue élargi réservés aux phases ultérieures.

### 3.9 Administration et audit
- Administration des utilisateurs, workspaces, campagnes, reviewers et permissions.
- Modération et signalement des abus.
- Journal d'audit des actions sensibles et accès aux données.
- Reporting des campagnes, de la qualité, des coûts et des paiements.

## 4. Modèle collaboratif commun : partagé ou spécifique

| Capacité | Concept commun | Implémentation spécifique Data |
|---|---|---|
| Contribution | Soumission, proposition de modification, révisions, historique | Éléments de contribution, assets, liens vers les tâches |
| Revue | Affectation, reviewer, commentaires, décision, recours | Grille qualité Data, double annotation, calibration |
| Validation | Exécution, résultat, preuve, version de règle | Contrôles de fichiers, schéma, doublons, métadonnées |
| Versionnement | Version approuvée immuable et historique | Snapshots d'enregistrements, manifestes, documentation |
| Gouvernance | Acteur, permission, droits et audit | Consentement, personne concernée, provenance, conservation |
| Rémunération | Capacité optionnelle | Sommes dues et lots pour les campagnes Data éligibles |

Ne construisons pas l'abstraction générique au-delà des besoins du MVP Data. Lorsqu'un deuxième domaine sera choisi, comparons son workflow réel à celui de Data et extrayons uniquement les capacités communes démontrées.

## 5. Domaines futurs — hors MVP 1

### ORQELYA AI
Registre de modèles, model cards, profils d'évaluation, benchmarks reproductibles, preuves d'évaluation et contrôle des licences/sécurité. Une release de modèle nécessite des benchmarks propres à ce type de ressource.

### ORQELYA Software
Propositions de bibliothèques, packages et frameworks ; intégration avec des dépôts sources existants ; build, tests, dépendances, sécurité, compatibilité, licences, revue humaine et releases. Cela n'implique pas de construire un hébergement Git.

### ORQELYA Architecture
Propositions d'architecture, contraintes, hypothèses, revue de sécurité, fiabilité, scalabilité, coûts et validation par scénarios.

### ORQELYA Research
Soumission et révision de manuscrits, contrôle éditorial, peer review spécialisé, méthodologie, citations, éthique, intégrité scientifique et historique de correction.

Ces domaines nécessitent une découverte, une gouvernance spécialisée et une approbation séparées. Ils ne constituent pas des engagements fonctionnels du MVP.

## 6. MVP 1 : périmètre et exclusions

### Le MVP doit démontrer
1. ORQELYA ou un commanditaire autorisé peut initier une campagne Data avec un workspace responsable.
2. La campagne définit tâches, unités de travail, budget, règles et conditions de droits.
3. Un contributeur soumet des éléments et révisions traçables.
4. Les contrôles automatiques conservent leurs résultats.
5. Un reviewer habilité prend une décision motivée sur la révision exacte.
6. Le travail accepté et éligible génère une seule somme due.
7. Les sommes dues sont regroupées et rapprochées sans double règlement.
8. Plusieurs campagnes alimentent un dataset gouverné.
9. Chaque enregistrement est traçable jusqu'à ses sources et restrictions.
10. Une version fige un ensemble reproductible d'enregistrements et peut être publiée de manière contrôlée.

### Hors périmètre explicite
- Registre de modèles IA, entraînement, inférence hébergée et orchestration GPU.
- Registre de packages logiciels ou hébergement Git.
- Produit de revue d'architectures techniques.
- Produit de publication et de peer review scientifique.
- Marketplace publique et paiement en libre-service.
- Moteur universel de plugins.
- Microservices et infrastructure distribuée multi-région.
- Approbation juridique automatisée ou garantie d'anonymisation.

### Projet pilote candidat
Un dataset vocal multilingue avec collecte et transcription encadrées est un candidat, car il permet de tester collecte, revue qualité, provenance, droits, rémunération, versionnement et livraison. Le dataset exact, les langues, le client/financeur, le protocole, la base juridique, le volume, le budget et l'économie restent à valider.

## 7. Exigences non fonctionnelles

- Sécurité : autorisations côté serveur, isolation des workspaces, moindre privilège et accès sécurisé aux fichiers.
- Confidentialité : minimisation des données, conservation maîtrisée, preuves de base juridique, retrait et demandes de droits.
- Intégrité : révisions et publications immuables, opérations financières idempotentes, empreintes et manifestes reproductibles.
- Fiabilité : traitement asynchrone des fichiers, reprises sûres et workflows observables.
- Interopérabilité : exports documentés et métadonnées stables.
- Auditabilité : acteur, action, ressource, date, décision et références de preuve.
- Ergonomie : parcours contributeur mobile-first et interfaces de revue claires.

## 8. Orientation architecturale

Commencer par un monolithe modulaire. Implémenter la verticale Data de bout en bout et conserver ses règles de campagnes, collecte, rémunération, datasets et droits dans les modules spécialisés.

Réutiliser les concepts d'identité, permissions workspace, historique, revue, versionnement, audit et accès uniquement lorsque leur sémantique est réellement commune. Ne pas construire de moteur universel de ressources ni de modules futurs avant validation d'un deuxième domaine.

## 9. Feuille de route

Les phases détaillées et jalons de décision sont décrits dans [RESOURCE_EXPANSION_ROADMAP.md](RESOURCE_EXPANSION_ROADMAP.md).

- Phase 0 — Alignement et validation du pilote.
- Phase 1 — MVP ORQELYA Data.
- Phase 1.5 — Consolidation opérationnelle et répétabilité.
- Phase 2 — Découverte et pilote d'une seule verticale supplémentaire.
- Phase 3 — Autres domaines spécialisés.
- Phase 4 — Écosystème, catalogue, API et marketplace lorsque cela est justifié.

## 10. Gouvernance

Le dépôt identifie Fructueux (@FructueuxJefferson) comme Founder & Lead Maintainer et Eurin HASH (@digitaleflex) comme Collaborator & Technical Contributor.

Le Lead Maintainer valide le périmètre produit canonique et les fusions. Les propositions stratégiques et architecturales passent par revue avant de devenir des références officielles.

## 11. Décisions ouvertes avant le développement

- Premier client, commanditaire ou partenaire financier.
- Dataset pilote exact, modalité, langues, volume et usage prévu.
- Unité de contribution, validation, intégration au dataset et rémunération.
- Base juridique, consentement et documentation des droits du pilote.
- Affectation des reviewers, conflits d'intérêts, recours et grille qualité.
- Processus d'exécution et fréquence des lots de paiement.
- Politique de conservation, retrait, correction et takedown.
- Framework, base de données, ORM, stockage, tâches de fond, déploiement et contrôles de sécurité approuvés.

Ne pas générer le schéma physique ni le scaffolding applicatif avant validation des décisions métier bloquantes et des ADR.
