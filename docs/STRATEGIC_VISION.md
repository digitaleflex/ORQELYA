# ORQELYA — Vision stratégique

**Signature :** Turning Contributions Into Intelligence.  
**État :** orientation stratégique — pré-MVP

## 1. Synthèse exécutive

ORQELYA est une infrastructure collaborative de production de données conçue pour transformer des contributions humaines distribuées en jeux de données fiables, documentés et contrôlés en qualité.

Elle connecte les organisations qui ont besoin de données, les contributeurs qui les produisent ou les enrichissent et les vérificateurs qui les valident. Son processus central s'inspire des Pull Requests du développement logiciel : chaque contribution est soumise comme une modification proposée, contrôlée, examinée, acceptée ou rejetée, puis inscrite dans l'historique du dataset.

ORQELYA ne veut pas être un simple site d'hébergement de datasets ni une copie de Kaggle. Sa valeur principale réside dans la couche opérationnelle qui rend la production des données mesurable, traçable, gouvernable et économiquement viable.

## 2. Opportunité

Les jeux de données de qualité coûtent cher à produire. La collecte, l'annotation, la revue, la gestion du consentement, la provenance et la livraison sont souvent réparties entre des outils déconnectés et des processus manuels.

Cette difficulté est particulièrement importante pour les langues africaines, les savoirs locaux et les contextes sous-représentés. L'opportunité initiale d'ORQELYA consiste à organiser ces processus pour les équipes de recherche, universités, entreprises, startups d'IA et organisations d'intérêt public.

Zone initiale : Bénin. Hypothèse d'expansion : Afrique de l'Ouest francophone, puis marchés africains plus larges.

## 3. Positionnement stratégique

**ORQELYA est une plateforme de transformation des contributions en datasets gouvernés.**

Sa différenciation repose sur cinq capacités :
1. Des campagnes qui transforment un besoin en données en cahier des charges financé et exécutable.
2. Un processus de contribution avec historique des révisions inspiré des Pull Requests.
3. Des contrôles qualité humains et automatiques avant intégration.
4. Une rémunération liée aux contributions acceptées.
5. La gouvernance, le versionnement, les métadonnées de droits et la distribution contrôlée des datasets.

L'actif défendable n'est pas uniquement le logiciel. Il réside dans l'association du savoir-faire opérationnel, du réseau de contributeurs, des processus qualité, d'une gestion fiable des droits et des datasets qu'ORQELYA est légalement autorisé à gérer.

## 4. Trois sources de production des datasets

### A. Production commanditée
Un client finance une campagne selon une spécification. ORQELYA organise la collecte ou l'annotation, la vérification et la livraison. Le client reçoit les droits d'utilisation prévus au contrat ; le financement ne lui confère pas automatiquement la propriété.

### B. Campagnes stratégiques initiées par ORQELYA
ORQELYA identifie un manque en données, définit une campagne et recherche des subventions, sponsors ou partenaires de recherche. Exemple : un corpus vocal Mina–Français collecté avec consentement.

### C. Initiatives communautaires et Open Data
Les contributeurs collaborent à des datasets destinés à un accès public. La publication ouverte dépend de la clarification des droits, du consentement, des protections de confidentialité, des autorisations de tiers et des conditions de financement.

## 5. Modèle économique

- **Revenus Data Operations :** conception de campagnes, collecte, annotation, assurance qualité et livraison.
- **Licences de datasets :** accès payant aux datasets pour lesquels ORQELYA dispose de droits suffisants.
- **Initiatives sponsorisées :** subventions, partenariats institutionnels et financements philanthropiques pour les datasets stratégiques.
- **Services de plateforme ultérieurs :** API, pipelines managés, évaluation et services de données pour l'IA.

La première preuve commerciale doit provenir d'un projet pilote payant ou entièrement financé. Ne pas construire une marketplace ni collecter de grands volumes de données sans avoir validé un acheteur, un sponsor ou une source crédible de financement d'intérêt public.

## 6. Choix structurants

### Rémunération des contributeurs
Modèle par défaut : paiement par contribution acceptée. Les conditions de chaque campagne doivent préciser l'unité de travail, le tarif, les critères d'acceptation, le délai de revue, les règles de correction et la procédure de contestation avant le début des tâches. L'acceptation doit reposer sur des critères clairs et propres à la tâche, et non sur un score opaque.

### Droits sur les datasets
Orientation stratégique par défaut : ORQELYA détient les droits cessibles qu'elle peut légalement acquérir sur les datasets produits via la plateforme. Cela exige des accords clairs avec les contributeurs et les sources. Héberger des données ne crée pas, à lui seul, un droit de propriété. Les droits relatifs aux données personnelles, la propriété intellectuelle de tiers, les restrictions des sources et les droits légaux des personnes restent applicables.

