# ORQELYA — Spécification fonctionnelle du domaine

**Version :** 1.1 — décisions #3 et #5 intégrées  
**Statut :** spécification Data du premier MVP  
**Vision de plateforme :** voir [Vision stratégique](../STRATEGIC_VISION.md) et [Blueprint fonctionnel](../PROJECT_BLUEPRINT.md).  
**Schémas :** voir l'[Atlas des schémas métier](DOMAIN_DIAGRAMS.md).  
**Dictionnaire conceptuel :** voir le [Dictionnaire conceptuel du domaine Data](DATA_DICTIONARY.md).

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
`CampaignTask`, `Contribution`, `ContributionItem`, `ContributionRevision`, `ContributionAsset`, `ProvenanceRecord`, `DataSubject`, `LegalBasis`, `ConsentRecord`, `ConsentCoverage`, `ConsentWithdrawal`, `DataSubjectRequest`.  
Les révisions sont immuables. Les fichiers binaires sont stockés dans un système adapté ; la base conserve leurs références, empreintes et métadonnées.

#### 5.3.1 Unité de travail et granularité des contributions

Décision structurante (#3) : la **tâche** porte le travail demandé, la **contribution** est l'enveloppe de soumission, l'**élément de contribution** est l'unité élémentaire contrôlée, acceptée, intégrée et rémunérée, et la **révision d'élément** est la version immuable examinée.

| Question | Décision |
|---|---|
| Tâche couverte | Une contribution satisfait **une seule `CampaignTask`**. Un contributeur qui répond à plusieurs tâches crée une contribution par tâche. |
| Contenu | Une contribution contient **1..N `ContributionItem`**. Un fichier n'est pas nécessairement un item : la tâche définit l'unité élémentaire (par exemple un fichier audio, une annotation JSON par image, un lot d'annotations). |
| Révision | Chaque item possède **1..N `ContributionRevision`** immuables. Une révision est soit courante, soit historique. Une correction crée une nouvelle révision de l'item concerné, sans réécrire les précédentes. Un `ContributionAsset` est rattaché à la révision qui le référence. |
| Statut d'acceptation | Le statut de traitement et la décision sont portés par **l'item et sa révision** (`submitted → automated_check → awaiting_review → accepted \| rejected \| changes_requested`). Le statut de la contribution est dérivé (par exemple `partially_accepted`) et n'est pas une source de décision. |
| Validation | Les contrôles automatiques et la revue humaine portent sur une **`ContributionRevision` d'un item** ; chaque `ValidationRun`, chaque `ReviewAssignment` et chaque `ReviewDecision` référence cette révision exacte. Une revue portant sur plusieurs items produit une décision par item. |
| Intégration dataset | L'unité d'intégration est **l'item accepté, à une révision précise** ; un item peut être intégré ou exclu indépendamment des autres items de la même contribution. Le détail des sources multiples relève de la provenance (#4). |
| Rémunération | L'unité de rémunération est **l'item accepté et éligible**. Le barème de la tâche peut valoriser une quantité mesurée portée par l'item (durée, nombre d'annotations, etc.). Un item accepté crée au plus **un `Payable` actif** ; une contribution peut donc générer 0..N payables. |

**Cardinalités de référence.**

- `Campaign` 1 — 0..N `CampaignTask`
- `CampaignTask` 1 — 0..N `Contribution`
- `Contribution` N — 1 `CampaignTask` ; `Contribution` 1 — 1..N `ContributionItem`
- `ContributionItem` 1 — 1..N `ContributionRevision` (une seule révision courante)
- `ContributionRevision` 1 — 0..N `ContributionAsset`
- `ContributionItem` 1 — 0..N `ValidationRun` / `ReviewAssignment` / `ReviewDecision` (chacun via une révision précise)
- `ContributionItem` 1 — 0..1 `Payable`
- `ContributionItem` (révision acceptée) 1 — 0..N intégrations en `DatasetRecord` (traçées par la provenance, #4)

**Soumission partiellement acceptée.** Chaque item suit sa propre décision. La contribution conserve tous les items et toutes les révisions ; seuls les items acceptés deviennent éligibles à l'intégration dataset et à la rémunération. Les items rejetés ou à corriger restent tracés et ne sont ni intégrés ni payés tant qu'une nouvelle révision n'a pas été acceptée. La contribution expose un état agrégé dérivé (`partially_accepted`, `accepted`, `rejected`, etc.) sans porter de décision propre.

**Exemples multimodaux.**

1. *Collecte audio multi-participants* — Tâche : « enregistrer 3 entretiens de 10 minutes ». Un contributeur soumet une contribution avec 3 items audio (un par entretien). Les items 1 et 2 sont acceptés ; l'item 3 reçoit une demande de correction (métadonnées de consentement manquantes). La contribution est `partially_accepted` ; seuls les items 1 et 2 sont payés et intégrables (payable calculé sur la durée mesurée). La correction de l'item 3 crée une nouvelle révision, évaluée séparément.
2. *Annotation d'images multi-fichiers* — Tâche : « annoter 100 images ». La tâche définit l'unité élémentaire comme un fichier JSON d'annotation par image. Un contributeur soumet une contribution de 4 items (4 fichiers JSON). Le reviewer accepte 2 fichiers, en rejette 1 (hors consigne) et demande une correction sur le dernier (labels erronés). La contribution est `partially_accepted` : 2 payables sont créés, 1 item est rejeté sans intégration ni paiement, et l'item à corriger attend une nouvelle révision.

**Conséquences sur les entités.** `Contribution` ne porte plus directement les décisions, la provenance fine ni les payables ; `ContributionItem` devient l'entité pivot reliée à `Contribution`, `ContributionRevision`, `ValidationRun`, `ReviewDecision`, `Payable` et la provenance dataset. `ContributionRevision` est rattachée à un `ContributionItem`, pas à la contribution en bloc.

#### 5.3.2 Contributeur, personne concernée, base juridique et consentement

**Séparation des acteurs (#5).** Le contributeur est le compte (`User`) qui crée la contribution. La personne concernée (`DataSubject`) est la personne à laquelle se rapportent les données. Ce sont deux références distinctes : un `User` peut être contributeur sans être la personne concernée (par exemple un contributeur qui enregistre un tiers), et une personne concernée peut ne pas avoir de compte ORQELYA. La qualité de contributeur est portée par la relation `Contribution → User` ; `DataSubject` est une entité séparée. En cas d'auto-soumission, les deux références coexistent et ne sont liées explicitement que si cela est nécessaire et autorisé.

**Minimisation et identité.** `DataSubject` est référencée en exploitation par un identifiant pseudonymisé (par exemple un UUID) ; aucune donnée d'identité directe n'est requise dans le contenu des datasets. Les données d'identité (nom, contact, etc.) sont conservées, lorsque c'est nécessaire, dans un espace restreint séparé du contenu ou restent chez le collecteur ; elles ne sont pas exportées par défaut avec les enregistrements. La correspondance identité ↔ identifiant pseudonymisé est chiffrée, à accès restreint et auditée, uniquement lorsque la finalité (vérification du consentement, gestion d'un retrait) l'exige.

**Base juridique.** Chaque traitement de données à caractère personnel référence une ou plusieurs `LegalBasis` (consentement, contrat, obligation légale, intérêt légitime, mission d'intérêt public, etc.) avec portée, finalité, juridiction, preuve ou référence et période de validité. Le consentement est un fondement parmi d'autres : le modèle ne suppose pas qu'il soit l'unique base possible. `ConsentRecord` est le détail probatoire lorsque la base est le consentement ; les autres bases sont documentées dans `LegalBasis` sans être assimilées à un consentement.

**Consentement.** Un `ConsentRecord` porte :

- la personne concernée (`DataSubject`) et, si applicable, la `LegalBasis` associée ;
- la preuve (`evidenceRef`) : formulaire signé, enregistrement, horodatage, canal de recueil ;
- la portée (`scope`) : finalités, catégories de données, usages, territoire ;
- les versions et langues de la notice et du consentement ;
- les dates de recueil, de début et de fin de validité ;
- le statut (`active`, `withdrawn`, `expired`, `refused`, `superseded`).

Un consentement peut couvrir un ou plusieurs items ou révisions via des liens explicites (`ConsentCoverage`) ; les enregistrements de dataset sont reliés au consentement par la chaîne de provenance.

**Retrait, expiration, refus, absence.**

- Un `ConsentWithdrawal` est créé sur demande ou constat (date, canal, preuve, portée totale ou partielle, statut de traitement). Il ne supprime pas le `ConsentRecord` : il le passe à `withdrawn` (ou `superseded`) et déclenche le workflow ci-dessous.
- L'expiration (date de fin), le refus exprès ou l'absence de tout fondement applicable bloquent toute nouvelle intégration, distribution ou réutilisation pour la portée concernée.
- Un `DataSubjectRequest` (accès, rectification, effacement, limitation, portabilité, retrait) est enregistré, vérifié, qualifié et suivi jusqu'à résolution.

**Workflow de retrait et effets sur les versions publiées.**

1. Réception et vérification de la demande (`DataSubjectRequest` ou `ConsentWithdrawal`).
2. Localisation des items, révisions, `DatasetRecord` et `DatasetVersion` concernés via la provenance.
3. Pose d'une restriction (`UsageRestriction` ou statut « restreint ») et suspension des distributions futures pour les enregistrements concernés.
4. Une version publiée n'est jamais modifiée. Si l'enregistrement est déjà dans une version publiée, une nouvelle version est produite pour l'exclure ou le remplacer ; la release concernée peut être suspendue, retirée ou signalée comme restreinte, sans supprimer la version source.
5. Les exemplaires déjà distribués sont traités selon les obligations contractuelles et légales applicables (notification, rappel, ouverture d'un incident si nécessaire).
6. Toute la chaîne de décision est auditée.

**Garde-fou.** Une revue juridique et, si nécessaire, éthique est identifiée et documentée avant toute collecte de données personnelles sensibles. Le présent modèle ne vaut pas avis juridique ; la conformité d'une campagne s'apprécie au regard des juridictions et contrats applicables.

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
- Chaque contribution est liée à une campagne et à exactement une tâche de cette campagne.
- Chaque contribution contient au moins un élément ; chaque élément conserve ses révisions immuables.
- Chaque élément, et non la contribution en bloc, porte la décision d'acceptation, l'éligibilité dataset et la rémunération.
- Toute décision référence la révision exacte de l'élément examinée.
- Le contributeur et la personne concernée sont des références distinctes ; l'identité de la personne concernée est minimisée et séparée du contenu.
- Tout traitement de données personnelles s'appuie sur une base juridique documentée ; un retrait ou une expiration bloque les usages futurs.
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
- **ContributionItem / révision :** \`submitted → automated_check → awaiting_review → accepted | rejected | changes_requested\` ; une correction crée une nouvelle révision.
- **Contribution :** état agrégé dérivé (par exemple \`partially_accepted\`), sans décision propre.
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

- Gestion des sources multiples et transformations d'un enregistrement.
- Règles de paiement partiel, lots, tentatives et rapprochement.
- Combinaison des licences et restrictions incompatibles.
- Retrait, correction et takedown des enregistrements déjà publiés.
- Cardinalités définitives et contraintes d'intégrité.

Les décisions doivent être documentées avant de produire le schéma relationnel et le code applicatif.
