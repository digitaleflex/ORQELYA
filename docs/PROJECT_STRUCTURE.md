# ORQELYA — Structure du projet et organisation du dépôt

**État :** base proposée, en attente de validation par l'équipe  
**Branches concernées :** `main` (source anglaise) et `master` (équivalent français)

## 1. Objectif

Ce document définit l'organisation du dépôt ORQELYA, de sa documentation et du futur code applicatif.

La structure doit refléter le cycle métier du produit :

**Campagne → Contribution → Vérification → Acceptation → Rémunération → Dataset → Distribution**

Le dépôt est actuellement centré sur la documentation. Il ne faut pas créer artificiellement des dossiers applicatifs vides ni prétendre que des modules existent avant leur implémentation.

## 2. État actuel du dépôt

Le dépôt contient les documents de gouvernance, les politiques de contribution, les modèles GitHub, les informations de licence ainsi que les documents stratégiques et fonctionnels. Il ne contient pas encore d'application de production, de frontend, de backend, de schéma de base de données ou de stack de déploiement.

La première réorganisation porte donc sur la documentation et l'alignement architectural. Les dossiers applicatifs seront introduits au début du chantier de développement.

## 3. Structure cible du dépôt

La structure suivante représente la cible souhaitée, et non une affirmation selon laquelle tous ces fichiers existent déjà :

```text
ORQELYA/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/                 # À ajouter lorsque la CI sera définie
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── README.md                  # Index documentaire
│   ├── PROJECT_STRUCTURE.md       # Ce document
│   ├── STRATEGIC_VISION.md
│   ├── PROJECT_BLUEPRINT.md
│   ├── 00-strategy/
│   ├── 01-product/
│   ├── 02-domain/
│   ├── 03-architecture/
│   ├── 04-delivery/
│   └── 05-operations/
├── src/                           # À introduire au démarrage du développement
│   ├── app/                       # Routes, layouts et composition des pages
│   ├── modules/
│   │   ├── identity/
│   │   ├── workspaces/
│   │   ├── campaigns/
│   │   ├── contributions/
│   │   ├── review/
│   │   ├── compensation/
│   │   ├── datasets/
│   │   ├── distribution/
│   │   └── audit/
│   ├── components/                # Composants UI partagés
│   ├── lib/                       # Utilitaires techniques partagés
│   └── config/
├── prisma/                        # Uniquement si Prisma est retenu
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── public/
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── LICENSE
```

Ne créez pas un microservice distinct pour chaque module. Les modules ci-dessus représentent des frontières métier au sein d'une seule application déployable.

## 4. Responsabilités des modules métier

| Module | Responsabilité | Ne doit pas gérer |
|---|---|---|
| identity | Identité d'authentification et cycle de vie du compte | Permissions propres aux campagnes |
| workspaces | Organisations, adhésions et rôles des espaces | Contenu des datasets |
| campaigns | Cahier des charges, budget, règles, tâches et éligibilité | Décisions de revue |
| contributions | Soumissions, références de fichiers, révisions et provenance | Décision d'acceptation |
| review | Affectation des revues, contrôles, décisions et recours | Exécution des paiements |
| compensation | Registre des sommes dues, statuts et rapprochement | Propriété des datasets |
| datasets | Registre, enregistrements, versions, filiation et métadonnées de droits | Facturation client |
| distribution | Livraison privée, accès sous licence et publication ouverte | Création des droits |
| audit | Historique non silencieusement modifiable des actions sensibles | Décisions métier elles-mêmes |

Un module peut appeler un autre module à travers un service ou une interface applicative explicite. Éviter les dépendances circulaires et l'accès direct aux tables internes ou à l'implémentation d'un autre module.

## 5. Frontières métier fondamentales

### Campaign
La campagne est le conteneur opérationnel et financier. Elle définit le périmètre, la source de financement, les tarifs, les règles d'acceptation, l'usage prévu, les conditions de droits et la cible de distribution.

### Contribution
Une contribution est une soumission identifiable et historisée, comportant une ou plusieurs révisions. Une nouvelle révision ne doit jamais écraser silencieusement une contribution déjà acceptée.

### Review
Une revue est une décision enregistrée sur une révision précise d'une contribution, selon une grille publiée. Les résultats possibles incluent l'acceptation, le rejet, la demande de correction ou l'escalade.

### Compensation
Un montant payable est créé uniquement lorsque la contribution est acceptée conformément aux conditions publiées de la campagne. Le statut de paiement et son exécution sont distincts de la décision d'acceptation.

### Dataset
Un dataset est un ensemble gouverné d'enregistrements acceptés. Chaque publication doit préserver la version, la provenance, la qualité et les métadonnées de droits.

### Distribution
La distribution est une décision d'autorisation concernant une version précise d'un dataset et un destinataire. Un dataset n'est pas public simplement parce qu'il existe dans le registre.

## 6. Organisation du code applicatif

