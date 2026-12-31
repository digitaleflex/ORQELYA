# ORQELYA — Business and Domain Diagram Atlas

**Version:** 1.5 — decisions #3 to #11 integrated
**Status:** Conceptual diagrams for analysis; not directly implementation-ready
**Reference:** [Domain Functional Specification](DOMAIN_SPECIFICATION.md)

> All diagrams below use Mermaid with color classes. GitHub renders them directly in Markdown. Colors distinguish business domains, not priority levels.

## Color legend

| Color | Domain |
|---|---|
| Blue | Identity, users and workspaces |
| Purple | Campaigns and funding |
| Pink | Contributions and assets |
| Amber | Quality checks and human review |
| Green | Compensation and ledger |
| Teal | Datasets, versions and provenance |
| Orange | Distribution and grants |
| Gray | Governance and audit |
| Red | Blocked, rejected or risk |

These representations are conceptual. Proposed cardinalities must be validated before creating the relational schema.

## 1. Domain overview and major flows

~~~mermaid
flowchart LR
  sponsor["Sponsor"] --> campaign["Campaign"]
  workspace["Responsible workspace"] --> campaign
  contributor["Contributor"] --> contribution["Contribution"]
  campaign --> task["Tasks and rules"]
  task --> contribution
  contribution --> checks["Automated checks"]
  checks --> review["Human review"]
  review -->|Accepted| payable["Payable"]
  review -->|Changes requested| revision["New revision"]
  review -->|Rejected| rejected["Reasoned rejection"]
  revision --> contribution
  payable --> batch["Payment batch"]
  batch --> payment["Payment and reconciliation"]
  campaign --> source["Dataset source"]
  source --> dataset["Dataset"]
  contribution --> datasetLink["Contribution-to-dataset link"]
  datasetLink --> dataset
  dataset --> version["Frozen version"]
  version --> release["Release"]
  release --> distribution["Controlled distribution"]
  rights["Rights, consent, provenance"] -.-> contribution
  rights -.-> dataset
  audit["Audit and security"] -.-> review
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

## 2. Conceptual entity and relationship model (CDM)

This map makes the core entities and associative relationships visible. It is not yet a SQL schema: keys, constraints and exact cardinalities will be defined in the data dictionary.

~~~mermaid
flowchart TB
  subgraph ID["Identity and organizations"]
    U["User"]
    W["Workspace"]
    M["Membership"]
    ROLE["Role / Permission"]
    U -->|"1:N"| M
    W -->|"1:N"| M
    M -->|"grants"| ROLE
  end
  subgraph CAM["Campaigns"]
    C["Campaign"]
    SP["Sponsor"]
    CS["CampaignSponsor"]
    CT["CampaignTask"]
    CMA["CampaignManagerAssignment"]
    CAG["CampaignAccessGrant"]
    CRV["CampaignRuleVersion"]
    VRULE["ValidationRuleSetVersion"]
    COMPV["CompensationRuleVersion"]
    U -->|"1:N creator"| C
    W -->|"0:N initiator"| C
    U -->|"0:N initiator"| C
    W -->|"1:N (single per campaign)"| C
    C -->|"1:N"| CT
    C -->|"1:N"| CS
    SP -->|"1:N"| CS
    C -->|"1:N"| CMA
    U -->|"0:N manager"| CMA
    C -->|"1:N"| CAG
    C -->|"1:N"| CRV
    C -->|"1:N"| VRULE
    C -->|"1:N"| COMPV
    CT -->|"0:N"| VRULE
    CT -->|"0:N"| COMPV
  end
  subgraph CON["Contributions, evidence and people"]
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
    U -->|"1:N author"| CO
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
  subgraph QUA["Quality and review"]
    RUN["ValidationRun"]
    RESULT["ValidationResult"]
    VRULE -->|"0:N executed"| RUN
    ASSIGN["ReviewAssignment"]
    REVIEW["Review / ReviewDecision"]
    ELIG["ReviewerEligibility"]
    COI["ConflictOfInterestDeclaration"]
    APPEAL["Appeal"]
    REV -->|"1:N"| RUN
    RUN -->|"1:N"| RESULT
    REV -->|"1:N"| ASSIGN
    ASSIGN -->|"1:N attempts"| REVIEW
    U -->|"1:N reviewer"| REVIEW
    U -->|"0:N"| ELIG
    ELIG -->|"0:N"| ASSIGN
    U -->|"0:N declarations"| COI
    COI -->|"0:N recusals"| ASSIGN
    REVIEW -->|"0:N appeals"| APPEAL
    APPEAL -->|"0:N new rounds"| ASSIGN
  end
  subgraph FIN["Compensation"]
    PAYABLE["Payable"]
    LEDGER["LedgerEntry"]
    BATCH["PaymentBatch"]
    BITEM["PaymentBatchItem"]
    ATTEMPT["PaymentAttempt"]
    SETTLE["Settlement"]
    RECON["PaymentReconciliation"]
    REVERSAL["PaymentReversal"]
    CITEM -->|"0:1 if accepted"| PAYABLE
    U -->|"1:N beneficiary"| PAYABLE
    COMPV -->|"0:N applied"| PAYABLE
    PAYABLE -->|"1:N"| LEDGER
    BATCH -->|"1:N"| BITEM
    PAYABLE -->|"0:N history"| BITEM
    BITEM -->|"1:N"| ATTEMPT
    BITEM -->|"0:1 confirmed"| SETTLE
    SETTLE -->|"0:N"| RECON
    SETTLE -->|"0:N"| REVERSAL
    REVERSAL -->|"0:N"| LEDGER
  end
  subgraph DATA["Datasets and versions"]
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
    W -->|"1:N responsible workspace"| DS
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
    RGRANT -->|"1:N evidence"| REVID
    UREST -->|"0:N evidence"| REVID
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
  subgraph GOV["Governance"]
    AUDIT["AuditEvent"]
    U -->|"1:N actor"| AUDIT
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

