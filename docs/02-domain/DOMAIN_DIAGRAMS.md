# ORQELYA — Atlas des schémas métier et du domaine

**Version :** 1.5 — décisions #3 à #11 intégrées  
**Statut :** schémas conceptuels à analyser, non destinés à être implémentés directement  
**Référence :** [Spécification fonctionnelle du domaine](DOMAIN_SPECIFICATION.md)

> Tous les schémas ci-dessous utilisent Mermaid et des classes de couleur. GitHub les rend directement dans Markdown. Les couleurs distinguent les domaines métier, pas les niveaux de priorité.

## Légende des couleurs

| Couleur | Domaine |
|---|---|
| Bleu | Identité, utilisateurs et workspaces |
| Violet | Campagnes et financement |
| Rose | Contributions et ressources |
| Ambre | Contrôles qualité et revue humaine |
| Vert | Rémunération et registre |
| Turquoise | Datasets, versions et provenance |
| Orange | Distribution et autorisations |
| Gris | Gouvernance et audit |
| Rouge | Blocage, rejet ou risque |

Ces représentations sont conceptuelles. Les cardinalités proposées doivent être validées avant la création du modèle relationnel.

## 1. Vue générale des domaines et des flux

~~~mermaid
flowchart LR
  sponsor["Commanditaire"] --> campaign["Campagne"]
  workspace["Workspace responsable"] --> campaign
  contributor["Contributeur"] --> contribution["Contribution"]
  campaign --> task["Tâches et règles"]
  task --> contribution
  contribution --> checks["Contrôles automatiques"]
  checks --> review["Revue humaine"]
  review -->|Acceptée| payable["Somme due"]
  review -->|À corriger| revision["Nouvelle révision"]
  review -->|Rejetée| rejected["Rejet motivé"]
  revision --> contribution
  payable --> batch["Lot de paiement"]
  batch --> payment["Paiement et rapprochement"]
  campaign --> source["Source de dataset"]
  source --> dataset["Dataset"]
  contribution --> datasetLink["Lien contribution-dataset"]
  datasetLink --> dataset
  dataset --> version["Version figée"]
  version --> release["Publication"]
  release --> distribution["Distribution contrôlée"]
  rights["Droits, consentement, provenance"] -.-> contribution
  rights -.-> dataset
  audit["Audit et sécurité"] -.-> review
  audit -.-> payment
  audit -.-> distribution

  classDef identity fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A,stroke-width:1.5px
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class contributor,workspace,sponsor identity
  class campaign,task,source campaign
  class contribution,revision,datasetLink contribution
  class checks,review quality
  class payable,batch,payment money
  class dataset,version dataset
  class release,distribution distribution
  class rights,audit governance
  class rejected risk
~~~

## 2. Modèle conceptuel des entités et relations (MCD)

Cette carte rend visibles les entités essentielles et les relations associatives. Elle ne constitue pas encore un schéma SQL : les clés, contraintes et cardinalités exactes seront définies dans le dictionnaire de données.

