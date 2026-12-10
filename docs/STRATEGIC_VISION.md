# ORQELYA — Vision stratégique et vision de plateforme

**Signature :** Turning Contributions Into Intelligence.  
**État :** proposition stratégique — pré-MVP  
**Premier cap produit :** ORQELYA Data  
**Gouvernance :** validation du périmètre canonique par le Founder & Lead Maintainer

## 1. Synthèse exécutive

ORQELYA est une plateforme collaborative destinée à proposer, améliorer, examiner, versionner et distribuer des ressources numériques et scientifiques de confiance.

Son mécanisme central s'inspire des Pull Requests : une personne ou une organisation propose une ressource ou une modification ; la proposition est versionnée, contrôlée, examinée par des personnes qualifiées, acceptée ou rejetée, puis conservée dans un historique auditable.

À long terme, ORQELYA pourra prendre en charge plusieurs familles de ressources :
- datasets et collections de données ;
- modèles d'IA pré-entraînés et leurs adaptations ;
- bibliothèques, packages et frameworks logiciels ;
- architectures techniques et conceptions d'ingénierie ;
- articles scientifiques et productions de recherche.

Ces familles partagent des principes de collaboration, mais pas les mêmes règles de validation. Un dataset exige une provenance et une vérification des droits ; un modèle exige une évaluation reproductible ; un logiciel nécessite des tests de build, de sécurité et de compatibilité ; un article scientifique nécessite une revue spécialisée.

**Le premier cap produit est ORQELYA Data.** Le MVP doit démontrer le cycle complet de production et de gouvernance des datasets. La vision de plateforme guide les frontières et l'évolutivité ; elle ne doit pas élargir le premier MVP à toutes les familles de ressources.

## 2. Opportunité

Les ressources numériques et scientifiques fiables demandent une coordination entre production, revue, versionnement, gouvernance et distribution. Ces activités sont souvent réparties entre des outils déconnectés et des processus manuels.

L'opportunité initiale consiste à organiser une production de données fiable pour les langues africaines, les contextes locaux et les environnements sous-représentés, avec un démarrage au Bénin et des utilisateurs potentiels parmi les équipes de recherche, universités, entreprises, startups d'IA et organisations d'intérêt public.

À plus long terme, les capacités collaboratives et de gouvernance pourront être réutilisées pour d'autres familles de ressources, mais seulement lorsqu'un besoin utilisateur concret et un processus de validation spécialisé auront été identifiés.

## 3. Positionnement stratégique

**ORQELYA est une plateforme de transformation des contributions en ressources gouvernées, fondée sur un cycle de revue et de publication fiable.**

Les capacités collaboratives communes pourront inclure :
1. Identité, organisations, workspaces, rôles et permissions.
2. Contributions, propositions de modification et révisions immuables.
3. Affectations de revue, commentaires, décisions et recours.
4. Exécutions de validation, preuves et règles versionnées.
5. Versionnement, historique des publications et audit.
6. Droits, autorisations d'accès et distribution contrôlée.

Ces capacités partagées n'impliquent pas une grille d'acceptation universelle. Chaque famille de ressources conserve son modèle métier, ses preuves et ses validations spécialisées.

## 4. Familles de ressources et séquence produit

| Famille | Validation spécialisée | État produit |
|---|---|---|
| Datasets et collections de données | Provenance, schéma, qualité, consentement/base juridique, droits d'usage | **Premier MVP : ORQELYA Data** |
| Modèles d'IA pré-entraînés et adaptations | Métadonnées modèle, benchmarks reproductibles, sécurité et licences | Extension ultérieure |
| Bibliothèques, packages et frameworks | Build, tests, dépendances, sécurité, compatibilité et licences | Extension ultérieure |
| Architectures techniques | Revue de conception, menaces, coûts, fiabilité et preuves par scénarios | Extension ultérieure |
| Publications scientifiques | Contrôle éditorial, méthodologie, citations, peer review et éthique | Extension ultérieure |

Les autres verticales ne sont pas des engagements de livraison du MVP. Chacune nécessitera une phase de découverte, une expertise de revue et une décision d'approbation distinctes.

## 5. Modèle économique

Le premier modèle économique doit prioriser :
- **Data Operations gérées :** conception des campagnes, collecte, annotation, revue, assurance qualité et livraison.
- **Production commanditée :** subventions, partenariats institutionnels et initiatives financées de production de données.
- **Licences de datasets :** uniquement pour les datasets et enregistrements dont les droits autorisent la licence envisagée.
- **Services de plateforme ultérieurs :** API, pipelines gérés, catalogues de ressources et validations spécialisées, après validation de la demande.

Ne pas construire une marketplace publique ni collecter de grands volumes de données de façon spéculative avant d'avoir identifié un client, un commanditaire ou un financement crédible.

## 6. Principes de droits et de rémunération

### Rémunération des contributeurs
Les conditions applicables sont définies avant le début du travail : unité rémunérée, tarif, critères d'acceptation, délais de revue, règles de correction et procédure de contestation. Une somme due est distincte du paiement effectivement exécuté.

### Droits sur les datasets
ORQELYA ne détient que les droits légalement cessibles ou accordés par contrat ou licence. L'hébergement d'une donnée ne crée pas en soi un droit de propriété. Les données personnelles, droits des personnes concernées, droits de tiers et restrictions de sources restent applicables.

### Droits des commanditaires
Le commanditaire reçoit uniquement les droits d'utilisation explicitement accordés dans les accords applicables. Le financement d'une campagne ne transfère pas automatiquement la propriété des données.

