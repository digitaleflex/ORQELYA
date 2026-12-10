# ORQELYA — Atlas des schémas métier et du domaine

**Version :** 1.0 — proposition pour revue collaborative  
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
    W -->|"1:N responsable"| C
    C -->|"1:N"| CT
    C -->|"1:N"| CS
    SP -->|"1:N"| CS
  end
  subgraph CON["Contributions et preuves"]
    CO["Contribution"]
    REV["ContributionRevision"]
    ASSET["ContributionAsset"]
    PROV["ProvenanceRecord"]
    CONS["ConsentRecord"]
    U -->|"1:N auteur"| CO
    C -->|"1:N reçoit"| CO
    CO -->|"1:N"| REV
    CO -->|"1:N"| ASSET
    CO -->|"1:N"| PROV
    CO -->|"0:N si requis"| CONS
  end
  subgraph QUA["Qualité et revue"]
    RUN["ValidationRun"]
    RESULT["ValidationResult"]
    ASSIGN["ReviewAssignment"]
    REVIEW["Review / ReviewDecision"]
    REV -->|"1:N"| RUN
    RUN -->|"1:N"| RESULT
    CO -->|"1:N"| ASSIGN
    ASSIGN -->|"1:N tentatives"| REVIEW
    U -->|"1:N reviewer"| REVIEW
  end
  subgraph FIN["Rémunération"]
    PAYABLE["Payable"]
    LEDGER["LedgerEntry"]
    BATCH["PaymentBatch"]
    ITEM["PaymentBatchItem"]
    PAYMENT["Payment"]
    CO -->|"0:1 au MVP"| PAYABLE
    U -->|"1:N bénéficiaire"| PAYABLE
    PAYABLE -->|"1:N"| LEDGER
    BATCH -->|"1:N"| ITEM
    PAYABLE -->|"1:N historique possible"| ITEM
    ITEM -->|"0:N tentatives"| PAYMENT
  end
  subgraph DATA["Datasets et versions"]
    DS["Dataset"]
    SOURCE["DatasetSource"]
    LINK["DatasetContribution"]
    DV["DatasetVersion"]
    DR["DatasetRecord"]
    DVR["DatasetVersionRecord"]
    LIC["DatasetLicense"]
    REL["DatasetRelease"]
    W -->|"1:N workspace responsable"| DS
    DS -->|"1:N"| SOURCE
    C -->|"1:N"| SOURCE
    DS -->|"1:N"| LINK
    CO -->|"1:N"| LINK
    DS -->|"1:N"| DV
    DS -->|"1:N"| DR
    DV -->|"N:N via"| DVR
    DR -->|"N:N via"| DVR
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
  class U,W,M,ROLE identity
  class C,SP,CS,CT campaign
  class CO,REV,ASSET,PROV,CONS contribution
  class RUN,RESULT,ASSIGN,REVIEW quality
  class PAYABLE,LEDGER,BATCH,ITEM,PAYMENT money
  class DS,SOURCE,LINK,DV,DR,DVR,LIC dataset
  class REL,REQ,REC,GRANT,USAGE,EXPORT distribution
  class AUDIT governance
~~~

### Hypothèses de modélisation à valider

1. CampaignSponsor, DatasetSource, DatasetContribution, PaymentBatchItem et DatasetVersionRecord sont des entités associatives explicites.
2. Un seul workspace responsable administre un dataset au MVP ; plusieurs campagnes peuvent l'alimenter.
3. DatasetVersionRecord fige les enregistrements présents dans une version donnée.
4. PaymentBatchItem relie une somme due à un lot et permet de tracer les tentatives.
5. La relation Contribution → Payable est proposée en 0..1 au MVP. Les paiements partiels ou plusieurs rémunérations par contribution demanderaient une évolution du modèle.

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
  A["Soumission reçue"] --> B["Créer une révision immuable"]
  B --> C["Contrôles automatiques"]
  C --> D{"Résultat des contrôles"}
  D -->|"Échec bloquant"| E["Correction demandée"]
  D -->|"Avertissement"| F["Revue humaine avec alerte"]
  D -->|"Conforme"| G["File de revue"]
  F --> H["Reviewer habilité"]
  G --> H
  H --> I{"Décision humaine"}
  I -->|"Accepter"| J["Contribution acceptée"]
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