~~~mermaid
flowchart TB
  subgraph ID["Identité et organisations"]
    U["User"]
    W["Workspace"]
    M["Membership"]
    ROLE["Role / Permission"]
    U -->|"1:N"| M
    W -->|"1:N"| M
    M -->|"accorde"| ROLE
  end
  subgraph CAM["Campagnes"]
    C["Campaign"]
    SP["Sponsor"]
    CS["CampaignSponsor"]
    CT["CampaignTask"]
    CMA["CampaignManagerAssignment"]
    CAG["CampaignAccessGrant"]
    CRV["CampaignRuleVersion"]
    VRULE["ValidationRuleSetVersion"]
    COMPV["CompensationRuleVersion"]
    U -->|"1:N créateur"| C
    W -->|"0:N initiateur"| C
    U -->|"0:N initiateur"| C
    W -->|"1:N (unique par campagne)"| C
    C -->|"1:N"| CT
    C -->|"1:N"| CS
    SP -->|"1:N"| CS
    C -->|"1:N"| CMA
    U -->|"0:N gestionnaire"| CMA
    C -->|"1:N"| CAG
    C -->|"1:N"| CRV
    C -->|"1:N"| VRULE
    C -->|"1:N"| COMPV
    CT -->|"0:N"| VRULE
    CT -->|"0:N"| COMPV
  end
  subgraph CON["Contributions, preuves et personnes"]
    CO["Contribution"]
    CITEM["ContributionItem"]
    REV["ContributionRevision"]
    ASSET["ContributionAsset"]
    PROV["ProvenanceRecord"]
    SUBJ["DataSubject"]
    LB["LegalBasis"]
    CONS["ConsentRecord"]
    COV["ConsentCoverage"]
    CW["ConsentWithdrawal"]
    DSR["DataSubjectRequest"]
    U -->|"1:N auteur"| CO
    CT -->|"1:N"| CO
    CO -->|"0:N versions"| CRV
    CO -->|"1:N"| CITEM
    CITEM -->|"1:N"| REV
    REV -->|"0:N"| ASSET
    CITEM -->|"0:N"| PROV
    SUBJ -->|"1:N"| LB
    SUBJ -->|"1:N"| CONS
    CONS -->|"0:1"| LB
    CONS -->|"1:N"| COV
    COV -->|"0:N"| CITEM
    CONS -->|"0:N"| CW
    SUBJ -->|"1:N"| DSR
  end
  subgraph QUA["Qualité et revue"]
    RUN["ValidationRun"]
    RESULT["ValidationResult"]
    VRULE -->|"0:N exécutées"| RUN
    ASSIGN["ReviewAssignment"]
    REVIEW["Review / ReviewDecision"]
    ELIG["ReviewerEligibility"]
    COI["ConflictOfInterestDeclaration"]
    APPEAL["Appeal"]
    REV -->|"1:N"| RUN
    RUN -->|"1:N"| RESULT
    REV -->|"1:N"| ASSIGN
    ASSIGN -->|"1:N tentatives"| REVIEW
    U -->|"1:N reviewer"| REVIEW
    U -->|"0:N"| ELIG
    ELIG -->|"0:N"| ASSIGN
    U -->|"0:N déclarations"| COI
    COI -->|"0:N récusations"| ASSIGN
    REVIEW -->|"0:N recours"| APPEAL
    APPEAL -->|"0:N nouveaux tours"| ASSIGN
  end
  subgraph FIN["Rémunération"]
    PAYABLE["Payable"]
    LEDGER["LedgerEntry"]
    BATCH["PaymentBatch"]
    BITEM["PaymentBatchItem"]
    ATTEMPT["PaymentAttempt"]
    SETTLE["Settlement"]
    RECON["PaymentReconciliation"]
    REVERSAL["PaymentReversal"]
    CITEM -->|"0:1 si accepté"| PAYABLE
    U -->|"1:N bénéficiaire"| PAYABLE
    COMPV -->|"0:N appliquées"| PAYABLE
    PAYABLE -->|"1:N"| LEDGER
    BATCH -->|"1:N"| BITEM
    PAYABLE -->|"0:N historique"| BITEM
    BITEM -->|"1:N"| ATTEMPT
    BITEM -->|"0:1 confirmé"| SETTLE
    SETTLE -->|"0:N"| RECON
    SETTLE -->|"0:N"| REVERSAL
    REVERSAL -->|"0:N"| LEDGER
  end
  subgraph DATA["Datasets et versions"]
    DS["Dataset"]
    SOURCE["DatasetSource"]
    DRS["DatasetRecordSource"]
    TRANS["Transformation"]
    TV["TransformationVersion"]
    TRUN["TransformationRun"]
    PSE["ProvenanceStatusEvent"]
    DV["DatasetVersion"]
    DVM["DatasetVersionManifest"]
    DR["DatasetRecord"]
    DVR["DatasetVersionRecord"]
    DVRS["DatasetVersionRecordStatusEvent"]
    LIC["DatasetLicense"]
    RGRANT["RightsGrant"]
    UREST["UsageRestriction"]
    REVID["RightsEvidence"]
    REVAL["RightsEvaluation"]
    VRS["VersionRightsSnapshot"]
    REL["DatasetRelease"]
    W -->|"1:N workspace responsable"| DS
    DS -->|"1:N"| SOURCE
    C -->|"1:N"| SOURCE
    DS -->|"1:N"| DV
    DS -->|"1:N"| DR
    DR -->|"1:N"| DRS
    CITEM -->|"0:N"| DRS
    REV -->|"0:N"| DRS
    ASSET -->|"0:N"| DRS
    TRANS -->|"1:N"| TV
    TV -->|"1:N"| TRUN
    TRUN -->|"0:N"| DRS
    DRS -->|"0:N"| PSE
    DV -->|"1:1"| DVM
    DVM -->|"1:N"| DVR
    DVR -->|"N:1"| DR
    DVR -->|"0:N"| DVRS
    DS -->|"1:N"| LIC
    DS -->|"0:N"| RGRANT
    DS -->|"0:N"| UREST
    CITEM -->|"0:N"| RGRANT
    CITEM -->|"0:N"| UREST
    DR -->|"0:N"| RGRANT
    DR -->|"0:N"| UREST
    DV -->|"0:N"| RGRANT
    DV -->|"0:N"| UREST
    RGRANT -->|"1:N preuves"| REVID
    UREST -->|"0:N preuves"| REVID
    DV -->|"1:1"| VRS
    VRS -->|"1:N"| REVAL
    REVAL -->|"0:N"| DR
    DV -->|"1:N"| REL
    REL -->|"N:1"| LIC
  end
  subgraph DIST["Distribution"]
    REQ["DistributionRequest"]
    REC["Recipient"]
    GRANT["AccessGrant"]
    USAGE["UsageGrant"]
    EXPORT["DatasetExport"]
    REL -->|"1:N"| REQ
    REC -->|"1:N"| REQ
    REQ -->|"0:N"| GRANT
    REQ -->|"0:N"| USAGE
    REQ -->|"0:N"| EXPORT
    REQ -->|"1:1"| REVAL
  end
  subgraph GOV["Gouvernance"]
    AUDIT["AuditEvent"]
    U -->|"1:N acteur"| AUDIT
  end

  classDef identity fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A,stroke-width:1.5px
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  class U,W,M,ROLE,SUBJ identity
  class C,SP,CS,CT,CMA,CAG,CRV,VRULE,COMPV campaign
  class CO,CITEM,REV,ASSET,PROV,CONS,COV,CW,DSR,LB contribution
  class RUN,RESULT,ASSIGN,REVIEW,ELIG,COI,APPEAL quality
  class PAYABLE,LEDGER,BATCH,BITEM,ATTEMPT,SETTLE,RECON,REVERSAL money
  class DS,SOURCE,DRS,TRANS,TV,TRUN,PSE,DV,DVM,DR,DVR,DVRS,LIC,RGRANT,UREST,REVID,REVAL,VRS dataset
  class REL,REQ,REC,GRANT,USAGE,EXPORT distribution
  class AUDIT governance
