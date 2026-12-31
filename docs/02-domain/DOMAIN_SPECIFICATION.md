# ORQELYA — Spécification fonctionnelle du domaine

**Version :** 1.5 — décisions #3 à #11 intégrées  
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
- **Initiateur :** à l'origine du besoin de campagne (ORQELYA, utilisateur ou workspace/organisation).
- **Créateur de campagne :** compte `User` qui enregistre la campagne ; distinct de l'initiateur et du gestionnaire.
- **Commanditaire :** finance ou exprime un besoin ; l'accès aux résultats exige une autorisation explicite et n'est pas déduit du financement.
- **Contributeur :** soumet des données ou annotations.
- **Personne concernée :** personne à laquelle se rapportent certaines données ; elle peut être distincte du contributeur.
- **Reviewer :** examine les résultats automatiques et prend les décisions de revue pour lesquelles il est habilité.
- **Dataset Manager :** administre les métadonnées, versions et publications au nom du workspace responsable.
- **Auditeur :** consulte les traces autorisées sans altérer les décisions historiques.

Les rôles sont contextualisés. Un reviewer ne peut pas approuver sa propre contribution. Le financement d'une campagne ne confère pas automatiquement des droits d'administration ou de propriété.

## 5. Domaines et entités

### 5.1 Identité et workspaces
`User`, `Workspace`, `Membership`, `Role`, `Permission`.  
Un utilisateur peut appartenir à plusieurs workspaces, avec des rôles différents dans chacun.
Les permissions d'administration d'un workspace ne confèrent aucun droit d'exploitation ou de distribution des données ; ces droits relèvent du modèle de droits (§5.6.2).

### 5.2 Campagnes et tâches
`Campaign`, `Sponsor`, `CampaignSponsor`, `CampaignBudget`, `CampaignRule`, `CampaignRuleVersion`, `CampaignTask`, `CampaignTarget`, `CampaignManagerAssignment`, `CampaignAccessGrant`.  
Chaque campagne a un workspace responsable unique et distingue son créateur, son initiateur, ses commanditaires et son gestionnaire.

#### 5.2.1 Rôles de campagne et autorisations (#8)

