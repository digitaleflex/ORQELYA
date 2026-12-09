# ORQELYA — Blueprint fonctionnel du projet

**État :** socle stratégique et fonctionnel — pré-MVP  
**Orientation produit :** production collaborative de données et Data Operations  
**Marché initial :** Bénin, avec une perspective d'expansion en Afrique de l'Ouest francophone

## 1. Vision stratégique

ORQELYA est conçu comme une infrastructure collaborative de production, de validation, de gouvernance et de distribution de jeux de données. La plateforme connecte trois catégories d'acteurs :

- **Les commanditaires et clients** définissent les besoins en données et financent les campagnes.
- **Les contributeurs** collectent, transcrivent, annotent, corrigent ou enrichissent les données.
- **Les vérificateurs et opérateurs ORQELYA** contrôlent les soumissions, appliquent les critères de qualité et gèrent les publications des datasets.

Le produit transpose aux datasets un processus inspiré des Pull Requests : les contributions sont soumises comme des changements proposés, vérifiées selon des critères explicites, acceptées ou rejetées, puis inscrites dans un historique traçable.

Le résultat attendu n'est pas un simple dépôt de fichiers, mais un système gouverné de production de ressources de données fiables.

## 2. Problématique et opportunité

Les organisations qui développent des systèmes d'IA manquent souvent de jeux de données représentatifs, documentés et légalement exploitables. Le problème est particulièrement visible pour les langues africaines, les contextes locaux et les données multimodales.

Les processus actuels peuvent être dispersés entre tableurs, messageries, espaces de stockage, outils d'annotation et fichiers manuels de paiement. ORQELYA vise à réunir ces opérations dans un processus auditable.

## 3. Acteurs et rôles

### 3.1 Commanditaire / Client
- Définit l'objectif, le périmètre, la population ou la source visée, le format, le volume, le délai et l'usage prévu.
- Finance la campagne ou fournit un financement convenu.
- Examine les jalons convenus et reçoit les droits d'utilisation prévus au contrat.
- Ne devient pas automatiquement propriétaire du dataset du seul fait de son financement.

### 3.2 Contributeur
- Candidate à des tâches éligibles ou reçoit une affectation.
- Accepte les consignes, les conditions de rémunération, les exigences de consentement et l'accord de contribution.
- Soumet des données originales ou des annotations et répond aux demandes de correction.
- Consulte le statut de ses soumissions, les motifs de revue, les contributions acceptées et son historique de paiement.

### 3.3 Vérificateur / Contrôleur qualité
- Examine les soumissions selon les critères propres à la campagne.
- Accepte, rejette ou demande des modifications en indiquant un motif.
- Transmet les cas incertains à l'arbitrage.
- Ne doit pas valider sa propre contribution lorsque la séparation des tâches est requise.

### 3.4 Gestionnaire de campagne / Opérateur ORQELYA
- Configure les campagnes, budgets, règles des tâches, vérificateurs, accès et livraisons.
- Suit la qualité, les signaux de fraude, les coûts et l'avancement.
- Maintient la documentation des datasets et les métadonnées de droits.

### 3.5 Utilisateur du dataset
- Accède au dataset par le canal et sous la licence autorisés.
- Respecte les restrictions d'utilisation et les obligations d'attribution applicables.

## 4. Types de campagnes

1. **Campagnes commanditées :** un client finance une collecte ou une annotation selon un cahier des charges défini.
2. **Campagnes initiées par ORQELYA :** ORQELYA identifie un manque stratégique en données et recherche des subventions, sponsors ou partenaires de recherche.
3. **Campagnes communautaires / Open Data :** une communauté contribue à une ressource partagée destinée à un accès ouvert lorsque les droits et les conditions de financement le permettent.

Chaque campagne doit identifier son origine, sa source de financement, son opérateur, sa finalité, ses destinataires prévus et sa classe de distribution.

## 5. Périmètre fonctionnel

### 5.1 Identity & Workspace
- Comptes utilisateurs et authentification.
- Organisations et espaces de travail.
- Rôles et permissions définis par organisation et par campagne.
- Invitations, statut des membres et événements d'audit.
- Séparation des permissions entre commanditaire, contributeur, vérificateur et opérateur.

### 5.2 Campaign Management
- Création, examen, publication, suspension et clôture des campagnes.
- Cahier des charges : objectif, spécification des données, modalité, langues, zone géographique, volume, délais et usages prévus.
- Budget, tarifs unitaires, source de financement et plafonds de dépenses.
- Éligibilité des contributeurs, attribution des tâches et désignation des vérificateurs.
- Critères d'acceptation publiés, règles de correction, conditions de rémunération et procédure de contestation.
- Paramètres de confidentialité, consentement, droits et distribution propres à la campagne.