### Droits des commanditaires
Un sponsor reçoit les droits d'utilisation expressément accordés dans le contrat de campagne. Il peut s'agir de droits internes, de recherche, commerciaux, non exclusifs ou exclusifs. Toute exclusivité doit être explicite, tarifée et compatible avec les droits des participants et des tiers.

### Distribution
Modèle cible : distribution mixte entre datasets privés, datasets sous licence et Open Data. Chaque version de dataset doit avoir une classification explicite et passer une revue des droits et de la confidentialité avant publication.

## 7. Modèle opérationnel

La campagne est l'unité commerciale et opérationnelle centrale. Chaque campagne doit définir :
- Le besoin, la finalité et l'usage ultérieur prévu.
- La spécification des données, le volume, les modalités, les langues et les sources.
- Le financement, le budget, la rémunération unitaire et le plafond de coûts opérationnels.
- L'éligibilité des contributeurs, les consignes et les exigences de consentement.
- Les critères d'acceptation, le processus de revue, l'arbitrage et le déclencheur de paiement.
- La chaîne des droits et la licence d'utilisation accordée au client.
- La classification de distribution, la conservation et le mode de livraison.

Une campagne ne doit pas être lancée tant que ces éléments ne sont pas suffisamment définis.

## 8. Périmètre initial du produit

Le premier jalon produit doit prendre en charge une boucle opérationnelle complète :

Configuration de campagne → inscription des contributeurs → exécution des tâches → soumission → contrôles automatiques → revue humaine → acceptation/rejet → enregistrement payable → version du dataset → livraison contrôlée.

Cette boucle minimale prouve la promesse centrale de la plateforme. La marketplace publique, l'infrastructure GPU, l'entraînement de modèles, les systèmes complexes de réputation et les microservices ne sont pas nécessaires pour la démontrer.

## 9. Hypothèse de cas d'usage initial

Un dataset audio multilingue est un candidat pertinent, car il permet de tester dans un même projet la collecte, le consentement, la transcription, l'annotation, la revue, la rémunération, le versionnement et la distribution.

Un corpus vocal Mina–Français est une possibilité. Cela reste une hypothèse tant que l'acheteur ou le financeur, le périmètre linguistique, le recrutement des participants, la base légale, le consentement, la grille qualité et l'économie unitaire ne sont pas validés.

Les datasets médicaux ou autres données sensibles ne devraient pas servir de raccourci initial. Ils entraînent des exigences juridiques, éthiques, de confidentialité et de sécurité nettement plus élevées.

## 10. Risques stratégiques

- Absence d'acheteur ou de sponsor validé.
- Impossibilité d'acquérir ou de documenter les droits sur les datasets.
- Fraude, mauvaise qualité ou collusion entre contributeurs.
- Coût des rémunérations supérieur aux revenus de campagne.
- Collecte ou divulgation inappropriée de données sensibles.
- Publication ouverte contraire aux conditions du sponsor ou au consentement des participants.
- Périmètre marketplace qui retarde le produit opérationnel.

La réponse repose sur une sélection disciplinée du pilote, des contrôles explicites sur les droits, des règles transparentes, des mécanismes qualité, un rapprochement financier et une livraison progressive.

## 11. Indicateurs de réussite stratégique

- Livraison réussie d'un projet pilote payé ou financé.
- Coût par contribution acceptée et par unité de données acceptée.
- Taux d'acceptation, accord entre vérificateurs et taux de reprise.
- Délai entre soumission, décision et paiement.
- Marge brute par campagne.
- Réengagement des clients ou sponsors.
- Fidélisation des contributeurs et ponctualité des paiements.
- Complétude des informations de provenance et de droits.
- Publications réalisées uniquement après revue des droits et de la confidentialité.

## 12. Séquence stratégique

1. Valider le problème d'un acheteur et obtenir un projet pilote.
2. Définir la spécification de campagne, la chaîne des droits, le consentement, la grille qualité et les conditions de rémunération.
3. Construire le MVP opérationnel autour de la boucle contribution-revue-acceptation.
4. Livrer et mesurer le pilote.
5. Améliorer la répétabilité et les marges.
6. Étendre vers les datasets sous licence, les initiatives sponsorisées et les catalogues Open Data.
7. Ajouter des services avancés d'IA uniquement lorsque la demande et l'économie le justifient.

## 13. Règle stratégique

**Construire d'abord un processus fiable de production et de validation. Construire la marketplace et l'infrastructure IA avancée uniquement lorsque le processus de production a démontré une demande réelle, une qualité mesurable, le respect des droits et une économie unitaire viable.**
