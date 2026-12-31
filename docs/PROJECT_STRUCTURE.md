# ORQELYA — Structure du projet et du dépôt

**État :** structure proposée, alignée sur la vision de plateforme et le MVP Data-first  
**Branches :** \`main\` (anglais) et \`master\` (français)

## 1. Objectif

ORQELYA porte une vision de plateforme à long terme couvrant plusieurs familles de ressources. La première implémentation concerne ORQELYA Data. La structure du dépôt doit soutenir un MVP Data ciblé tout en gardant des frontières métier assez claires pour évoluer ensuite.

Le dépôt est actuellement centré sur la documentation. Ne créez pas de scaffolding applicatif vide et ne prétendez pas que des modules applicatifs existent déjà.

## 2. État actuel du dépôt

Le dépôt contient la gouvernance, les politiques de contribution, les modèles GitHub, la licence, la documentation stratégique, les spécifications fonctionnelles et les modèles conceptuels proposés à la revue.

Un prototype de collecte vocale est livré par la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14) : les pages dans `interface/`, le serveur et la base dans `serveur/`. Ce n'est pas le MVP. L'[architecture](03-architecture/ARCHITECTURE.md) décrit ce qui existe, et la section 4 reste une cible.

## 3. Principe d'architecture produit

Séparer deux préoccupations :

1. **Capacités collaboratives :** identité, permissions des workspaces, contributions, révisions, orchestration des revues, preuves de validation, audit, version/publication et contrôle d'accès.
2. **Domaines spécialisés :** Data en premier ; modèles IA, actifs logiciels, architectures techniques et productions scientifiques uniquement dans des phases ultérieures et après validation.

Cette séparation est un principe de frontières métier, pas une instruction de construire immédiatement un moteur universel de plugins.

### Règle du MVP
- Implémenter le workflow Data de bout en bout.
- Réutiliser uniquement les capacités collaboratives dont Data a réellement besoin.
- Conserver les règles spécifiques aux données dans les modules Data.
- Éviter les entités génériques, abstractions et modules futurs prématurés.
- Extraire des capacités communes après validation de leur réutilisation par un deuxième domaine réel.

## 4. Structure cible du dépôt

Cette organisation est une cible, pas une affirmation que tous les dossiers existent déjà.

~~~text
ORQELYA/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/                 # À ajouter lorsque la CI sera définie
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── README.md
│   ├── STRATEGIC_VISION.md
│   ├── PROJECT_BLUEPRINT.md
│   ├── PROJECT_STRUCTURE.md
│   ├── RESOURCE_EXPANSION_ROADMAP.md
│   ├── 00-strategy/
│   ├── 01-product/
│   ├── 02-domain/
│   ├── 03-architecture/
│   ├── 04-delivery/
│   └── 05-operations/
├── src/                           # À introduire au démarrage du développement
│   ├── app/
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
│   ├── components/
│   ├── lib/
│   └── config/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── public/
├── .env.example
├── .gitignore
├── package.json
└── README.md
~~~

Les futures verticales — modèles IA, actifs logiciels, architectures techniques et productions scientifiques — ne sont volontairement pas initialisées. Elles seront ajoutées uniquement après approbation d'une phase de découverte et d'un pilote dédié.

## 5. Responsabilités des modules du MVP

| Module | Responsabilité | Ne doit pas posséder |
|---|---|---|
| identity | Identité des comptes et cycle d'authentification | Permissions métier propres à un workspace |
| workspaces | Organisations, memberships et rôles des workspaces | Contenu des datasets ou décisions de revue |
| campaigns | Brief, budget, règles, tâches et éligibilité des campagnes Data | Décisions finales de revue |
| contributions | Soumissions Data, éléments, assets, révisions et références sources | Décisions finales d'acceptation |
| review | Contrôles automatiques, affectations, décisions humaines et recours | Exécution des paiements |
| compensation | Sommes dues, lots, tentatives, règlements et rapprochements | Droits ou contenu des datasets |
| datasets | Registre, enregistrements, versions, provenance et métadonnées de droits | Facturation des commanditaires |
| distribution | Livraison privée, accès sous licence, contrôles de publication et exports | Création de droits inexistants |
| audit | Historique des actions sensibles et événements de sécurité | Décisions métier elles-mêmes |

Un module appelle un autre par une interface explicite. Éviter les dépendances circulaires et l'accès direct aux tables internes d'un autre module.

## 6. Frontières des futures verticales

| Domaine futur | Responsabilités spécialisées probables | Condition d'entrée |
|---|---|---|
| Modèles IA | Registre d'artefacts, métadonnées modèle, benchmarks, évaluation et publication | Pilote d'évaluation de modèles financé ou engagé |
| Actifs logiciels | Références sources, build/tests, dépendances, sécurité, licences et releases | Cas réel de contribution à une bibliothèque/package |
| Architectures techniques | Propositions de conception, revue menaces/coûts/fiabilité et décisions | Groupe de reviewers spécialistes et problème concret |
| Productions scientifiques | Révisions de manuscrits, contrôle éditorial, peer review, éthique et corrections | Partenaire académique et processus crédible |

Ne créez pas de dossiers vides pour ces domaines. Leurs frontières doivent être définies à partir de workflows réels.

## 7. Règles de frontières et d'abstraction

- Conserver les campagnes et tâches spécifiques à Data tant qu'un autre domaine ne démontre pas le même concept.
- Une contribution Data n'est pas automatiquement équivalente à une Pull Request logicielle ou à une soumission de manuscrit.
- Réutiliser les notions de révision, reviewer, décision et release uniquement lorsque leur sémantique est réellement équivalente.
- Garder les profils de validation et critères d'acceptation spécifiques à chaque famille.
- Ne pas supposer que toutes les ressources nécessitent campagnes, rémunération, provenance de dataset ou licence open data.
- Ne pas introduire un agrégat générique \`Resource\` ou un runtime de plugins uniquement pour anticiper tous les produits futurs.
- Réexaminer l'abstraction après validation d'une deuxième verticale réelle.

## 8. Principes de données et stockage

- Stocker les gros fichiers binaires hors de la base relationnelle ; conserver références et métadonnées.
- Enregistrer des empreintes et identifiants sources immuables lorsque pertinent.
- Conserver la provenance au niveau du DatasetRecord, liée à la révision et à l'élément/asset source exacts.
- Séparer l'identité du contributeur de celle de la personne concernée par la donnée.
- Enregistrer droits et restrictions au niveau source/enregistrement et les évaluer lors de la composition des versions et publications.
- Traiter les versions publiées comme des snapshots immuables avec manifestes reproductibles.
- Éviter les données personnelles et sensibles dans les logs ordinaires.

## 9. Organisation documentaire

- \`STRATEGIC_VISION.md\` : vision de plateforme, principes produit et premier cap Data.
- \`PROJECT_BLUEPRINT.md\` : acteurs, capacités collaboratives communes, MVP Data et futures verticales.
- \`RESOURCE_EXPANSION_ROADMAP.md\` : phases, jalons, critères de réussite et conditions d'ajout d'une verticale.
- \`02-domain/\` : spécifications métier, cycles de vie et modèles conceptuels.
- \`03-architecture/\` : vues d'architecture, sécurité/confidentialité et ADR.
- \`04-delivery/\` : backlog MVP, jalons, critères de publication et suivi.
- \`05-operations/\` : guides de campagne, procédures de revue, incidents et support.

Conserver une seule source canonique par décision et créer des liens plutôt que dupliquer les exigences.

## 10. Décisions architecturales à prendre avant le scaffolding

Chaque décision doit être enregistrée dans un ADR avec contexte, options, décision, conséquences et responsable. Les propositions actuelles sont dans les [décisions techniques](03-architecture/DECISIONS_TECHNIQUES.md).

Au minimum :
1. Framework applicatif et runtime.
2. Base de données et ORM.
3. Authentification et autorisation contextualisée.
4. Stockage objet et accès sécurisé aux fichiers.
5. Tâches de fond et traitement multimédia.
6. Exécution des paiements et rapprochement.
7. Déploiement, secrets, sauvegardes, observabilité et reprise.
8. Sécurité, confidentialité, conservation et demandes des personnes concernées.

Choisir selon les contraintes du pilote approuvé, les compétences de l'équipe, le budget et les besoins de sécurité. Ne pas choisir une stack uniquement pour anticiper les futures verticales.

## 11. Ordre d'implémentation

1. Confirmer le premier cap produit et le brief pilote avec le Lead Maintainer.
2. Résoudre les règles Data bloquantes et le modèle conceptuel.
3. Définir les frontières workspace, campagne, contribution, revue, droits, payable et dataset.
4. Approuver les ADR techniques.
5. Initialiser une seule application déployable et sa CI.
6. Implémenter un workflow pilote Data de bout en bout.
7. Mesurer qualité, coûts, expérience utilisateur et répétabilité.
8. Envisager une deuxième verticale uniquement après franchissement du jalon Data.

## 12. Critères de fin

- Vision stratégique, blueprint et feuille de route expriment la même stratégie Data-first.
- Les documents anglais et français sont équivalents.
- Les limites du MVP sont explicites.
- Les futures familles de ressources sont décrites comme extensions.
- Aucun module applicatif vide ni choix technologique non approuvé n'est introduit.