### 5.3 Contribution Engine — différenciateur central
- Soumission d'un nouvel élément de données ou d'une modification proposée à un élément existant.
- Dépôt de fichiers ou soumission via formulaire structuré selon le type de tâche.
- Capture des métadonnées : contributeur, horodatage, source, langue, localisation à un niveau de précision approprié, référence de preuve de consentement, provenance et campagne.
- Identifiant immuable de soumission et historique des révisions.
- Cycle de statuts : Brouillon → Soumis → Contrôles automatiques → En revue → Accepté / Rejeté / Modifications demandées → Nouvelle soumission.
- Commentaires des vérificateurs, motifs de décision et historique des recours ou contestations.
- Détection des doublons et contrôles d'intégrité.
- Intégration au dataset uniquement après acceptation.
- Journal d'audit exportable reliant chaque enregistrement du dataset à sa contribution et à sa décision de revue.

Une contribution ne doit jamais écraser silencieusement un enregistrement accepté. Une correction doit créer une nouvelle révision ou un nouvel enregistrement qui remplace le précédent, afin de préserver l'historique des décisions.

### 5.4 Collection & Annotation Studio
- Interfaces configurables pour les tâches textuelles, audio, image, vidéo et données structurées.
- Consignes, exemples, règles de validation et métadonnées obligatoires.
- Types de tâches : transcription, classification, étiquetage, segmentation et autres annotations.
- Sauvegarde automatique et reprise des tâches longues.
- Processus mobile-first ; la collecte hors ligne pourra être évaluée pour les campagnes de terrain.
- Capture du consentement et information des participants lorsque nécessaire.

### 5.5 Review & Quality
- Contrôles automatiques : type et taille de fichier, durée, schéma, champs obligatoires, corruption et candidats doublons.
- Revue humaine à l'aide de grilles propres à chaque campagne.
- Échantillonnage, double annotation, tâches de référence et calibration des vérificateurs.
- Scores qualité et mesure des désaccords lorsque cela est pertinent.
- Escalade et arbitrage des cas contestés ou ambigus.
- Suivi de la charge et des performances des vérificateurs.
- Historique des décisions et codes de motifs.

Les scores qualité doivent aider à examiner et diagnostiquer les données ; ils ne doivent pas devenir un mécanisme opaque ou arbitraire permettant de retenir une rémunération déjà acquise. Les règles de campagne doivent expliquer comment la qualité intervient dans l'acceptation.

### 5.6 Compensation Engine
- Unité de rémunération par défaut : **une contribution acceptée**.
- Publication des tarifs et critères d'acceptation avant le début des tâches.
- Enregistrement du montant dû, de la devise, du statut, des ajustements et de la référence de paiement.
- Statuts possibles : En attente de revue, Acceptée / Payable, Paiement en cours, Payée, Contestée et Annulée avec motif.
- Traitement des paiements idempotent et rapprochement financier.
- Historique consultable par le contributeur et relevé téléchargeable.
- Contrôles anti-fraude, prévention des doubles paiements et gestion des contestations.

Le paiement est déclenché par l'acceptation selon les règles de la campagne. ORQELYA ne doit pas promettre un paiement instantané sans fournisseur de paiement et processus de règlement capables de le garantir. Les obligations fiscales, de vérification d'identité et celles des prestataires de paiement doivent être évaluées dans chaque pays d'activité.

### 5.7 Dataset Registry & Versioning
- Fiche du dataset : titre, description, finalité, modalité, langues, schéma, taille, couverture, limites et rapport qualité.
- Versionnement et notes de publication.
- Traçabilité de chaque enregistrement jusqu'à sa contribution et sa revue.
- Métadonnées de provenance, consentement, droits, conservation et licence.
- Statut du dataset : privé, sous licence, restreint ou ouvert.
- Processus de suppression, correction, retrait et demande de retrait lorsque la loi ou le contrat l'exige.
- Exports reproductibles et sommes de contrôle d'intégrité.

### 5.8 Distribution Engine
- Livraison privée aux clients autorisés.
- Accès sous licence avec conditions explicites, finalités autorisées, durée et restrictions.
- Publication ouverte uniquement après vérification des droits, de la confidentialité, du consentement et du financement.
- Packages téléchargeables et API documentées dans les phases ultérieures.
- Journaux d'accès, limites de débit, révocation et verrouillage sur une version précise.

La cible est une distribution mixte : les datasets privés, sous licence et ouverts peuvent coexister. Chaque dataset et chaque version doivent avoir une classification de distribution explicite.

