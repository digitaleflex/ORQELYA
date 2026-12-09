# ORQELYA — Plan directeur du projet

**État :** concept initial et document de planification  
**Maturité du produit :** pré-MVP  
**Orientation principale :** plateforme de Data Operations avec une stratégie logicielle Open Core

## 1. Vision

Construire une infrastructure qui transforme des contributions humaines et des données brutes collectées de manière responsable en ressources de données documentées, contrôlées en qualité et réutilisables pour le développement de l'intelligence artificielle.

## 2. Problématique

Les équipes d'IA rencontrent souvent des difficultés pour obtenir des jeux de données représentatifs, utilisables légalement et correctement documentés, en particulier pour les langues et contextes sous-représentés. La collecte, l'annotation, l'assurance qualité, la traçabilité et les licences sont fréquemment gérées dans des processus fragmentés.

ORQELYA vise à structurer et rendre auditables ces processus.

## 3. Marché initial visé

- Marché opérationnel initial : Bénin.
- Possibilités d'expansion : Afrique de l'Ouest francophone, puis marchés africains plus larges.
- Clients potentiels : startups d'IA, équipes de recherche, universités, entreprises, institutions d'intérêt public et développeurs.

Il s'agit de segments à valider, et non de clients déjà confirmés.

## 4. Principes du produit

- Le consentement, la licéité de la collecte, la provenance et les droits d'utilisation doivent être enregistrés.
- La qualité des jeux de données doit pouvoir être mesurée et vérifiée.
- Avant d'accepter une tâche, les contributeurs doivent connaître les consignes, les critères d'acceptation et les conditions de rémunération.
- Les données personnelles et sensibles nécessitent des mesures de protection adaptées.
- Les accès multi-organisations, les journaux d'audit et le versionnement doivent être prévus dès la conception.
- Les formats ouverts et les interfaces documentées doivent être privilégiés.

## 5. Domaines fonctionnels

### 5.1 Gestion des organisations et des projets

Organisations, membres, rôles, projets, campagnes, budgets, consignes de tâches et jalons de livraison.

### 5.2 Collecte de données

Collecte de textes, audios, images, vidéos et documents avec des métadonnées telles que la langue, la localité, la source, la date de collecte, le statut du consentement, les droits et la provenance. Un mode de collecte hors ligne pourra être évalué pour les opérations de terrain.

### 5.3 Studio d'annotation

Interfaces adaptées aux tâches, schémas configurables, consignes, affectations, historique des annotations et processus de revue.

### 5.4 Assurance qualité

Tâches de référence, double annotation, processus de vérification, arbitrage, critères d'acceptation et indicateurs de qualité.

### 5.5 Gestion et distribution des jeux de données

Documentation des jeux de données, versions, exports, contrôles d'accès, métadonnées de licence et distribution contrôlée. Une marketplace publique ne devra être introduite qu'après validation des droits et de la demande.

### 5.6 Processus d'intelligence artificielle

Les capacités futures pourront inclure le prétraitement, l'évaluation, l'orchestration du fine-tuning, les registres de modèles et les intégrations d'inférence. Elles ne font pas partie de l'engagement initial du MVP.

## 6. Hypothèses de modèle économique

- **Data Operations :** projets payants de collecte, d'annotation et d'assurance qualité.
- **Licences de jeux de données :** accès à des jeux de données dont les droits autorisent l'utilisation proposée.
- **Infrastructure IA :** services ultérieurs de préparation, d'évaluation et de traitement liés aux modèles.

Valider la demande et obtenir un projet pilote payant avant de construire une infrastructure coûteuse ou de collecter de grands volumes de données sans débouché confirmé.

## 7. Orientation du MVP

Le premier MVP doit valider un processus ciblé de bout en bout. Un candidat possible est la collecte audio multilingue fondée sur le consentement, suivie de la transcription, de la vérification, de la gestion des métadonnées et de l'export.

Le MVP doit privilégier la configuration des projets, la collecte, l'annotation, l'assurance qualité, la traçabilité et l'export. Il ne doit pas commencer par une infrastructure GPU ou une marketplace complète.

## 8. Orientation architecturale

L'architecture d'implémentation n'est pas encore définitive. Les briques candidates peuvent inclure une application web TypeScript, une base de données relationnelle, du stockage objet, des tâches en arrière-plan et des processus Python isolés pour le traitement des données.

Les décisions d'architecture doivent être documentées et justifiées avant leur mise en œuvre. Éviter les microservices prématurés.

## 9. Exigences non fonctionnelles

- **Sécurité :** authentification, autorisation, isolation des organisations, chiffrement, gestion des secrets et auditabilité.
- **Confidentialité :** minimisation des données, limitation des finalités, contrôle de la conservation et gestion des droits.
- **Fiabilité :** sauvegardes, observabilité, traitement des tâches en arrière-plan résistant aux nouvelles tentatives et procédures de reprise documentées.
- **Qualité :** pipelines reproductibles, validation, versionnement et provenance.
- **Accessibilité :** processus utilisables par des contributeurs et sur des appareils variés.
- **Interopérabilité :** API documentées et formats d'export standards.

## 10. Risques à valider

- Volonté des clients de payer et récurrence de la demande.
- Base légale, consentement, propriété intellectuelle et licences des jeux de données.
- Qualité de l'annotation et fraude des contributeurs.
- Coûts de stockage, de bande passante et de traitement.
- Rémunération des contributeurs et marges opérationnelles.
- Obligations de confidentialité locales et transfrontalières.

## 11. Indicateurs de réussite

- Coût par unité de données acceptée.
- Taux d'acceptation et de rejet.
- Accord entre annotateurs et taux de correction par les vérificateurs.
- Respect des délais de livraison des projets.
- Marge brute par projet.
- Fidélisation des clients et achats répétés.
- Fidélisation des contributeurs et ponctualité des paiements.
- Complétude des métadonnées de provenance et de droits.

## 12. Prochaines étapes immédiates

1. Interroger des acheteurs potentiels et valider un besoin concret en données.
2. Obtenir un client pilote ou un partenaire de recherche.
3. Définir la spécification des données, le processus de consentement, les critères de qualité et la licence du projet pilote.
4. Produire une architecture technique et un modèle de menace.
5. Construire uniquement le processus nécessaire à la livraison du projet pilote.
6. Mesurer les coûts opérationnels et la qualité avant d'élargir le périmètre.