**Invariants :** la décision finale est humaine ; le reviewer est habilité et ne peut pas approuver sa propre contribution ; chaque décision référence la révision et son motif ; les résultats automatiques sont conservés.

## 5. Cycle de rémunération par lots

~~~mermaid
flowchart LR
  A["Contribution acceptée"] --> B["Vérifier l'éligibilité"]
  B --> C["Calcul selon le barème applicable"]
  C --> D["Créer Payable"]
  D --> E["Somme due éligible"]
  E --> F["Sélection dans un lot"]
  F --> G["PaymentBatch"]
  G --> H["PaymentBatchItem"]
  H --> I["Exécuter le paiement"]
  I --> J{"Résultat"}
  J -->|"Succès"| K["Rapprochement confirmé"]
  J -->|"Échec"| L["Échec à traiter"]
  L --> M["Nouvelle tentative contrôlée"]
  M --> I
  K --> N["Somme due réglée"]
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef money fill:#DCFCE7,stroke:#16A34A,color:#14532D,stroke-width:1.5px
  classDef quality fill:#FEF3C7,stroke:#D97706,color:#78350F,stroke-width:1.5px
  classDef risk fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D,stroke-width:1.5px
  class A contribution
  class B,C,D,E,F,G,H,K,N money
  class I,J quality
  class L,M risk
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
  CO1["Contributions acceptées A"] --> L1["DatasetContribution"]
  CO2["Contributions acceptées B"] --> L2["DatasetContribution"]
  CO3["Contributions acceptées C"] --> L3["DatasetContribution"]
  L1 --> DS
  L2 --> DS
  L3 --> DS
  DS --> RECORDS["Enregistrements avec provenance et droits"]
  RECORDS --> SNAP["Sélection figée"]
  SNAP --> V1["Version 1.0"]
  SNAP --> V2["Version 1.1"]
  V1 --> R1["Publication 1.0"]
  V2 --> R2["Publication 1.1"]
  classDef campaign fill:#EDE9FE,stroke:#7C3AED,color:#4C1D95,stroke-width:1.5px
  classDef contribution fill:#FCE7F3,stroke:#DB2777,color:#831843,stroke-width:1.5px
  classDef dataset fill:#CCFBF1,stroke:#0F766E,color:#134E4A,stroke-width:1.5px
  classDef distribution fill:#FFEDD5,stroke:#EA580C,color:#7C2D12,stroke-width:1.5px
  class C1,C2,C3,S1,S2,S3 campaign
  class CO1,CO2,CO3,L1,L2,L3 contribution
  class DS,RECORDS,SNAP dataset
  class V1,V2,R1,R2 distribution
~~~

**Règles :** un workspace responsable unique au MVP ; provenance par enregistrement ; contrôle des droits avant intégration ; version publiée immuable ; toute évolution crée une nouvelle version.

## 7. Distribution et contrôle des droits

~~~mermaid
flowchart TD
  A["Demande de distribution"] --> B["Identifier dataset et version"]
  B --> C["Identifier destinataire et finalité"]
  C --> D["Vérifier provenance, consentement et licences"]
  D --> E{"Les droits permettent-ils cet usage ?"}
  E -->|"Non"| F["Refuser ou régulariser"]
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

## 10. Questions de revue pour les collaborateurs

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

## 11. Limites et suite

- Aucun schéma physique de base de données n'est défini.
- Aucune technologie, ORM, file de messages ou solution de stockage n'est choisie.
- Les cardinalités et états doivent être validés par les collaborateurs.
- Les contraintes juridiques seront examinées selon les juridictions, les données et les contrats réels.
- Après revue : stabiliser le MCD, le dictionnaire de données, les transitions et les tests métier.
- Ne pas commencer l'implémentation avant validation des points bloquants.