### 5.9 Administration & Audit
- Administration des utilisateurs, organisations, campagnes et permissions.
- Modération et signalement des abus.
- Journal d'audit des actions sensibles et des accès aux données.
- Rapports au niveau des campagnes et de la plateforme.
- Tableaux de bord opérationnels : livraison, qualité, coûts et paiements des contributeurs.

## 6. Politique de droits, propriété et licences

### 6.1 Modèle de propriété par défaut
L'orientation stratégique est qu'ORQELYA détienne les droits cessibles qu'elle peut légalement acquérir sur les datasets produits via la plateforme. Il s'agit d'un objectif contractuel, et non d'une conséquence juridique automatique de l'hébergement ou du traitement des données.

Avant le démarrage d'une campagne, ORQELYA doit établir une chaîne de droits documentée couvrant :
- Les droits sur les sources et contenus de tiers.
- Les accords de contribution et la cession ou licence des droits sur les travaux apportés, lorsque cela est légalement possible.
- Le consentement des participants et les autorisations nécessaires lorsque des données personnelles, voix, images ou informations identifiantes sont concernées.
- Le contrat du commanditaire et les droits d'utilisation qui lui sont accordés.
- Les exigences applicables en matière de confidentialité, recherche, réglementation sectorielle et transferts transfrontaliers.

Les droits légaux des personnes concernées par les données personnelles ne sont pas la propriété d'ORQELYA et ne peuvent être écartés par un accord de contribution ou une clause de propriété du dataset.

### 6.2 Droits du commanditaire
Le client qui finance une campagne reçoit les droits expressément prévus dans le contrat de campagne. Le contrat doit préciser si le client obtient des droits d'utilisation internes, de recherche, commerciaux, non exclusifs ou exclusifs, ainsi que la durée, le territoire, la sous-licence, l'attribution, la redistribution et la confidentialité.

Le financement seul n'implique pas un transfert de propriété. Toute exclusivité doit être explicitement tarifée et convenue, sans conflit avec les droits des participants, les droits de tiers ou des engagements antérieurs.

### 6.3 Conditions applicables aux contributeurs
Avant de commencer une tâche, chaque contributeur doit être informé :
- De la finalité de la campagne et des usages prévus.
- Des données qu'il lui est demandé de collecter ou de créer.
- Des critères d'acceptation et du processus de revue.
- Du tarif et du déclencheur de paiement.
- Des droits accordés ou cédés et des éventuelles règles d'attribution.
- Des règles de confidentialité, de consentement et des collectes interdites.
- Du processus de correction, de rejet et de contestation.

### 6.4 Éligibilité à l'Open Data
Un dataset ne peut être publié en Open Data qu'après une revue documentée confirmant que :
- ORQELYA dispose de droits suffisants pour le publier et le licencier.
- Le consentement et les conditions de collecte autorisent la publication publique et les réutilisations envisagées.
- Les données personnelles et sensibles ont été traitées légalement et, si nécessaire, anonymisées ou exclues.
- Les contenus de tiers et les droits sur les bases de données ont été clarifiés.
- Les conditions de financement du commanditaire n'interdisent pas la publication ouverte.
- Une licence de dataset adaptée et les obligations d'attribution sont enregistrées.

Si ces conditions ne sont pas réunies, le dataset doit rester privé ou être distribué sous des conditions plus restrictives.

## 7. Modèle économique

- **Services Data Operations :** configuration des campagnes, collecte, annotation, vérification et livraison.
- **Licences de datasets :** accès sous licence aux datasets pour lesquels ORQELYA détient les droits nécessaires.
- **Initiatives sponsorisées et financées par subventions :** production de datasets stratégiques avec des partenaires institutionnels ou philanthropiques.
- **Services ultérieurs :** API, pipelines de données managés, évaluation et services liés à l'IA.

La viabilité commerciale doit être mesurée par campagne : revenus ou financement client, rémunération des contributeurs, coût des vérificateurs, opérations, stockage, frais de paiement et marge brute.

## 8. Périmètre et exclusions du MVP

### Le MVP doit démontrer que
1. Un opérateur peut créer une campagne avec une spécification et un budget clairs.
2. Un contributeur peut comprendre les règles et soumettre une contribution.
3. Le système peut enregistrer la provenance et les métadonnées de consentement nécessaires.
4. Un vérificateur peut accepter, rejeter ou demander une correction en indiquant un motif.
5. Seules les contributions acceptées deviennent payables selon les règles de la campagne.
6. Les contributions acceptées peuvent être assemblées en un dataset versionné.
7. Un opérateur peut livrer le dataset par un canal contrôlé avec des droits documentés.