### Modeling decisions and assumptions

1. CampaignSponsor, DatasetSource, DatasetRecordSource and DatasetVersionRecord are explicit associative entities.
2. One responsible workspace administers a dataset in the MVP; several campaigns may supply it.
3. DatasetVersionRecord freezes the records present in a given version.
4. PaymentBatchItem links an amount due to a batch and makes attempts traceable.
5. **Decided (#3):** a Contribution belongs to a single CampaignTask and contains 1..N ContributionItem; the item carries revisions, decisions, dataset integration and compensation.
6. **Decided (#3):** at most one active Payable per accepted and eligible ContributionItem (0..1); several payables are therefore possible per contribution.
7. **Decided (#5):** User (contributor), DataSubject and legal-basis/consent evidence are distinct entities; ConsentCoverage links a consent to one or more items.
8. **Decided (#5):** ConsentRecord and ConsentWithdrawal do not delete history; a published version containing a withdrawn record is never rewritten, a new version is produced.
9. **Decided (#4):** a DatasetRecord has 1..N append-only DatasetRecordSource records, each pointing to a precise item, revision and, where relevant, asset; transformations are versioned (TransformationVersion) and executed (TransformationRun).
10. **Decided (#6):** a Payable belongs to a single active batch, without splitting; a PaymentAttempt targets a single PaymentBatchItem; a single confirmed Settlement per item guarantees idempotence.
11. **Decided (#7):** rights cover access/processing/redistribution/commercial_exploitation; effective authorization is the intersection of source rights and restrictions; VersionRightsSnapshot freezes authorizations per version; RightsEvaluation blocks export if a single record fails.
12. **Decided (#8):** a campaign has a single responsible workspace, distinct creator and initiator, 0..N sponsors; managers and access to results are explicit (CampaignManagerAssignment, CampaignAccessGrant); funding grants no right.
13. **Decided (#9):** rules exist as immutable versions (CampaignRuleVersion, ValidationRuleSetVersion, CompensationRuleVersion); a new version is non-retroactive and applies only to contributions created after its effective date; each ValidationRun and each Payable keep the exact version applied.
14. **Decided (#11):** DatasetVersion is a complete snapshot with a single DatasetVersionManifest; a validated version is immutable; DatasetRelease is distinct (exact version + license + conditions) and can be suspended or withdrawn without deleting the version; DatasetVersionRecordStatusEvent flags restrictions on a past version; a correction creates a new version and a new release.
15. **Decided (#10):** each review is linked to a ReviewAssignment and a precise ContributionRevision; ReviewerEligibility checks authorizations; the author, the campaign manager, a sponsor and any conflicted person are excluded; 1 reviewer by default, 2 if the versioned policy requires it, with a tie-breaker in case of disagreement; ConflictOfInterestDeclaration leads to recusal and reassignment; Appeal creates a new independent round without erasing the initial decision.

## 3. Campaign lifecycle

~~~mermaid
flowchart LR
  A["Draft"] --> B["Configured"]
  B -->|"Conditions satisfied"| C["Open"]
  B -->|"Correction"| A
  C -->|"Authorized pause"| D["Paused"]
  D -->|"Authorized resume"| C
  C -->|"Target or deadline reached"| E["Completed"]
  D -->|"Closure decision"| E
  A -->|"Authorized cancellation"| F["Cancelled"]
  B -->|"Authorized cancellation"| F
  C -->|"Exceptional closure"| F
  E --> G["Archived"]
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

**Guardrails:** no opening without a responsible workspace, contribution rules, quality criteria, compensation terms, a coherent budget and documented rights conditions.

## 4. Contribution workflow and hybrid validation

~~~mermaid
flowchart TD
  A["Submission received"] --> B["Create items and an immutable revision per item"]
  B --> C["Automated checks"]
  C --> D{"Check outcome"}
  D -->|"Blocking failure"| E["Changes requested"]
  D -->|"Warning"| F["Human review with alert"]
  D -->|"Passed"| G["Review queue"]
  F --> H["Authorized reviewer"]
  G --> H
  H --> I{"Human decision"}
  I -->|"Accept"| J["Item / revision accepted"]
  I -->|"Reject"| K["Reasoned rejection"]
  I -->|"Revise"| E
  E --> L["New revision"]
  L --> C
  K --> M["Possible appeal"]
  J --> N["Compensation / dataset eligibility"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef success fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B,L contribution
  class C,D,F,G,H,I quality
  class J,N success
  class E,K,M risk
~~~

**Invariants:** the final decision is human; the reviewer is authorized, assigned and conflict-free, and cannot approve their own contribution; each decision applies to an item and references the exact revision and its reason; an appeal creates a new round without erasing the initial decision; a correction creates a new revision; automated results are kept.

### 4.1 Human review, conflicts of interest and appeals

~~~mermaid
flowchart TD
  A["Revision to examine"] --> B["Read the versioned review policy: 1 or 2 reviewers depending on category/risk"]
  B --> C["Select an eligible reviewer (ReviewerEligibility)"]
  C --> D{"Exclusion or conflict of interest?"}
  D -->|"Yes"| E["Declare ConflictOfInterestDeclaration, recuse and reassign"]
  E --> C
  D -->|"No"| F["ReviewAssignment + Review on the exact revision"]
  F --> G{"Required number of reviewers reached?"}
  G -->|"No"| C
  G -->|"Yes"| H{"Decisions in agreement?"}
  H -->|"No (double review)"| I["Independent tie-breaker"]
  H -->|"Yes"| J["Reasoned ReviewDecision"]
  I --> J
  J --> K{"Reasoned appeal within the deadline?"}
  K -->|"No"| L["Final decision"]
  K -->|"Yes"| M["Appeal + new independent ReviewAssignment"]
  M --> N["New ReviewDecision; initial decision kept"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef success fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,F contribution
  class B,C,D,E,G,H,I,J,K,M quality
  class L,N success
~~~

**Guardrails:** a reviewer must be authorized and explicitly assigned to the exact revision; they cannot be the author, the campaign manager, a sponsor or a conflicted person; a declared conflict leads to recusal and reassignment; a reasoned appeal creates a new independent round without erasing the initial decision.

## 5. Batch compensation lifecycle

~~~mermaid
flowchart LR
  A["Accepted item"] --> B["Check eligibility"]
  B --> C["Calculate using applicable pay scale"]
  C --> D["Create Payable"]
  D --> E["Eligible amount due"]
  E --> F["Select for batch"]
  F --> G["PaymentBatch"]
  G --> H["PaymentBatchItem"]
  H --> I["PaymentAttempt — idempotency key"]
  I --> J{"Outcome"}
  J -->|"Success"| K["Settlement + PaymentReconciliation"]
  J -->|"Failure"| L["Failure to resolve"]
  J -->|"Unknown"| R["Mandatory reconciliation"]
  R --> M
  L --> M["Controlled new attempt"]
  M --> I
  K --> N["Payable settled"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A contribution
  class B,C,D,E,F,G,H,K,N money
  class I,J quality
  class L,M,R risk
~~~

**Financial controls:** explicit currency, versioned pay scale, explainable calculation, single settlement, idempotent attempts, reconciliation and adjustment ledger. Creating a batch does not mean paying.

## 6. Multi-campaign dataset, provenance and versions

~~~mermaid
flowchart TB
  C1["ORQELYA campaign"] --> S1["DatasetSource A"]
  C2["University campaign"] --> S2["DatasetSource B"]
  C3["Company campaign"] --> S3["DatasetSource C"]
  S1 --> DS["Dataset administered by one workspace"]
  S2 --> DS
  S3 --> DS
  CO1["Accepted items A"] --> L1["DatasetRecordSource"]
  CO2["Accepted items B"] --> L2["DatasetRecordSource"]
  CO3["Accepted items C"] --> L3["DatasetRecordSource"]
  L1 --> DS
  L2 --> DS
  L3 --> DS
  DS --> RECORDS["DatasetRecord with provenance and rights"]
  RECORDS --> SNAP["Frozen composition and manifest"]
  SNAP --> V1["Version 1.0 + manifest + VersionRightsSnapshot"]
  SNAP --> V2["Version 1.1 + manifest + VersionRightsSnapshot"]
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

**Rules:** a single responsible workspace in the MVP; provenance per record; rights checks before integration; validated version immutable and provided with a reproducible manifest; every change creates a new version; publication is carried by a separate release.

### 6.1 Provenance chain of a record

~~~mermaid
flowchart LR
  DR["DatasetRecord"] --> DRS["DatasetRecordSource"]
  DRS --> CI["ContributionItem"]
  DRS --> CR["ContributionRevision"]
  DRS --> CA["ContributionAsset (optional)"]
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

Each source is immutable and attached to the exact item, revision and asset. A transformation combines several sources through the same `TransformationRun` and an identified `TransformationVersion`; restriction or invalidation events are added without deleting sources.

### 6.2 Version and release lifecycle

~~~mermaid
flowchart LR
  VD["Draft version"] --> VV["Validated version — frozen and immutable"]
  VV --> VA["Archived version"]
  VV --> RD["Draft release"]
  RD --> RP["Published release"]
  RP --> RS["Suspended release"]
  RS --> RP
  RS --> RW["Withdrawn release"]
  RP --> RW
  RP --> RSUP["Superseded release"]
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class VD,VV,VA dataset
  class RD,RP distribution
  class RS,RW,RSUP risk
~~~

**Rules:** a validated version is never rewritten; a release references an exact version, a license and distribution conditions; suspending or withdrawing a release does not delete the version. A later restriction is flagged by an append-only `DatasetVersionRecordStatusEvent`; a correction creates a new version and a new release.

## 7. Distribution and rights checks

~~~mermaid
flowchart TD
  A["Distribution request"] --> B["Identify release, exact version and manifest"]
  B --> C["Check the manifest and identify recipient, purpose, territory and requested actions"]
  C --> D["Evaluate each record: RightsGrant, UsageRestriction, RightsEvidence, DatasetVersionRecordStatusEvent, consent"]
  D --> E{"Are all records authorized?"}
  E -->|"No (even a single one)"| F["Block the export and list reasons — no silent exclusion"]
  E -->|"Yes"| G{"Distribution mode"}
  G -->|"Private"| H["Named / organizational access"]
  G -->|"Licensed"| I["Accept conditions"]
  G -->|"Open"| J["Check open license and restrictions"]
  H --> K["Create AccessGrant / UsageGrant"]
  I --> K
  J --> K
  K --> L["Produce a controlled export"]
  L --> M["Trace delivery and obligations"]
  F --> N["Reasoned and audited decision"]
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B,C dataset
  class G,H,I,J,K,L,M distribution
  class D,E governance
  class F,N risk
~~~

**Principle:** technical access does not replace legal permission. A funding sponsor receives no implied rights beyond those provided by an applicable agreement.

## 8. Permission scope and workspace isolation

~~~mermaid
flowchart TB
  U["User account"] --> M1["Membership — Workspace A"]
  U --> M2["Membership — Workspace B"]
  M1 --> R1["Roles and permissions A"]
  M2 --> R2["Roles and permissions B"]
  R1 --> CA["Campaigns A"]
  R1 --> DA["Administered datasets A"]
  R2 --> CB["Campaigns B"]
  R2 --> DB["Administered datasets B"]
  PLATFORM["Separate platform-level permissions"] -.-> U
  CA --> GUARD["Server-side check: identity + workspace + resource + action"]
  DA --> GUARD
  CB --> GUARD
  DB --> GUARD
  GUARD --> CHECK{"Authorized?"}
  CHECK -->|"Yes"| ALLOW["Execute and audit"]
  CHECK -->|"No"| DENY["Deny and log"]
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

Roles are scoped to membership. A permission from one workspace is not implicitly reusable in another. Sensitive operations also verify the resource's responsible workspace.

## 9. Record trust chain

~~~mermaid
flowchart LR
  A["Source and collection"] --> B["Consent / legal basis"]
  B --> C["Contribution and revision"]
  C --> D["Automated checks"]
  D --> E["Human decision"]
  E --> F["Dataset record"]
  F --> G["Dataset version"]
  G --> H["Release and license"]
  H --> I["Delivery to recipient"]
  AUDIT["Audit events"] -.-> A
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

This chain must be verifiable for every delivered record, within confidentiality and personal-data protection obligations.

## 10. Withdrawal and data-subject requests

~~~mermaid
flowchart TD
  A["Request or consent withdrawal"] --> B["Create DataSubjectRequest / ConsentWithdrawal"]
  B --> C["Verify identity and qualify the request"]
  C --> D["Locate items, revisions, records and versions through provenance"]
  D --> E{"Is the data in a published version?"}
  E -->|"No"| F["Mark item / record restricted and block future uses"]
  E -->|"Yes"| G["Suspend future distributions and flag release + DatasetVersionRecordStatusEvent"]
  G --> H["Create a new version without the record or with an authorized replacement"]
  F --> I["Update ConsentRecord / LegalBasis and audit"]
  H --> I
  I --> J["Handle copies already distributed according to applicable obligations"]
  J --> K["Close the request with evidence of resolution"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef governance fill:#E2E8F0,stroke:#64748B,color:#1E293B,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A,B contribution
  class C,D,E,I governance
  class F,G,H dataset
  class J,K risk
~~~

**Rules:** a published version is never rewritten; correction goes through a new version and a release that may be suspended or withdrawn. The `ConsentRecord` and the history are kept, the withdrawal is dated and the request is traced until closure.

## 11. Review questions for collaborators

Please comment directly in the PR using the following identifiers.

| ID | Topic | Question to resolve |
|---|---|---|
| REV-01 | Owner workspace | Is a single responsible workspace sufficient for the MVP? |
| REV-02 | Sponsor | Should a sponsor be an organization, a legal person, or both? |
| REV-03 | Review | Is one reviewer decision enough for every data category? |
| REV-04 | Appeals | Who examines an appeal and within what time limits? |
| REV-05 | Compensation | Is one payable per contribution sufficient for the MVP? |
| REV-06 | Payments | Does one attempt settle one batch item or several items? |
| REV-07 | Dataset | Does the DatasetRecord / DatasetVersionRecord pair express the intended versioning? |
| REV-08 | Provenance | Which metadata is mandatory for text, audio, image and video? |
| REV-09 | Rights | Which rights should be checked at dataset, version or record level? |
| REV-10 | Withdrawal | How should a withdrawal be handled when the data appears in several published versions? |
| REV-11 | Multi-workspace | Should shared administration remain out of the MVP? |
| REV-12 | Audit | Which events must be immutable, and for how long should they be retained? |

## 12. Limits and next steps

- No physical database schema is defined.
- No technology, ORM, message queue or storage solution is chosen.
- Cardinalities and states must be validated by collaborators.
- Legal constraints will be examined according to actual jurisdictions, data and contracts.
- After review: stabilize the CDM, the data dictionary, transitions and business tests.
- Do not begin implementation before blocking points are validated.
