# ORQELYA — Spécification fonctionnelle du domaine

**Version :** 1.0 — proposition de référence  
**Statut :** spécification Data du premier MVP  
**Vision de plateforme :** voir [Vision stratégique](../STRATEGIC_VISION.md) et [Blueprint fonctionnel](../PROJECT_BLUEPRINT.md).  
**Schémas :** voir l'[Atlas des schémas métier](DOMAIN_DIAGRAMS.md).

## 1. Objectif et périmètre

Cette spécification définit le domaine fonctionnel du premier produit ORQELYA Data : acteurs, responsabilités, domaines, processus, états, invariants et critères d'acceptation.

ORQELYA porte une vision de plateforme à long terme pour plusieurs familles de ressources numériques et scientifiques. Cette spécification ne décrit que le premier domaine Data. Les futurs domaines — modèles IA, actifs logiciels, architectures techniques et productions scientifiques — auront leurs propres spécifications et règles de validation.

Le présent document décrit le produit attendu ; il ne signifie pas que les fonctionnalités sont déjà développées.

## 2. Décisions métier de référence

| Sujet | Décision |
|---|---|
| Premier produit | ORQELYA Data |
| Création des campagnes | ORQELYA et commanditaires externes autorisés |
| Workspace responsable | Obligatoire pour chaque campagne |
| Validation | Contrôles automatiques suivis d'une revue humaine |
| Décision finale | Reviewer habilité |
| Dataset | Peut agréger des contributions issues de plusieurs campagnes |
| Administration du dataset | Un workspace responsable unique dans le MVP |
| Rémunération | Sommes dues regroupées et traitées par lots |
| Droits | Droits légalement cessibles ou accordés par contrat/licence uniquement |
| Distribution | Privée, sous licence ou ouverte selon les droits applicables |

## 3. Modèle fonctionnel Data

Le cycle de référence est :

**Campagne → Tâche → Contribution → Élément de contribution → Révision → Validation → Décision humaine → Somme due éventuelle → Enregistrement du dataset → Version → Publication.**

Une contribution est une enveloppe de soumission ; un élément de contribution représente une unité élémentaire contrôlable. Le modèle doit permettre l'acceptation partielle lorsqu'une soumission contient plusieurs éléments. Le fichier, l'unité de travail, l'enregistrement du dataset et l'unité rémunérée ne sont pas supposés équivalents.

## 4. Acteurs et responsabilités

- **Administrateur de plateforme :** gouvernance globale, sécurité et configuration.
- **Workspace Owner :** responsabilité du workspace et de ses membres.
- **Gestionnaire de campagne :** configuration et suivi d'une campagne.
- **Commanditaire :** finance ou exprime un besoin ; ses droits sont définis contractuellement.
- **Contributeur :** soumet des données ou annotations.
- **Personne concernée :** personne à laquelle se rapportent certaines données ; elle peut être distincte du contributeur.
- **Reviewer :** examine les résultats automatiques et prend les décisions de revue pour lesquelles il est habilité.
- **Dataset Manager :** administre les métadonnées, versions et publications au nom du workspace responsable.
- **Auditeur :** consulte les traces autorisées sans altérer les décisions historiques.

Les rôles sont contextualisés. Un reviewer ne peut pas approuver sa propre contribution. Le financement d'une campagne ne confère pas automatiquement des droits d'administration ou de propriété.

## 5. Domaines et entités

