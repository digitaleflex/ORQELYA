# ORQELYA — Business and Domain Diagram Atlas

**Version:** 1.0 — proposal for collaborative review  
**Status:** Conceptual diagrams for analysis; not directly implementation-ready  
**Reference:** [Domain Functional Specification](DOMAIN_SPECIFICATION.md)

> All diagrams use Mermaid with color classes. GitHub renders them directly in Markdown. Colors distinguish business domains, not priority or status levels.

## Color legend

| Color | Domain |
|---|---|
| Blue | Identity, users, and workspaces |
| Purple | Campaigns and funding |
| Pink | Contributions and assets |
| Amber | Quality checks and human review |
| Green | Compensation and ledger |
| Teal | Datasets, versions, and provenance |
| Orange | Distribution and grants |
| Gray | Governance and audit |
| Red | Blocked, rejected, or unresolved risk |

These are conceptual representations. Proposed cardinalities must be validated before creating a relational schema.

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
  dataset --> version["Immutable version"]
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

This map makes the core entities and associative relationships visible. It is not yet a SQL schema: keys, constraints, and exact cardinalities will be defined in the data dictionary.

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
    W -->|"1:N responsible"| C
    C -->|"1:N"| CT
    C -->|"1:N"| CS
    SP -->|"1:N"| CS
  end
  subgraph CON["Contributions and evidence"]
    CO["Contribution"]
    REV["ContributionRevision"]
    ASSET["ContributionAsset"]
    PROV["ProvenanceRecord"]
    CONS["ConsentRecord"]
    U -->|"1:N author"| CO
    C -->|"1:N receives"| CO
    CO -->|"1:N"| REV
    CO -->|"1:N"| ASSET
    CO -->|"1:N"| PROV
    CO -->|"0:N when required"| CONS
  end
  subgraph QUA["Quality and review"]
    RUN["ValidationRun"]
    RESULT["ValidationResult"]
    ASSIGN["ReviewAssignment"]
    REVIEW["Review / ReviewDecision"]
    REV -->|"1:N"| RUN
    RUN -->|"1:N"| RESULT
    CO -->|"1:N"| ASSIGN
    ASSIGN -->|"1:N attempts"| REVIEW
    U -->|"1:N reviewer"| REVIEW
  end
  subgraph FIN["Compensation"]
    PAYABLE["Payable"]
    LEDGER["LedgerEntry"]
    BATCH["PaymentBatch"]
    ITEM["PaymentBatchItem"]
    PAYMENT["Payment"]
    CO -->|"0:1 in MVP"| PAYABLE
    U -->|"1:N beneficiary"| PAYABLE
    PAYABLE -->|"1:N"| LEDGER
    BATCH -->|"1:N"| ITEM
    PAYABLE -->|"1:N possible history"| ITEM
    ITEM -->|"0:N attempts"| PAYMENT
  end
  subgraph DATA["Datasets and versions"]
    DS["Dataset"]
    SOURCE["DatasetSource"]
    LINK["DatasetContribution"]
    DV["DatasetVersion"]
    DR["DatasetRecord"]
    DVR["DatasetVersionRecord"]
    LIC["DatasetLicense"]
    REL["DatasetRelease"]
    W -->|"1:N responsible workspace"| DS
    DS -->|"1:N"| SOURCE
    C -->|"1:N"| SOURCE
    DS -->|"1:N"| LINK
    CO -->|"1:N"| LINK
    DS -->|"1:N"| DV
    DS -->|"1:N"| DR
    DV -->|"N:N through"| DVR
    DR -->|"N:N through"| DVR
    DS -->|"1:N"| LIC
    DV -->|"1:N"| REL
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
  class U,W,M,ROLE identity
  class C,SP,CS,CT campaign
  class CO,REV,ASSET,PROV,CONS contribution
  class RUN,RESULT,ASSIGN,REVIEW quality
  class PAYABLE,LEDGER,BATCH,ITEM,PAYMENT money
  class DS,SOURCE,LINK,DV,DR,DVR,LIC dataset
  class REL,REQ,REC,GRANT,USAGE,EXPORT distribution
  class AUDIT governance
~~~

### Modeling assumptions to validate

1. CampaignSponsor, DatasetSource, DatasetContribution, PaymentBatchItem, and DatasetVersionRecord are explicit associative entities.
2. One responsible workspace administers a dataset in the MVP; multiple campaigns may supply it.
3. DatasetVersionRecord freezes the records included in a given version.
4. PaymentBatchItem links a payable to a batch and supports traceable payment attempts.
5. Contribution → Payable is proposed as 0..1 for the MVP. Partial or multiple compensation requires an explicit model extension.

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

**Guardrails:** a campaign cannot open without a responsible workspace, contribution rules, quality criteria, compensation terms, a coherent budget, and documented rights conditions.

## 4. Contribution workflow and hybrid validation