### Distribution
Le modèle cible est mixte : datasets privés, sous licence et open data. Chaque version doit avoir une classification et passer les contrôles de droits et de confidentialité avant sa publication.

## 7. Modèle opérationnel par famille de ressources

Pour ORQELYA Data, la campagne est l'unité opérationnelle et commerciale. Elle définit la finalité, la spécification des données, les tâches, le volume, la source, le budget, les conditions de rémunération, la grille qualité, le processus de revue, la chaîne des droits, la conservation et les conditions de livraison.

Les futures familles pourront utiliser d'autres unités opérationnelles : adaptation d'un modèle et benchmark, modification d'un dépôt logiciel et release, ou révision d'un manuscrit et peer review. Le modèle de campagne Data ne doit pas être imposé à toutes les ressources.

## 8. Premier périmètre produit : ORQELYA Data

Le premier jalon doit prendre en charge le cycle complet :

**Campagne → Tâche → Contribution et éléments → Contrôles automatiques → Revue humaine → Décision → Somme due si applicable → Enregistrement du dataset → Version du dataset → Publication contrôlée.**

Le MVP inclut les workspaces et permissions, les campagnes Data, les révisions, la revue automatique et humaine, la provenance et les droits au niveau de l'enregistrement, le registre des sommes dues et les lots de paiement, la composition multi-campagnes, les versions immuables et les exports contrôlés.

Il exclut les registres de modèles IA, l'entraînement hébergé, l'infrastructure GPU, les registres de packages logiciels, l'hébergement Git, la revue d'architectures, la revue scientifique, une marketplace publique et un moteur universel de plugins.

## 9. Hypothèse de pilote

Un dataset vocal multilingue avec collecte et transcription encadrées est un candidat pertinent, car il permet d'éprouver collecte, transcription, revue qualité, provenance, droits, rémunération, versionnement et livraison.

Ce n'est pas un engagement de lancement confirmé. Le dataset exact, les langues, le client ou financeur, le recrutement, la base juridique, le protocole de collecte, la grille qualité, le volume cible et l'économie doivent être validés avant le développement ou une collecte à grande échelle.

Les données sensibles ne doivent pas servir de raccourci initial : elles exigent des garanties juridiques, éthiques, de confidentialité et de sécurité supplémentaires.

## 10. Risques stratégiques

- Absence de client, commanditaire ou partenaire pilote validé.
- Impossibilité de documenter les droits ou la base juridique des données.
- Fraude de contributeurs, faible qualité ou collusion entre reviewers.
- Coûts de rémunération et de revue supérieurs à l'économie de la campagne.
- Collecte ou divulgation inappropriée de données sensibles.
- Imposition d'un seul processus de validation à des familles de ressources différentes.
- Extension simultanée aux modèles, logiciels, architectures et publications qui retarde le premier produit.
- Abstractions prématurées avant validation d'un deuxième domaine.

La réponse consiste à choisir un pilote financé et limité, imposer des contrôles explicites de droits, publier les règles des tâches, maintenir une revue indépendante, rapprocher les paiements et avancer une verticale à la fois.

## 11. Indicateurs de réussite

### Réussite du premier cap Data
- Un pilote réel livré à un client, commanditaire ou partenaire identifié.
- Cycle complet contribution-dataset démontré.
- Provenance et droits complets pour les enregistrements publiés.
- Taux d'acceptation, délais de revue, désaccords et corrections mesurés.
- Coût par unité acceptée et économie de campagne connus.
- Sommes dues rapprochées sans double règlement.
- Exploitabilité du dataset et intention de renouvellement confirmées par le partenaire.

### Préparation à l'expansion
- Workflow Data répétable sur plusieurs campagnes.
- Besoins collaboratifs communs observés dans des parcours réels.
- Deuxième famille de ressources avec utilisateur, commanditaire et cas d'usage délimité.
- Exigences de validation spécialisée et de droits comprises.
- Phase de découverte et de pilote dédiée approuvée par le Lead Maintainer.

## 12. Gouvernance et autorité de décision

Le dépôt identifie :
- **Fructueux (@FructueuxJefferson) : Founder & Lead Maintainer.**
- **Eurin HASH (@digitaleflex) : Collaborator & Technical Contributor.**

Le Lead Maintainer valide le socle produit canonique, le périmètre stratégique et les fusions. Les collaborateurs peuvent analyser, proposer des changements et contribuer via issues et Pull Requests. Une proposition dans une branche ou une PR ne devient pas une décision canonique avant acceptation selon la gouvernance du dépôt.

## 13. Séquence stratégique

1. Confirmer le cadrage de plateforme et le premier cap Data selon la gouvernance du projet.
2. Valider un pilote Data délimité, son client/financeur, ses droits, sa qualité et son économie.
3. Stabiliser le modèle de domaine Data et construire le MVP opérationnel.
4. Livrer, mesurer et améliorer le premier pilote.
5. Prouver la répétabilité sur d'autres campagnes et modalités Data.
6. Choisir la prochaine famille de ressources sur la base de preuves ; ne pas lancer toutes les extensions ensemble.
7. Ajouter progressivement d'autres domaines avec leurs propres validations et politiques de publication.
8. Construire un catalogue élargi, des API et des capacités de marketplace uniquement lorsque l'usage et la demande le justifient.

## 14. Règle stratégique

**Commencer par les données. Prouver le cycle de contribution vers une ressource de confiance. N'élargir la plateforme que lorsqu'un deuxième cas d'usage réel démontre quelles capacités doivent être partagées et lesquelles doivent rester spécialisées.**