Au démarrage du développement, les fichiers de routes doivent rester légers. Ils composent les écrans et délèguent les traitements métier aux modules.

Chaque module ne doit contenir que les dossiers réellement nécessaires. Un modèle de départ pratique :

```text
src/modules/contributions/
├── components/
├── actions/
├── schemas/
├── services/
├── repositories/
└── types/
```

Ne créez pas systématiquement des dossiers vides dans chaque module. Ajoutez un dossier lorsqu'il contient du code. Les composants UI partagés vont dans `src/components` ; les composants propres à un domaine restent dans son module.

L'interface ne doit pas implémenter directement les règles d'éligibilité au paiement, d'acceptation, de droits ou de publication des datasets. Ces règles appartiennent à la logique métier côté serveur et doivent être testées indépendamment.

## 7. Principes relatifs aux données et aux fichiers

- Utiliser un modèle relationnel pour les organisations, campagnes, soumissions, revues, écritures de registre, datasets et publications.
- Stocker les fichiers binaires volumineux dans un stockage objet ; conserver en base les références, sommes de contrôle, métadonnées et politiques d'accès.
- Préserver des identifiants immuables et l'historique des révisions des soumissions et publications de datasets.
- Garder un registre de paiement auditable ; les corrections doivent être représentées par des écritures compensatoires, et non par des modifications silencieuses.
- Séparer les dossiers personnels et de consentement des métadonnées de dataset accessibles plus largement.
- Ne jamais considérer une URL de fichier comme une autorisation d'accès. Le contrôle doit être effectué côté serveur.

Le moteur de base de données, l'ORM, le fournisseur de stockage objet et la technologie de file de tâches restent des décisions d'architecture à consigner dans des ADR avant l'implémentation.

## 8. Organisation documentaire

Les deux documents existants restent les références canoniques actuelles tant que leur contenu n'est pas volontairement réparti :

- `docs/STRATEGIC_VISION.md`
- `docs/PROJECT_BLUEPRINT.md`

Les futurs documents détaillés seront classés par sujet :

- `00-strategy/` : positionnement, hypothèses de marché et modèle économique.
- `01-product/` : profils utilisateurs, parcours et exigences fonctionnelles.
- `02-domain/` : cycle de contribution, règles d'acceptation, rémunération, droits et gouvernance des datasets.
- `03-architecture/` : architecture générale, modèle de données, sécurité/confidentialité et décisions d'architecture.
- `04-delivery/` : périmètre MVP, jalons, backlog et critères de livraison.
- `05-operations/` : procédures de campagne, guides de revue, gestion des incidents et support.

Éviter de dupliquer les mêmes exigences dans plusieurs documents. Chaque sujet doit avoir une source canonique vers laquelle les autres documents renvoient.

## 9. Convention des branches et des langues

- `main` : documentation anglaise de référence et branche de développement.
- `master` : équivalent français, maintenu en cohérence avec `main`.
- Toute décision fonctionnelle ou architecturale doit être reflétée dans les deux versions.
- Ne pas développer deux implémentations différentes du produit sur les deux branches.
- Conserver le texte officiel de la licence Apache 2.0 en anglais.

## 10. Décisions d'architecture à prendre avant le scaffolding

Chaque décision doit être enregistrée dans un Architecture Decision Record (ADR) avec son contexte, les options, la décision, ses conséquences et sa date.

Décisions minimales :
1. Framework applicatif et runtime.
2. Base de données et ORM.
3. Modèle d'authentification et d'autorisation.
4. Stockage objet et stratégie d'accès aux fichiers.
5. Tâches en arrière-plan et traitement asynchrone.
6. Prestataire de paiement et processus de rapprochement.
7. Déploiement, secrets, sauvegardes et observabilité.

Ne choisissez pas une infrastructure parce qu'elle est à la mode. Évaluez-la selon les contraintes du pilote, le budget d'exploitation, les compétences de l'équipe et les exigences de sécurité.

## 11. Ordre d'implémentation

1. Confirmer le périmètre produit et les règles métier.
2. Définir les rôles, les frontières des espaces de travail et les permissions.
3. Modéliser les campagnes, contributions, révisions, revues et acceptations.
4. Modéliser le registre de rémunération et le cycle de paiement.
5. Modéliser les datasets, versions, métadonnées de droits et contrôles de publication.
6. Valider les décisions d'architecture.
7. Initialiser l'application et l'intégration continue.
8. Implémenter un seul parcours pilote de bout en bout.

## 12. Critères de validation de la réorganisation

- Un index documentaire existe et référence les documents canoniques.
- La structure du dépôt et les responsabilités des modules sont documentées.
- Les branches anglaise et française expriment les mêmes décisions.
- Aucun scaffolding applicatif vide ou spéculatif n'est ajouté.
- Aucune fonctionnalité n'est présentée comme implémentée sans exister et avoir été vérifiée.