~~~mermaid
flowchart TD
  A["Submission received"] --> B["Create immutable revision"]
  B --> C["Automated checks"]
  C --> D{"Check outcome"}
  D -->|"Blocking failure"| E["Changes requested"]
  D -->|"Warning"| F["Human review with alert"]
  D -->|"Passed"| G["Review queue"]
  F --> H["Authorized reviewer"]
  G --> H
  H --> I{"Human decision"}
  I -->|"Accept"| J["Contribution accepted"]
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

**Invariants:** final acceptance is human; the reviewer must be authorized and cannot approve their own contribution; every decision references the revision and rationale; automated results are retained.

## 5. Batch compensation lifecycle

~~~mermaid
flowchart LR
  A["Contribution accepted"] --> B["Check eligibility"]
  B --> C["Calculate using applicable rate"]
  C --> D["Create Payable"]
  D --> E["Eligible payable"]
  E --> F["Select for batch"]
  F --> G["PaymentBatch"]
  G --> H["PaymentBatchItem"]
  H --> I["Execute payment"]
  I --> J{"Outcome"}
  J -->|"Success"| K["Reconciliation confirmed"]
  J -->|"Failure"| L["Failure to resolve"]
  L --> M["Controlled retry"]
  M --> I
  K --> N["Payable settled"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A contribution
  class B,C,D,E,F,G,H,K,N money
  class I,J quality
  class L,M risk
~~~

**Financial controls:** explicit currency, versioned rate, explainable calculation, single settlement, idempotent attempts, reconciliation, and adjustment ledger. Creating a batch is not payment execution.

## 6. Multi-campaign dataset, provenance, and versioning

~~~mermaid
flowchart TB
  C1["ORQELYA campaign"] --> S1["DatasetSource A"]
  C2["University campaign"] --> S2["DatasetSource B"]
  C3["Company campaign"] --> S3["DatasetSource C"]
  S1 --> DS["Dataset administered by one workspace"]
  S2 --> DS
  S3 --> DS
  CO1["Accepted contributions A"] --> L1["DatasetContribution"]
  CO2["Accepted contributions B"] --> L2["DatasetContribution"]
  CO3["Accepted contributions C"] --> L3["DatasetContribution"]
  L1 --> DS
  L2 --> DS
  L3 --> DS
  DS --> RECORDS["Records with provenance and rights"]
  RECORDS --> SNAP["Frozen selection"]
  SNAP --> V1["Version 1.0"]
  SNAP --> V2["Version 1.1"]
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

**Rules:** one responsible workspace in the MVP; provenance per record; rights checks before inclusion; released versions are immutable; every change creates a new version.

## 7. Distribution and rights checks

~~~mermaid
flowchart TD
  A["Distribution request"] --> B["Identify dataset and exact version"]
  B --> C["Identify recipient and purpose"]
  C --> D["Check provenance, consent, and licenses"]
  D --> E{"Do rights permit this use?"}
  E -->|"No"| F["Reject or remediate"]
  E -->|"Yes"| G{"Distribution mode"}
  G -->|"Private"| H["Named / organization access"]
  G -->|"Licensed"| I["Accept applicable terms"]
  G -->|"Open"| J["Check open license and restrictions"]
  H --> K["Create AccessGrant / UsageGrant"]
  I --> K
  J --> K
  K --> L["Generate controlled export"]
  L --> M["Record delivery and obligations"]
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

**Principle:** technical access does not replace legal permission. A funding sponsor receives no implied rights beyond those granted by an applicable agreement.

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

Roles are scoped to membership. A permission from one workspace must not be implicitly reusable in another. Sensitive operations must also verify the resource's responsible workspace.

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

This chain should be verifiable for every delivered record, within confidentiality and data-protection obligations.

## 10. Collaborator review checklist

Please comment directly in the PR using these identifiers.

| ID | Topic | Question to resolve |
|---|---|---|
| REV-01 | Dataset workspace | Is one responsible workspace sufficient for the MVP? |
| REV-02 | Sponsor | Should a sponsor be an organization, a legal person, or both? |
| REV-03 | Review | Is one reviewer decision enough for every data category? |
| REV-04 | Appeals | Who examines appeals and within what time limits? |
| REV-05 | Compensation | Is one payable per contribution sufficient for the MVP? |
| REV-06 | Payments | Does one payment attempt settle one batch item or multiple items? |
| REV-07 | Dataset | Does DatasetRecord / DatasetVersionRecord express the intended version model? |
| REV-08 | Provenance | Which metadata is mandatory for text, audio, image, and video? |
| REV-09 | Rights | Which rights must be checked at dataset, version, or record level? |
| REV-10 | Withdrawal | How should withdrawal work when a record appears in multiple released versions? |
| REV-11 | Multi-workspace | Should shared dataset administration remain out of the MVP? |
| REV-12 | Audit | Which events must be immutable, and how long should they be retained? |

## 11. Limits and next steps

- No physical database schema is defined.
- No technology, ORM, message queue, or storage solution is selected.
- Cardinalities and states require collaborator validation.
- Legal requirements must be reviewed against actual jurisdictions, data, and contracts.
- After review: stabilize the CDM, data dictionary, transitions, and business tests.
- Do not begin implementation before blocking points are approved.