- **Initiateur :** acteur à l'origine du besoin (`User`, `Workspace`/organisation ou plateforme ORQELYA). Il est conservé sur la campagne et peut différer du créateur.
- **Créateur :** compte `User` qui enregistre la campagne (`createdBy`). La création n'accorde pas implicitement les rôles de gestionnaire, reviewer, sponsor ou accès aux résultats.
- **Workspace responsable :** un seul `Workspace` obligatoire par campagne ; il administre opérationnellement la campagne, ses règles, ses accès et ses données.
- **Gestionnaire de campagne :** `User` mandaté par le workspace responsable via `CampaignManagerAssignment` (périmètre, date d'effet, expiration éventuelle, révocation). La délégation est explicite et révocable ; elle n'est pas déduite du rôle de créateur.
- **Sponsor / financeur :** `Sponsor` associé via `CampaignSponsor` ; plusieurs sponsors peuvent être associés à une campagne (rôles `funder`, `need_holder`, `both`). Le financement, l'initiation et l'administration sont des rôles distincts.
- **Accès aux résultats :** tout accès d'un sponsor, d'un workspace ou d'un utilisateur aux soumissions, résultats ou exports passe par un `CampaignAccessGrant` explicite (périmètre, permissions, durée, octroi par le workspace responsable). Aucun droit d'administration, de revue, de propriété ou d'exploitation des données n'est déduit du financement.
- **Revue :** les reviewers sont habilités et affectés séparément (voir §5.4 et #10) ; ils ne sont pas gestionnaires ni sponsors par défaut.

**Scénarios.**

1. *Campagne initiée par ORQELYA* — l'initiateur est la plateforme ORQELYA ; un workspace responsable (ORQELYA ou partenaire) est désigné ; un compte utilisateur crée la campagne ; un ou plusieurs gestionnaires sont mandatés ; des sponsors externes peuvent cofinancer ; leurs accès sont accordés explicitement. Le créateur et l'initiateur restent enregistrés distinctement s'ils diffèrent.
2. *Campagne initiée par une université ou une entreprise* — l'initiateur est le représentant de l'université ou de l'entreprise (éventuellement aussi sponsor) ; le workspace responsable unique est identifié et administre la campagne ; le créateur technique peut être un autre utilisateur ; plusieurs sponsors peuvent être liés ; l'accès aux résultats est régi par `CampaignAccessGrant`, sans transfert automatique de droits du fait du financement.

#### 5.2.2 Versionnement des règles de campagne (#9)

Toute règle métier utilisée par une campagne existe sous forme de **versions immuables** : `CampaignRuleVersion`, `ValidationRuleSetVersion`, `CompensationRuleVersion`. Une version utilisée n'est jamais écrasée, supprimée ni réécrite ; une modification produit une nouvelle version.

| Question | Décision |
|---|---|
| Entrée en vigueur et traçabilité | Une version porte `effectiveFrom`, `authorId`, `reason`, `approvedBy`, `approvedAt` et un statut (`draft`, `pending_approval`, `approved`, `active`, `superseded`). Les règles sont versionnées par campagne et, si besoin, par tâche. |
| Soumissions existantes | **Non-rétroactif** : une nouvelle version ne s'applique qu'aux `Contribution` créées après sa date d'effet. Une contribution déjà soumise conserve les versions qui lui ont été affectées à sa création, pour toutes ses révisions et ses items ; les validations, décisions et payables déjà produits ne changent pas. |
| Campagne ouverte | Une campagne ouverte peut changer de barème ou de règles via une nouvelle version à date d'effet future ; les contributions existantes restent soumises à l'ancienne version. |
| Approbation | Le gestionnaire de campagne ou un auteur autorisé prépare la version (`draft`), puis l'approbation est donnée par le Workspace Owner ou un membre disposant de la permission explicite d'approbation des règles, **distinct de l'auteur** ; la version devient `active` à `effectiveFrom`. |
| Rétroactivité | **Interdite** : pas de `effectiveFrom` antérieure à l'approbation ni de réapplication à des contributions, validations, décisions ou payables passés. Une correction passe par une nouvelle version. |
| Validation exécutée | Chaque `ValidationRun` conserve `validationRuleSetVersionId` et ses `ValidationResult` ; une réexécution avec une version différente crée un nouveau run, sans écraser l'ancien. |
| Références | Chaque `Contribution` (et ses items) référence les versions de règles applicables ; chaque `Payable` conserve le `compensationRuleVersionId` utilisé. |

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

#### 5.4.1 Revue humaine, indépendance, conflits et recours (#10)

**Politique de revue versionnée.** Le nombre de reviewers requis, les qualifications et les exclusions sont définis dans la politique de revue portée par la version de `CampaignRuleVersion` applicable à la contribution (§5.2.2). Par défaut, **un reviewer** suffit ; la politique peut exiger **deux reviewers indépendants** (double revue) pour certaines catégories, tâches ou niveaux de risque. Les règles de double revue sont paramétrables par catégorie sans changer le modèle.

**Habilitation et affectation.** Un reviewer doit disposer d'une `ReviewerEligibility` active (périmètre, qualifications, période, statut) et d'une `ReviewAssignment` explicite liant le reviewer, la `ContributionRevision` exacte, la politique de revue applicable et le tour de revue (`initial`, `second_reviewer`, `tie_breaker`, `appeal`). Chaque `Review` et chaque `ReviewDecision` sont reliés à cette affectation et à la révision précise.

**Indépendance et exclusions.** Ne peuvent pas être affectés comme reviewer d'un item : l'auteur ou le contributeur de la révision, le gestionnaire de campagne actif de cette campagne (`CampaignManagerAssignment`), un sponsor ou financeur de cette campagne, et toute personne ayant contribué à la révision ou ayant un conflit déclaré non résolu. Le gestionnaire de campagne peut être reviewer dans une autre campagne s'il est habilité et sans conflit. Un reviewer ne peut jamais examiner son propre recours ni un recours dirigé contre une décision qu'il a rendue.

**Double revue.** Lorsque deux reviewers sont requis, les deux affectations et décisions sont indépendantes et conservées. Si les décisions concordent, la décision est acquise. En cas de désaccord, un troisième reviewer indépendant (`tie_breaker`) tranche par une décision motivée ; les avis divergents restent tracés.

**Conflits d'intérêts.** Toute personne affectée déclare ses liens (`ConflictOfInterestDeclaration` : nature, portée, relation, date). Le conflit est qualifié par le workspace responsable ou un responsable de revue indépendant. Un conflit avéré ou non résolu entraîne la récusation, la réaffectation à un autre reviewer éligible et la conservation de l'affectation initiale et de la déclaration. Un conflit découvert après décision peut fonder un recours et une nouvelle revue ; la décision initiale n'est jamais effacée.

**Recours.** Un recours (`Appeal`) est ouvert au contributeur ou à son représentant autorisé contre une `ReviewDecision` finale, dans le délai défini par la politique (par défaut 14 jours à compter de la notification, extensible jusqu'à 30 jours ; point de départ à la découverte pour un conflit non déclaré ou un élément nouveau, plafonné à 60 jours). Motifs recevables : erreur de fait, mauvaise application des règles ou de leur version, irrégularité de procédure, conflit d'intérêts non traité, élément nouveau et pertinent. Un recours est motivé et limité à **un par décision**. Il est examiné par un reviewer indépendant et habilité, non impliqué dans la décision initiale, désigné par le workspace responsable ou l'autorité de revue indépendante ; ce reviewer crée un nouveau tour d'affectation et une nouvelle `ReviewDecision` (`confirmed`, `overturned`, `remanded`). La décision initiale et ses preuves restent conservées intactes ; une décision annulée est marquée comme remplacée par la décision d'appel, sans suppression.

**Effet suspensif et réintégration.** Un recours recevable suspend l'intégration dataset et la rémunération de l'item concerné jusqu'à la décision d'appel. Si l'item a déjà été intégré ou payé, la décision d'appel déclenche les corrections prévues : nouvelle version de dataset sans l'item ou avec remplacement autorisé (§5.6.3), et, si un paiement a été exécuté, un `PaymentReversal` éventuel (§5.5.1) ; aucun historique n'est effacé.

**Traçabilité.** Toute affectation, déclaration de conflit, review, décision, récusation, réaffectation, recours et décision d'appel est motivée, datée et auditée.

### 5.5 Rémunération
`CompensationRuleVersion`, `Payable`, `LedgerEntry`, `PaymentBatch`, `PaymentBatchItem`, `PaymentAttempt`, `Settlement`, `PaymentReconciliation`, `PaymentReversal`.  
La somme due est distincte du paiement exécuté. Les reprises doivent être idempotentes et les échecs historisés.

#### 5.5.1 Lots, tentatives et règlements idempotents (#6)

`Payable` porte la somme due ; `PaymentBatch`, `PaymentBatchItem`, `PaymentAttempt`, `Settlement` et `PaymentReconciliation` séparent l'exécution et le rapprochement.

| Question | Décision |
|---|---|
| Rattachement d'un payable | Un `Payable` appartient à **un seul lot actif à la fois** et n'est jamais fractionné entre plusieurs lots. Un `PaymentBatchItem` représente le payable entier. Après clôture d'un lot, un item en échec peut être réintégré dans un nouveau lot, sans supprimer l'historique. |
| Moyen de paiement | Un `PaymentBatch` est homogène : **un seul moyen/canal de paiement et une seule devise par lot**. Les payables d'un autre canal ou d'une autre devise vont dans un autre lot. |
| Portée d'une tentative | Une `PaymentAttempt` cible **un seul `PaymentBatchItem`** (un seul payable). Une soumission groupée chez un opérateur peut créer plusieurs tentatives partageant une référence externe de lot, mais chacune conserve sa propre clé d'idempotence. |
| Preuve de règlement | Un `Settlement` n'est créé que sur confirmation exploitable de l'opérateur : rappel signé, relevé, référence externe, montant et devise réglés, date. Un statut « tentative réussie » seul ne fait pas le règlement ; `PaymentReconciliation` rapproche tentative, preuve et relevé. |
| Frais | Les frais sont explicites sur l'item de lot ou le règlement (`feeAmount`, `feeBearer`) ; le montant dû et le montant réglé restent distincts. Les frais ne modifient jamais silencieusement le `Payable`. |
| Paiements partiels | Non supportés pour un même payable au MVP : un item de lot est réglé en une seule exécution réussie. Une exécution partielle est traitée comme un incident à rapprocher, sans `Settlement` partiel. |
| Annulations | Un lot ou un item non encore réglé peut être annulé (`cancelled`) ; un item réglé ne peut plus être annulé. L'historique des tentatives et items est conservé ; un payable libéré peut être replacé dans un nouveau lot. |
| Remboursements et corrections | Un règlement n'est jamais modifié ni supprimé : un `PaymentReversal` (référence au `Settlement`, montant, motif, preuve) crée une écriture compensatoire dans le journal. Un nouveau paiement éventuel suit le circuit normal. |

**Idempotence.** Chaque `PaymentAttempt` possède une clé d'idempotence unique (par item et par rang de tentative) et, si disponible, une référence externe. Un `PaymentBatchItem` ne peut avoir qu'**un seul `Settlement` confirmé**. Un retry n'est lancé qu'après un échec définitif ou après rapprochement d'une tentative en état `unknown`. Toute tentative, tout échec, toute correction et tout rapprochement sont append-only et historisés ; une tentative échouée n'est jamais réécrite en succès.

**Exemple — lot de 100 paiements, 95 succès, 5 échecs.** Un `PaymentBatch` contient 100 `PaymentBatchItem` (un par payable, chacun avec sa tentative et sa clé d'idempotence). 95 tentatives réussissent et donnent 95 `Settlement` rapprochés ; 5 échouent définitivement et restent `failed` dans l'historique. Le lot est `partially_completed`. Les 5 payables en échec peuvent être replacés dans un nouveau lot avec de nouvelles tentatives ; les 95 payables réglés ne peuvent plus être réglés une seconde fois.

### 5.6 Datasets et versions
`Dataset`, `DatasetRecord`, `DatasetRecordSource`, `Transformation`, `TransformationVersion`, `TransformationRun`, `ProvenanceStatusEvent`, `DatasetVersion`, `DatasetVersionManifest`, `DatasetVersionRecord`, `DatasetVersionRecordStatusEvent`, `DatasetRelease`, `DatasetLicense`, `RightsGrant`, `UsageRestriction`, `RightsEvidence`, `RightsEvaluation`, `VersionRightsSnapshot`.  
Un dataset a un workspace responsable unique dans le MVP, mais peut agréger des enregistrements issus de plusieurs campagnes. Chaque enregistrement conserve sa provenance et ses restrictions.

#### 5.6.1 Provenance au niveau de l'enregistrement (#4)

Chaque `DatasetRecord` est relié à **1..N `DatasetRecordSource`** ; chaque source référence un `ContributionItem`, une `ContributionRevision` précise et, lorsque pertinent, un `ContributionAsset`. La campagne et la tâche d'origine sont dérivées de l'item/contribution et conservées dans la source. La provenance est **append-only** : une source n'est jamais supprimée ni réécrite ; les changements d'état (restriction, invalidation, retrait) sont des `ProvenanceStatusEvent` ajoutés.

**Transformation.** Une transformation est identifiée par `Transformation` et `TransformationVersion` (numéro de version, hash du code, schéma de paramètres). Une exécution est un `TransformationRun` (version exacte, date, acteur, hash des paramètres, statut). Un enregistrement dérivé possède un `DatasetRecordSource` par source d'entrée ; ces sources référencent le même `TransformationRun` lorsqu'elles ont été combinées par une même transformation. Les sources multiples sont donc représentables sans perte, chacune avec son item, sa révision et son asset précis.

**Retrait ou invalidation d'une source.** La source n'est pas supprimée : un `ProvenanceStatusEvent` (`restricted`, `invalidated`, `withdrawn`) est ajouté. L'enregistrement et ses dérivés (retrouvés par parcours des `DatasetRecordSource` et `TransformationRun`) deviennent restreints ; aucune nouvelle distribution n'est autorisée. Les versions publiées restent immuables ; une nouvelle version exclut ou remplace les enregistrements concernés (cf. workflow de retrait §5.3.2).

**Contrôles de provenance avant export.** Un export de version est bloqué si un enregistrement :

- n'a aucune `DatasetRecordSource` ;
- référence une révision non acceptée, ou un item/asset incohérent avec l'empreinte enregistrée ;
- a une chaîne de transformation incomplète (version de transformation, hash de paramètres ou source manquants) ;
- possède une source marquée `restricted`, `invalidated` ou `withdrawn` sans résolution documentée ;
- n'a pas de droits ou consentements hérités valides (coordination #5 et #7).

Chaque source conserve une photographie des restrictions et droits hérités au moment de l'intégration ; la vérification de release les réévalue.

**Exemples.** *Collecte audio* : un `DatasetRecord` « entretien_042 » provient de deux sources — l'item audio en révision R2 (asset `interview.wav`) et l'item transcription en révision R1 (asset `transcript.json`) — combinés par `TransformationVersion` « merge-audio-transcript v1.2 », exécutée dans un `TransformationRun`. *Annotation d'images* : un `DatasetRecord` « image_042 » combine l'asset image de l'item image (révision R1) et l'item annotation JSON (révision R3) via `TransformationVersion` « join-image-annotation v2.0 ». Dans les deux cas, chaque `DatasetRecordSource` pointe vers l'item, la révision et l'asset exacts, et le run de transformation est tracé.

#### 5.6.2 Droits et restrictions (#7)

Les droits d'exploitation des données sont distincts des droits d'administration du workspace (`Membership`, `Permission`). Un workspace peut administrer une campagne ou un dataset sans détenir le droit de redistribuer ou d'exploiter commercialement les données. Financer une campagne ne transfère aucun de ces droits.

**Actions de droits.** Quatre actions distinctes sont modélisées : `access` (consultation), `processing` (traitement, transformation, annotation, dérivation), `redistribution` (partage, publication, mise à disposition) et `commercial_exploitation` (usage commercial). Un `RightsGrant` ou une `UsageRestriction` porte sur une ou plusieurs de ces actions, avec finalité, territoire et période.

**Niveaux et héritage.**

| Niveau | Ce qui est vérifié |
|---|---|
| Source (`ContributionItem`, `ContributionRevision`, `ContributionAsset`) | `RightsGrant` obtenus à la collecte ou par licence/contrat ; `UsageRestriction` éventuelles ; `RightsEvidence`. Droits hérités par tout enregistrement dérivé. |
| Enregistrement (`DatasetRecord`) | Droits hérités des sources via `DatasetRecordSource` + grants/restrictions propres à l'enregistrement (licence tierce, restriction donateur, etc.). |
| Dataset | Politique et `DatasetLicense` de distribution : elles peuvent ajouter des conditions ou restreindre, jamais élargir les droits des sources. |
| Version (`DatasetVersion`) | Évaluation complète des droits pour chaque enregistrement à la date de composition/publication ; photographie figée dans `VersionRightsSnapshot`. |

**Combinaison.** L'autorisation effective d'une action est l'**intersection** des droits applicables le long de la lignée (toutes les sources et l'enregistrement), diminuée de toutes les `UsageRestriction` applicables. Une action est autorisée seulement si chaque source l'autorise, qu'aucune restriction ne l'interdit et que la preuve correspondante existe. Une combinaison contradictoire (par exemple une licence autorisant le commercial et une autre l'interdisant, ou des conditions incompatibles) produit un résultat `conflict` et un **blocage explicite** ; aucun contournement ni choix implicite n'est permis.

**Durée, territoire, finalité, révocation.** Chaque grant ou restriction porte `validFrom`, `validTo`, `territories`, `purposes`, `conditions` et `status` (`draft`, `active`, `suspended`, `revoked`, `expired`). L'évaluation vérifie la date, le territoire, la finalité et les conditions. Une révocation ou une expiration bloque les usages futurs ; une version déjà publiée conserve sa photographie, mais toute nouvelle distribution réévalue les droits courants et peut déclencher suspension ou takedown selon le workflow de retrait (§5.3.2).

**Preuves.** `RightsEvidence` référence contrats, licences, consentements ou bases juridiques (`evidenceType`, `reference`, `redactedSummary`, `storageRef` restreint, dates). Seule une référence ou un résumé non sensible est exposé dans les métadonnées publiques ; le document complet reste dans un stockage à accès restreint et audité.

**Évaluation et blocage avant export.** `RightsEvaluation` trace une évaluation pour un ensemble d'actions demandées, une finalité, un territoire et un destinataire (le cas échéant). Pour un export de version, l'évaluation est effectuée pour **chaque `DatasetRecord`** de la version ; si **un seul** enregistrement échoue (droit manquant, restrictif, expiré, révoqué, conflit, preuve absente ou consentement retiré), l'export est **refusé en bloc** avec un rapport listant les enregistrements et motifs. Aucun enregistrement n'est omis silencieusement : une version filtrée doit être composée et publiée comme nouvelle version. `DatasetExport` ne référence qu'une `RightsEvaluation` réussie. La `VersionRightsSnapshot` associée à la version fige les autorisations appliquées lors de la publication.

#### 5.6.3 Versionnement, manifeste et releases (#11)

**Version = snapshot complet.** Une `DatasetVersion` est un **snapshot complet et logique** de l'ensemble des `DatasetRecord` retenus : la liste des `DatasetVersionRecord` est la source de vérité de sa composition. Les deltas par rapport à une version précédente peuvent être calculés pour l'affichage ou les notes de version, mais ne remplacent jamais le snapshot. Une nouvelle composition (ajout, retrait, correction) produit une **nouvelle version** ; une version `validated` est figée et immuable.

**Manifeste et reproductibilité.** Chaque version possède un `DatasetVersionManifest` unique : liste ordonnée et déterministe des `DatasetVersionRecord` (identifiant du record, empreinte de contenu `recordFingerprint`, référence au snapshot immuable du contenu, position), avec `manifestHash`, nombre d'enregistrements, date et acteur de construction, références de versions de transformation et `VersionRightsSnapshot`. Un export historique se reproduit en : (1) résolvant l'identifiant de version et le `manifestHash` ; (2) chargeant le manifeste et les snapshots immuables référencés ; (3) vérifiant le hash du manifeste et les empreintes de chaque enregistrement ; (4) générant l'export selon les paramètres documentés de la version, en incluant version, manifestHash, licence et résultats de droits. Les données de travail peuvent évoluer sans modifier les versions passées ; la reproductibilité n'autorise pas à contourner une restriction ou un retrait courant.

**Cycle de vie.** `DatasetVersion` : `draft` (composition modifiable) `→ validated` (manifeste et `VersionRightsSnapshot` figés, version immuable) `→ archived`. La publication est portée par `DatasetRelease`, entité distincte : `draft → published → suspended ↔ published → withdrawn | superseded`.

**Release.** Une `DatasetRelease` référence **une version exacte**, une `DatasetLicense`, des conditions de distribution (canal, mode, finalités, territoires, destinataires éventuels) et la `RightsEvaluation` applicable. Plusieurs releases (canaux ou conditions différents) peuvent référencer la même version. Une release peut être suspendue ou retirée sans supprimer ni modifier la version source ; une nouvelle release peut republier la même version. Une release ne peut pas accorder plus de droits que la version et ses enregistrements.

**Signalement d'une restriction sur une version passée.** La version et son manifeste ne sont jamais réécrits. Un `DatasetVersionRecordStatusEvent` append-only (`restricted`, `withdrawn`, `takedown`, `reinstated`), motivé et daté (référence `UsageRestriction`, `ConsentWithdrawal`, `DataSubjectRequest`, décision ou incident), est attaché au `DatasetVersionRecord` concerné. Le statut courant est dérivé du dernier événement ; toute nouvelle distribution ou export est bloqué pour ce record (règle #7), la release concernée peut être suspendue ou retirée et la page ou l'export signale la restriction. Le manifeste et les données historiques restent intacts pour l'audit.

**Correction d'une erreur dans une version publiée.** La version publiée n'est jamais modifiée. Une correction crée une nouvelle `DatasetVersion` (même dataset, nouvelle version), avec un manifeste et une `VersionRightsSnapshot` propres ; elle est publiée via une nouvelle `DatasetRelease`. L'ancienne release peut être suspendue, retirée ou marquée `superseded` selon la gravité, sans supprimer l'ancienne version ; les événements de statut signalent les enregistrements affectés et les notes de version documentent le changement.

### 5.7 Distribution et audit
`DistributionRequest`, `Recipient`, `AccessGrant`, `UsageGrant`, `DatasetExport`, `AuditEvent`, `SecurityEvent`, `AccessLog`.  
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

- Chaque campagne possède un workspace responsable unique ; créateur, initiateur, gestionnaires, sponsors et accès aux résultats sont conservés distinctement.
- Le financement, l'initiation, l'administration, la revue et l'accès aux résultats ne se déduisent pas les uns des autres ; financer une campagne ne transfère aucun droit d'exploitation des données.
- Chaque contribution est liée à une campagne et à exactement une tâche de cette campagne.
- Chaque contribution contient au moins un élément ; chaque élément conserve ses révisions immuables.
- Chaque élément, et non la contribution en bloc, porte la décision d'acceptation, l'éligibilité dataset et la rémunération.
- Toute décision référence la révision exacte de l'élément examinée.
- Le contributeur et la personne concernée sont des références distinctes ; l'identité de la personne concernée est minimisée et séparée du contenu.
- Tout traitement de données personnelles s'appuie sur une base juridique documentée ; un retrait ou une expiration bloque les usages futurs.
- Les contrôles automatiques ne prennent pas la décision finale.
- Un reviewer ne peut pas approuver sa propre contribution ; il doit être habilité et affecté explicitement à la révision exacte.
- Un reviewer ne peut pas examiner une contribution de la campagne qu'il gère, qu'il finance ou dans laquelle il a un conflit non résolu ; un conflit déclaré entraîne récusation et réaffectation.
- Toute revue est reliée à une `ReviewAssignment` et à une `ContributionRevision` précises ; toute décision est motivée et historisée.
- Un recours crée un nouveau tour de revue indépendant sans effacer la décision initiale.
- Une somme due n'est créée que selon les règles de campagne applicables.
- Un payable n'est jamais fractionné entre plusieurs lots et n'appartient qu'à un seul lot actif à la fois.
- Un paiement ne peut pas être exécuté deux fois à cause d'une reprise technique ; un item de lot n'a qu'un seul `Settlement` confirmé.
- Un dataset peut recevoir des enregistrements de plusieurs campagnes.
- Chaque enregistrement est relié à au moins une source de provenance pointant vers une révision précise ; la provenance est append-only.
- Les droits effectifs d'un enregistrement sont l'intersection des droits de ses sources et des restrictions applicables ; un droit manquant ou un conflit bloque l'intégration et l'export.
- Les droits et restrictions sont contrôlés avant intégration et distribution ; une version publiée fige la photographie des autorisations appliquées.
- Toute règle utilisée est une version immuable ; une version utilisée n'est jamais écrasée. Les nouvelles versions sont non rétroactives et chaque modification a un auteur, un motif, une date d'effet et une approbation distincte de l'auteur.
- Chaque `ValidationRun` conserve la version exacte du jeu de règles exécuté et chaque `Payable` la version exacte du barème appliqué.
- Chaque version de dataset possède un manifeste figé et reproductible ; une version validée ne peut plus être modifiée. Une release peut être suspendue ou retirée sans supprimer la version source.
- Une version publiée est immuable.
- Toute action sensible est auditée.

## 8. États fonctionnels de référence

- **Campagne :** \`draft → configured → open → paused → completed\`, avec états complémentaires \`cancelled\` et \`archived\`.
- **ContributionItem / révision :** \`submitted → automated_check → awaiting_review → accepted | rejected | changes_requested\` ; une correction crée une nouvelle révision.
- **Contribution :** état agrégé dérivé (par exemple \`partially_accepted\`), sans décision propre.
- **Payable :** \`pending → eligible → batched → settled\`, avec états de suspension, annulation ou ajustement.
- **PaymentBatch :** \`draft → queued → processing → completed | partially_completed | failed | cancelled\`.
- **PaymentBatchItem :** \`pending → queued → processing → settled | failed | cancelled\`.
- **PaymentAttempt :** \`queued → processing → succeeded | failed | unknown\` ; un état \`unknown\` exige un rapprochement avant toute nouvelle tentative.
- **Settlement :** \`confirmed → reconciled\` ; un règlement confirmé ne peut pas être supprimé.
- **Dataset :** \`draft → active → archived\`.
- **Version :** \`draft → validated → archived\` ; une version validée est figée et immuable. La publication est portée par la release.
- **Release :** \`draft → published → suspended ↔ published → withdrawn | superseded\`.
- **Règle de campagne / validation / rémunération :** \`draft → pending_approval → approved → active → superseded\`.

- **ReviewAssignment :** `assigned → in_progress → submitted → completed`, avec états complémentaires `recused`, `reassigned`, `cancelled`.
- **Appeal :** `submitted → under_review → decided`, avec état `inadmissible` ; une décision d'appel est `confirmed`, `overturned` ou `remanded`.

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
13. Une campagne conserve séparément initiateur, créateur, workspace responsable unique, sponsors et gestionnaires ; un sponsor n'accède aux résultats que par autorisation explicite.
14. Les droits d'exploitation sont évalués par enregistrement avant export ; un droit manquant, un conflit ou un retrait bloque l'export en bloc.
15. Toute règle utilisée est versionnée et non rétroactive ; chaque validation et chaque payable conservent la version exacte appliquée.
16. Chaque version de dataset possède un manifeste figé reproductible ; une release peut être suspendue ou retirée sans supprimer la version.
17. Chaque revue est liée à une affectation et à une révision précise ; les habilitations, exclusions, conflits et récusations sont contrôlables ; l'auteur, le gestionnaire de la campagne, un sponsor ou une personne en conflit ne peut pas reviewer.
18. Un recours motivé et recevable crée un nouveau tour de revue indépendant et une nouvelle décision motivée sans effacer la décision initiale.

## 11. Hors périmètre du MVP Data

Registre de modèles IA, entraînement et inférence hébergés, orchestration GPU, registre de packages, hébergement Git, revue d'architectures, peer review scientifique, marketplace publique, moteur universel de plugins et microservices.

## 12. Questions à résoudre avant le schéma physique

- Cardinalités définitives et contraintes d'intégrité.

Les décisions doivent être documentées avant de produire le schéma relationnel et le code applicatif.