~~~

### Décisions et hypothèses de modélisation

1. CampaignSponsor, DatasetSource, DatasetRecordSource et DatasetVersionRecord sont des entités associatives explicites.
2. Un seul workspace responsable administre un dataset au MVP ; plusieurs campagnes peuvent l'alimenter.
3. DatasetVersionRecord fige les enregistrements présents dans une version donnée.
4. PaymentBatchItem relie une somme due à un lot et permet de tracer les tentatives.
5. **Décidé (#3) :** une Contribution appartient à une seule CampaignTask et contient 1..N ContributionItem ; l'item porte les révisions, les décisions, l'intégration dataset et la rémunération.
6. **Décidé (#3) :** un Payable actif au plus par ContributionItem accepté et éligible (0..1) ; plusieurs payables sont donc possibles par contribution.
7. **Décidé (#5) :** User (contributeur), DataSubject et les preuves de base juridique/consentement sont des entités distinctes ; ConsentCoverage relie un consentement à un ou plusieurs items.
8. **Décidé (#5) :** ConsentRecord et ConsentWithdrawal ne suppriment pas l'historique ; une version publiée contenant un enregistrement retiré n'est jamais réécrite, une nouvelle version est produite.
9. **Décidé (#4) :** un DatasetRecord possède 1..N DatasetRecordSource append-only, chacune pointant vers un item, une révision et si pertinent un asset précis ; les transformations sont versionnées (TransformationVersion) et exécutées (TransformationRun).
10. **Décidé (#6) :** un Payable appartient à un seul lot actif, sans fractionnement ; une PaymentAttempt cible un seul PaymentBatchItem ; un Settlement confirmé unique par item garantit l'idempotence.
11. **Décidé (#7) :** les droits portent sur access/processing/redistribution/commercial_exploitation ; l'autorisation effective est l'intersection des droits des sources et restrictions ; VersionRightsSnapshot fige les autorisations par version ; RightsEvaluation bloque l'export si un seul record échoue.
12. **Décidé (#8) :** une campagne a un workspace responsable unique, un créateur et un initiateur distincts, 0..N sponsors ; gestionnaires et accès aux résultats sont explicites (CampaignManagerAssignment, CampaignAccessGrant) ; le financement ne confère aucun droit.
13. **Décidé (#9) :** les règles existent en versions immuables (CampaignRuleVersion, ValidationRuleSetVersion, CompensationRuleVersion) ; une nouvelle version est non rétroactive et ne s'applique qu'aux contributions créées après sa date d'effet ; chaque ValidationRun et chaque Payable conservent la version exacte appliquée.
14. **Décidé (#11) :** DatasetVersion est un snapshot complet doté d'un DatasetVersionManifest unique ; une version validée est immuable ; DatasetRelease est distincte (version exacte + licence + conditions) et peut être suspendue ou retirée sans supprimer la version ; DatasetVersionRecordStatusEvent signale les restrictions sur une version passée ; une correction crée une nouvelle version et une nouvelle release.
15. **Décidé (#10) :** chaque revue est liée à une ReviewAssignment et à une ContributionRevision précise ; ReviewerEligibility contrôle les habilitations ; l'auteur, le gestionnaire de la campagne, un sponsor et toute personne en conflit sont exclus ; 1 reviewer par défaut, 2 si la politique versionnée l'exige, avec tie-breaker en cas de désaccord ; ConflictOfInterestDeclaration entraîne récusation et réaffectation ; Appeal crée un nouveau tour indépendant sans effacer la décision initiale.

## 3. Cycle de vie d'une campagne

~~~mermaid
flowchart LR
  A["Brouillon"] --> B["Configurée"]
  B -->|"Conditions satisfaites"| C["Ouverte"]
  B -->|"Correction"| A
  C -->|"Pause autorisée"| D["Suspendue"]
  D -->|"Reprise autorisée"| C
  C -->|"Objectif ou échéance atteint"| E["Terminée"]
  D -->|"Clôture décidée"| E
  A -->|"Annulation autorisée"| F["Annulée"]
  B -->|"Annulation autorisée"| F
  C -->|"Clôture exceptionnelle"| F
  E --> G["Archivée"]
  F --> G
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef active fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A,stroke-width:1.5px
  classDef completed fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B campaign
  class C,D active
  class E,G completed
  class F risk
~~~

**Garde-fous :** pas d'ouverture sans workspace responsable, règles de contribution, critères qualité, modalités de rémunération, budget cohérent et conditions de droits documentées.

## 4. Workflow de contribution et validation hybride

~~~mermaid
flowchart TD
  A["Soumission reçue"] --> B["Créer les items et une révision immuable par item"]
  B --> C["Contrôles automatiques"]
  C --> D{"Résultat des contrôles"}
  D -->|"Échec bloquant"| E["Correction demandée"]
  D -->|"Avertissement"| F["Revue humaine avec alerte"]
  D -->|"Conforme"| G["File de revue"]
  F --> H["Reviewer habilité"]
  G --> H
  H --> I{"Décision humaine"}
  I -->|"Accepter"| J["Item / révision accepté"]
  I -->|"Rejeter"| K["Rejet motivé"]
  I -->|"Corriger"| E
  E --> L["Nouvelle révision"]
  L --> C
  K --> M["Recours éventuel"]
  J --> N["Éligibilité rémunération / dataset"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef success fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B,L contribution
  class C,D,F,G,H,I quality
  class J,N success
  class E,K,M risk
~~~

**Invariants :** la décision finale est humaine ; le reviewer est habilité, affecté et sans conflit, et ne peut pas approuver sa propre contribution ; chaque décision s'applique à un item et référence la révision exacte et son motif ; un recours crée un nouveau tour sans effacer la décision initiale ; une correction crée une nouvelle révision ; les résultats automatiques sont conservés.

### 4.1 Revue humaine, conflits d'intérêts et recours

~~~mermaid
flowchart TD
  A["Révision à examiner"] --> B["Lire la politique de revue versionnée : 1 ou 2 reviewers selon catégorie/risque"]
  B --> C["Sélectionner un reviewer éligible (ReviewerEligibility)"]
  C --> D{"Exclusion ou conflit d'intérêts ?"}
  D -->|"Oui"| E["Déclarer ConflictOfInterestDeclaration, récuser et réaffecter"]
  E --> C
  D -->|"Non"| F["ReviewAssignment + Review sur la révision exacte"]
  F --> G{"Nombre de reviewers requis atteint ?"}
  G -->|"Non"| C
  G -->|"Oui"| H{"Décisions concordantes ?"}
  H -->|"Non (double revue)"| I["Tie-breaker indépendant"]
  H -->|"Oui"| J["ReviewDecision motivée"]
  I --> J
  J --> K{"Recours motivé dans le délai ?"}
  K -->|"Non"| L["Décision définitive"]
  K -->|"Oui"| M["Appeal + nouveau ReviewAssignment indépendant"]
  M --> N["Nouvelle ReviewDecision ; décision initiale conservée"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef success fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,F contribution
  class B,C,D,E,G,H,I,J,K,M quality
  class L,N success
~~~

**Garde-fous :** un reviewer doit être habilité et affecté explicitement à la révision exacte ; il ne peut être l'auteur, le gestionnaire de la campagne, un sponsor ou une personne en conflit ; un conflit déclaré entraîne récusation et réaffectation ; un recours motivé crée un nouveau tour indépendant sans effacer la décision initiale.

## 5. Cycle de rémunération par lots

~~~mermaid
flowchart LR
  A["Élément accepté"] --> B["Vérifier l'éligibilité"]
  B --> C["Calcul selon le barème applicable"]
  C --> D["Créer Payable"]
  D --> E["Somme due éligible"]
  E --> F["Sélection dans un lot"]
  F --> G["PaymentBatch"]
  G --> H["PaymentBatchItem"]
  H --> I["PaymentAttempt — clé d'idempotence"]
  I --> J{"Résultat"}
  J -->|"Succès"| K["Settlement + PaymentReconciliation"]
  J -->|"Échec"| L["Échec à traiter"]
  J -->|"Inconnu"| R["Rapprochement obligatoire"]
  R --> M
  L --> M["Nouvelle tentative contrôlée"]
  M --> I
  K --> N["Payable réglé"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A contribution
  class B,C,D,E,F,G,H,K,N money
  class I,J quality
  class L,M,R risk
~~~

**Contrôles financiers :** devise explicite, barème versionné, calcul explicable, règlement unique, tentatives idempotentes, rapprochement et journal des ajustements. Créer un lot ne signifie pas payer.

## 6. Dataset multi-campagnes, provenance et versions

~~~mermaid
flowchart TB
  C1["Campagne ORQELYA"] --> S1["DatasetSource A"]
  C2["Campagne Université"] --> S2["DatasetSource B"]
  C3["Campagne Entreprise"] --> S3["DatasetSource C"]
  S1 --> DS["Dataset administré par un workspace"]
  S2 --> DS
  S3 --> DS
  CO1["Éléments acceptés A"] --> L1["DatasetRecordSource"]
  CO2["Éléments acceptés B"] --> L2["DatasetRecordSource"]
  CO3["Éléments acceptés C"] --> L3["DatasetRecordSource"]
  L1 --> DS
  L2 --> DS
  L3 --> DS
  DS --> RECORDS["DatasetRecord avec provenance et droits"]
  RECORDS --> SNAP["Composition et manifeste figés"]
  SNAP --> V1["Version 1.0 + manifeste + VersionRightsSnapshot"]
  SNAP --> V2["Version 1.1 + manifeste + VersionRightsSnapshot"]
  V1 --> R1["Release 1.0"]
  V2 --> R2["Release 1.1"]
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  class C1,C2,C3,S1,S2,S3 campaign
  class CO1,CO2,CO3,L1,L2,L3 contribution
  class DS,RECORDS,SNAP dataset
  class V1,V2,R1,R2 distribution
~~~

**Règles :** un workspace responsable unique au MVP ; provenance par enregistrement ; contrôle des droits avant intégration ; version validée immuable et munie d'un manifeste reproductible ; toute évolution crée une nouvelle version ; la publication est portée par une release distincte.

### 6.1 Chaîne de provenance d'un enregistrement

~~~mermaid
flowchart LR
  DR["DatasetRecord"] --> DRS["DatasetRecordSource"]
  DRS --> CI["ContributionItem"]
  DRS --> CR["ContributionRevision"]
  DRS --> CA["ContributionAsset (optionnel)"]
  DRS --> TRUN["TransformationRun"]
  TRUN --> TV["TransformationVersion"]
  DRS --> PSE["ProvenanceStatusEvent (append-only)"]
  TRUN --> PSE
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  class DR,DRS,TRUN,TV dataset
  class CI,CR,CA contribution
  class PSE governance
~~~

Chaque source est immuable et rattachée à l'item, la révision et l'asset exacts. Une transformation combine plusieurs sources via un même `TransformationRun` et une `TransformationVersion` identifiée ; les événements de restriction ou d'invalidation sont ajoutés sans supprimer les sources.

### 6.2 Cycle de vie d'une version et d'une release

~~~mermaid
flowchart LR
  VD["Version brouillon"] --> VV["Version validée — figée et immuable"]
  VV --> VA["Version archivée"]
  VV --> RD["Release brouillon"]
  RD --> RP["Release publiée"]
  RP --> RS["Release suspendue"]
  RS --> RP
  RS --> RW["Release retirée"]
  RP --> RW
  RP --> RSUP["Release superseded"]
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class VD,VV,VA dataset
  class RD,RP distribution
  class RS,RW,RSUP risk
~~~

**Règles :** une version validée n'est jamais réécrite ; une release référence une version exacte, une licence et des conditions de distribution ; suspendre ou retirer une release ne supprime pas la version. Une restriction ultérieure est signalée par un `DatasetVersionRecordStatusEvent` append-only ; une correction crée une nouvelle version et une nouvelle release.

## 7. Distribution et contrôle des droits

~~~mermaid
flowchart TD
  A["Demande de distribution"] --> B["Identifier release, version exacte et manifeste"]
  B --> C["Vérifier le manifeste et identifier destinataire, finalité, territoire et actions demandées"]
  C --> D["Évaluer chaque enregistrement : RightsGrant, UsageRestriction, RightsEvidence, DatasetVersionRecordStatusEvent, consentement"]
  D --> E{"Tous les enregistrements sont-ils autorisés ?"}
  E -->|"Non (même un seul)"| F["Bloquer l'export et lister les motifs — aucune exclusion silencieuse"]
  E -->|"Oui"| G{"Mode de distribution"}
  G -->|"Privé"| H["Accès nominatif / organisationnel"]
  G -->|"Sous licence"| I["Accepter les conditions"]
  G -->|"Ouvert"| J["Vérifier licence ouverte et restrictions"]
  H --> K["Créer AccessGrant / UsageGrant"]
  I --> K
  J --> K
  K --> L["Produire un export contrôlé"]
  L --> M["Tracer livraison et obligations"]
  F --> N["Décision motivée et auditée"]
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B,C dataset
  class G,H,I,J,K,L,M distribution
  class D,E governance
  class F,N risk
~~~

**Principe :** un accès technique ne remplace pas une autorisation juridique. Le commanditaire financeur ne reçoit aucun droit implicite non prévu par un accord applicable.

## 8. Permissions et séparation des workspaces

~~~mermaid
flowchart TB
  U["Compte utilisateur"] --> M1["Membership — Workspace A"]
  U --> M2["Membership — Workspace B"]
  M1 --> R1["Rôles et permissions A"]
  M2 --> R2["Rôles et permissions B"]
  R1 --> CA["Campagnes A"]
  R1 --> DA["Datasets administrés A"]
  R2 --> CB["Campagnes B"]
  R2 --> DB["Datasets administrés B"]
  PLATFORM["Permissions plateforme séparées"] -.-> U
  CA --> GUARD["Contrôle serveur : identité + workspace + ressource + action"]
  DA --> GUARD
  CB --> GUARD
  DB --> GUARD
  GUARD --> CHECK{"Autorisé ?"}
  CHECK -->|"Oui"| ALLOW["Exécuter et auditer"]
  CHECK -->|"Non"| DENY["Refuser et journaliser"]
  classDef identity fill:#DBEAFE,stroke:#2563EB,color:#1E3A8A,stroke-width:1.5px
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class U,M1,M2,R1,R2 identity
  class CA,CB campaign
  class DA,DB dataset
  class PLATFORM,GUARD,CHECK,ALLOW governance
  class DENY risk
~~~

Les rôles sont contextualisés par membership. Une permission d'un workspace n'est pas réutilisable implicitement dans un autre. Les opérations sensibles vérifient également le workspace responsable de la ressource.

## 9. Chaîne de confiance d'un enregistrement

~~~mermaid
flowchart LR
  A["Source et collecte"] --> B["Consentement / base juridique"]
  B --> C["Contribution et révision"]
  C --> D["Contrôles automatiques"]
  D --> E["Décision humaine"]
  E --> F["Enregistrement du dataset"]
  F --> G["Version du dataset"]
  G --> H["Publication et licence"]
  H --> I["Livraison au destinataire"]
  AUDIT["Événements d'audit"] -.-> A
  AUDIT -.-> C
  AUDIT -.-> D
  AUDIT -.-> E
  AUDIT -.-> G
  AUDIT -.-> I
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  class A,B,C contribution
  class D,E quality
  class F,G dataset
  class H,I distribution
  class AUDIT governance
~~~

Cette chaîne doit être vérifiable pour chaque enregistrement livré, dans les limites des obligations de confidentialité et de protection des personnes.

## 10. Retrait et demandes des personnes concernées

~~~mermaid
flowchart TD
  A["Demande ou retrait de consentement"] --> B["Créer DataSubjectRequest / ConsentWithdrawal"]
  B --> C["Vérifier l'identité et qualifier la demande"]
  C --> D["Localiser items, révisions, records et versions via la provenance"]
  D --> E{"La donnée est-elle dans une version publiée ?"}
  E -->|"Non"| F["Marquer l'item / record restreint et bloquer les usages futurs"]
  E -->|"Oui"| G["Suspendre les distributions futures et signaler la release + DatasetVersionRecordStatusEvent"]
  G --> H["Créer une nouvelle version sans l'enregistrement ou avec remplacement autorisé"]
  F --> I["Mettre à jour ConsentRecord / LegalBasis et auditer"]
  H --> I
  I --> J["Traiter les exemplaires déjà distribués selon les obligations applicables"]
  J --> K["Clôturer la demande avec preuve de résolution"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B contribution
  class C,D,E,I governance
  class F,G,H dataset
  class J,K risk
~~~

**Règles :** une version publiée n'est jamais réécrite ; la correction passe par une nouvelle version et une release éventuellement suspendue ou retirée. Le `ConsentRecord` et l'historique sont conservés, le retrait est daté et la demande est tracée jusqu'à sa clôture.

## 11. Questions de revue pour les collaborateurs

Merci de commenter directement la PR en faisant référence aux identifiants suivants.

| ID | Sujet | Question à trancher |
|---|---|---|
| REV-01 | Workspace propriétaire | Un workspace responsable unique suffit-il au MVP ? |
| REV-02 | Commanditaire | Le sponsor doit-il être une organisation, une personne morale, ou les deux ? |
| REV-03 | Revue | Une seule décision reviewer suffit-elle pour toutes les catégories de données ? |
| REV-04 | Recours | Qui examine un recours et dans quel délai ? |
| REV-05 | Rémunération | Un payable par contribution suffit-il au MVP ? |
| REV-06 | Paiements | Une tentative règle-t-elle un item de lot ou plusieurs items ? |
| REV-07 | Dataset | Le couple DatasetRecord / DatasetVersionRecord exprime-t-il le versionnement voulu ? |
| REV-08 | Provenance | Quelles métadonnées sont obligatoires pour texte, audio, image et vidéo ? |
| REV-09 | Droits | Quels droits vérifier au niveau dataset, version ou enregistrement ? |
| REV-10 | Retrait | Comment traiter un retrait lorsque la donnée est présente dans plusieurs versions publiées ? |
| REV-11 | Multi-workspace | L'administration partagée doit-elle rester hors MVP ? |
| REV-12 | Audit | Quels événements doivent être inaltérables et combien de temps les conserver ? |

## 12. Limites et suite

- Aucun schéma physique de base de données n'est défini.
- Aucune technologie, ORM, file de messages ou solution de stockage n'est choisie.
- Les cardinalités et états doivent être validés par les collaborateurs.
- Les contraintes juridiques seront examinées selon les juridictions, les données et les contrats réels.
- Après revue : stabiliser le MCD, le dictionnaire de données, les transitions et les tests métier.
- Ne pas commencer l'implémentation avant validation des points bloquants.