### 5.1 Identité et workspaces
\`User\`, \`Workspace\`, \`Membership\`, \`Role\`, \`Permission\`.  
Un utilisateur peut appartenir à plusieurs workspaces, avec des rôles différents dans chacun.

### 5.2 Campagnes et tâches
\`Campaign\`, \`CampaignSponsor\`, \`CampaignBudget\`, \`CampaignRule\`, \`CampaignTask\`, \`CampaignTarget\`.  
Chaque campagne a un workspace responsable et distingue son créateur, son initiateur, ses commanditaires et son gestionnaire.

### 5.3 Contributions et provenance
\`Contribution\`, \`ContributionItem\`, \`ContributionRevision\`, \`ContributionAsset\`, \`ProvenanceRecord\`, \`ConsentRecord\`, \`DataSubject\`, \`LegalBasis\`.  
Les révisions sont immuables. Les fichiers binaires sont stockés dans un système adapté ; la base conserve leurs références, empreintes et métadonnées.

### 5.4 Contrôle qualité et revue
\`ValidationRuleSetVersion\`, \`ValidationRun\`, \`ValidationResult\`, \`ReviewAssignment\`, \`Review\`, \`ReviewDecision\`, \`Appeal\`, \`ConflictOfInterestDeclaration\`.  
Les contrôles automatiques détectent les erreurs et produisent des preuves. Ils ne remplacent pas la décision finale du reviewer habilité.

### 5.5 Rémunération
\`CompensationRuleVersion\`, \`Payable\`, \`LedgerEntry\`, \`PaymentBatch\`, \`PaymentBatchItem\`, \`PaymentAttempt\`, \`Settlement\`, \`PaymentReconciliation\`.  
La somme due est distincte du paiement exécuté. Les reprises doivent être idempotentes et les échecs historisés.

### 5.6 Datasets et versions
\`Dataset\`, \`DatasetRecord\`, \`DatasetRecordSource\`, \`DatasetVersion\`, \`DatasetVersionRecord\`, \`DatasetRelease\`, \`DatasetLicense\`, \`RightsGrant\`, \`UsageRestriction\`.  
Un dataset a un workspace responsable unique dans le MVP, mais peut agréger des enregistrements issus de plusieurs campagnes. Chaque enregistrement conserve sa provenance et ses restrictions.

### 5.7 Distribution et audit
\`DistributionRequest\`, \`Recipient\`, \`AccessGrant\`, \`UsageGrant\`, \`DatasetExport\`, \`AuditEvent\`, \`SecurityEvent\`, \`AccessLog\`.  
Toute distribution est liée à une version précise et aux droits qui l'autorisent.

## 6. Processus métier de bout en bout

1. Un acteur autorisé crée une campagne ou accepte sa responsabilité opérationnelle.
2. Le gestionnaire définit les tâches, unités de travail, critères qualité, budget, règles de rémunération et conditions de droits.
3. Un contributeur éligible soumet une contribution contenant un ou plusieurs éléments.
4. Le système enregistre les ressources, métadonnées, révisions et provenance.
5. Les contrôles automatiques s'exécutent sur une révision précise.
6. Les éléments nécessitant une correction sont révisés sans écraser l'historique.
7. Un reviewer habilité examine la soumission et décide d'accepter, rejeter ou demander une correction.
8. Le travail accepté et rémunérable peut créer une somme due.
9. Les sommes dues éligibles sont regroupées en lots puis rapprochées.
10. Les éléments autorisés sont intégrés à un ou plusieurs datasets.
11. Le workspace responsable compose une version figée et vérifie les droits.
12. Une publication ou livraison référence une version précise et ses conditions d'utilisation.

## 7. Invariants essentiels

- Chaque campagne possède un workspace responsable.
- Chaque contribution est liée à une campagne et à une tâche ou un contexte de tâche explicite.
- Chaque élément de contribution conserve ses révisions.
- Toute décision référence la révision exacte examinée.
- Les contrôles automatiques ne prennent pas la décision finale.
- Un reviewer ne peut pas approuver sa propre contribution.
- Une somme due n'est créée que selon les règles de campagne applicables.
- Un paiement ne peut pas être exécuté deux fois à cause d'une reprise technique.
- Un dataset peut recevoir des enregistrements de plusieurs campagnes.
- Chaque enregistrement conserve sa provenance jusqu'à la source exacte.
- Les droits et restrictions sont contrôlés avant intégration et distribution.
- Une version publiée est immuable.
- Toute action sensible est auditée.

## 8. États fonctionnels de référence

- **Campagne :** \`draft → configured → open → paused → completed\`, avec états complémentaires \`cancelled\` et \`archived\`.
- **Contribution/item :** \`submitted → automated_check → awaiting_review → accepted | rejected | changes_requested\`.
- **Payable :** \`pending → eligible → batched → settled\`, avec états de suspension, annulation ou ajustement.
- **PaymentAttempt :** \`queued → processing → succeeded | failed\`.
- **Dataset :** \`draft → active → archived\`.
- **Version :** \`draft → validated → released\` ; une version publiée est immuable.

Les transitions exactes, préconditions et permissions doivent être détaillées dans les scénarios de test.

## 9. Exigences transversales

- Sécurité : autorisation côté serveur, isolation des workspaces, moindre privilège et accès sécurisé aux fichiers.
- Confidentialité : minimisation, conservation maîtrisée, preuves de base juridique et traitement des demandes des personnes concernées.
- Intégrité : révisions et versions immuables, opérations financières idempotentes et manifestes reproductibles.
- Fiabilité : traitement asynchrone et reprises sûres.
- Interopérabilité : exports documentés et métadonnées explicites.
- Auditabilité : acteur, action, ressource, date, décision et références de preuve.

## 10. Critères d'acceptation du MVP Data

1. Une campagne peut être créée par ORQELYA ou un commanditaire autorisé avec un workspace responsable.
2. Les tâches définissent des unités de travail et critères d'acceptation.
3. Une contribution multi-éléments peut recevoir des décisions partielles.
4. Les contrôles automatiques conservent leurs résultats par révision.
5. Un reviewer habilité décide sur la bonne révision et ne valide pas son propre travail.
6. Un payable est créé une seule fois pour le travail accepté et éligible.
7. Les lots peuvent être rapprochés sans double règlement.
8. Plusieurs campagnes peuvent alimenter un dataset.
9. Chaque enregistrement est traçable jusqu'à sa contribution, sa révision et son élément source.
10. Les droits insuffisants bloquent l'intégration ou la publication.
11. Une version publiée ne peut pas être modifiée.
12. Les actions sensibles sont consultables dans l'audit.

## 11. Hors périmètre du MVP Data

Registre de modèles IA, entraînement et inférence hébergés, orchestration GPU, registre de packages, hébergement Git, revue d'architectures, peer review scientifique, marketplace publique, moteur universel de plugins et microservices.

## 12. Questions à résoudre avant le schéma physique

- Unité exacte de contribution, validation, intégration et rémunération.
- Gestion des sources multiples et transformations d'un enregistrement.
- Portée et modèle d'identité des personnes concernées.
- Règles de paiement partiel, lots, tentatives et rapprochement.
- Combinaison des licences et restrictions incompatibles.
- Retrait, correction et takedown des enregistrements déjà publiés.
- Cardinalités définitives et contraintes d'intégrité.

Les décisions doivent être documentées avant de produire le schéma relationnel et le code applicatif.