### Explicitement hors périmètre du premier MVP
- Marketplace publique de datasets avec paiement en libre-service.
- Plateforme généraliste d'entraînement de modèles.
- Orchestration GPU et inférence hébergée.
- Microservices et architecture distribuée multi-région.
- Enchères complexes, jetons ou économie spéculative de réputation des contributeurs.
- Approbation juridique automatisée ou garantie d'anonymisation automatique.

### Projet pilote candidat
Une campagne de collecte audio multilingue fondée sur le consentement, suivie de transcription. Valider l'acheteur, la paire de langues, le recrutement des participants, le processus de consentement, le volume cible, la grille de revue, l'économie unitaire et la licence prévue avant le développement ou toute collecte à grande échelle.

## 9. Exigences non fonctionnelles
- **Sécurité :** authentification, autorisation au moindre privilège, isolation des organisations, chiffrement, gestion des secrets et journaux d'audit.
- **Confidentialité :** limitation des finalités, minimisation des données, durées de conservation, restriction des accès et processus de suppression/retrait.
- **Fiabilité :** sauvegardes, supervision, tâches résistantes aux nouvelles tentatives, contrôles d'intégrité et procédures de reprise.
- **Qualité :** validation reproductible, grilles documentées, versionnement et provenance.
- **Accessibilité :** utilisabilité sur connexions à faible débit et appareils mobiles courants.
- **Interopérabilité :** API documentées et formats d'export standards.
- **Intégrité financière :** registre de paiement immuable, rapprochement et prévention des doubles paiements.

## 10. Indicateurs de réussite
- Coût par contribution acceptée et par unité de données acceptée.
- Taux d'acceptation, de rejet et de correction des soumissions.
- Accord entre vérificateurs et taux d'arbitrage.
- Délai entre soumission, décision et paiement.
- Livraison des campagnes dans les délais.
- Marge brute par campagne.
- Taux de réachat des clients.
- Fidélisation des contributeurs et ponctualité des paiements.
- Pourcentage d'enregistrements disposant de métadonnées complètes de provenance et de droits.
- Nombre de publications ayant passé la revue des droits et de la confidentialité.

## 11. Risques principaux et contrôles

| Risque | Contrôle requis |
|---|---|
| Soumissions de mauvaise qualité ou fabriquées | Tâches de référence, détection des doublons, échantillonnage et journal d'audit |
| Optimisation abusive du volume | Paiement du travail accepté uniquement ; unité et critères clairement définis |
| Propriété incertaine | Chaîne de droits et accords signés avec contributeurs et commanditaires |
| Publication publique non autorisée | Liste de contrôle et validation avant publication du dataset |
| Exposition de données sensibles | Minimisation, accès restreint, revue de sécurité et autorisations juridiques/éthiques requises |
| Campagnes non rentables | Plafonds budgétaires, suivi des coûts et économie unitaire pilote |
| Litiges ou fraude de paiement | Règles transparentes, registre immuable, rapprochement et recours |

## 12. Orientation architecturale

L'architecture n'est pas encore finalisée. Commencer par un monolithe modulaire et des frontières de domaines claires. Une base relationnelle, un stockage objet, des tâches en arrière-plan et une application web sont des briques probables. Éviter les microservices, l'infrastructure GPU et la complexité d'une marketplace avant qu'un projet pilote ne démontre leur nécessité.

## 13. Feuille de route d'exécution

### Phase 0 — Validation et gouvernance
- Interroger des acheteurs potentiels et partenaires de recherche.
- Sélectionner un dataset pilote limité.
- Définir les droits, le consentement, les conditions des contributeurs, la grille qualité, les tarifs et la licence de distribution.
- Valider le budget de campagne et l'économie unitaire.

### Phase 1 — MVP opérationnel
- Identité et espaces de travail.
- Création de campagnes et consignes de tâches.
- Soumission des contributions et historique des révisions.
- Revue, acceptation et rejet.
- Registre de rémunération des contributions acceptées.
- Versionnement du dataset et export contrôlé.

### Phase 2 — Répétabilité
- Modèles de campagnes et modalités supplémentaires.
- Calibration des vérificateurs et indicateurs qualité avancés.
- Portail client et rapports.
- Processus d'accès aux datasets sous licence.

### Phase 3 — Extension de l'écosystème
- Catalogue de datasets ouverts et campagnes communautaires.
- API et intégrations.
- Langues et modalités supplémentaires.
- Services avancés de données pour l'IA lorsque la demande est validée.

## 14. Décisions opérationnelles restant à prendre
- Premier client payant ou partenaire financier.
- Première spécification de dataset et modalité.
- Modèle contractuel de contribution et modèle de licence client par campagne.
- Exigences de confidentialité et d'examen éthique applicables dans la juridiction pilote.
- Prestataire de paiement et processus opérationnel de règlement.
- Architecture exacte du MVP et backlog.
