# Le traitement des voix

État : *proposé*, à la demande de Giovany le 1er janvier 2027. Cette page dit ce qui arrive à une voix, du micro au dataset, et ce qui est gardé à chaque étape. L'ordre du travail est dans [#43](https://github.com/digitaleflex/ORQELYA/issues/43).

## La règle principale

**Ce qui n'est pas capté le jour de l'enregistrement est perdu. Ce qui se calcule peut attendre.**

| À décider avant la première vraie voix | Peut attendre, car on peut le refaire |
|---|---|
| Son sans retouche du téléphone, et débit | Conversion en FLAC, 16 kHz |
| Date réelle de la prise | Nouveaux contrôles de qualité |
| Fiche du locuteur, avec son accord | Transcription automatique |
| Écriture des phrases, avec ou sans tons | Mise en forme pour un client |

## Le trajet d'une voix

```mermaid
flowchart LR
  A[Micro] --> B[Original reçu<br>empreinte SHA-256]
  B --> C[Contrôles du son]
  C --> D[Revue humaine]
  D --> E[Version de travail<br>FLAC 16 kHz]
  E --> F[Dataset]
  B -. jamais modifié .-> F
```

L'original n'est jamais modifié. Tout fichier calculé cite l'empreinte de son original et la recette utilisée. On peut donc le supprimer et le refaire.

## 1. Le son

- **Prise :** Opus, 48 kHz, 64 kbit/s, un canal demandé. Dix secondes pèsent environ 80 Ko. Issue [#83](https://github.com/digitaleflex/ORQELYA/issues/83).
- **Sans retouche :** réduction du bruit et annulation d'écho coupées. Le code actuel ne demande rien, et Chromium 159 active alors ces deux traitements et le gain automatique. Un filtre prévu pour les appels peut effacer une partie de la voix, et rien ne permet de la retrouver.
- **Le gain automatique** est coupé aussi, sauf si les essais sur téléphone montrent des voix trop faibles ([#16](https://github.com/digitaleflex/ORQELYA/issues/16)).
- **Version de travail :** FLAC, 16 kHz, un canal, 16 bits. C'est le format courant des outils de reconnaissance de la parole. Issue [#87](https://github.com/digitaleflex/ORQELYA/issues/87).
- **Pas de nettoyage :** ni débruitage, ni volume corrigé, ni silence coupé. On note où la parole commence et finit ; l'utilisateur du dataset choisit.

Pourquoi 64 kbit/s et non 32 ? Un [essai publié par AmiVoice](https://acp.amivoice.com/en/blog/2025-07-29/) ne montre pas de perte pour la reconnaissance de la parole à partir de 16 kbit/s. La marge sert aux usages plus exigeants, comme la voix de synthèse. C'est une précaution, pas un gain mesuré.

## 2. Les dates

| Date | Qui la donne | Sert à |
|---|---|---|
| `capturee_le` | Le serveur : heure de réception moins l'âge de la prise, mesuré par le téléphone | Savoir quand la personne a parlé |
| `recue_le` (aujourd'hui `soumise_le`) | Le serveur | Ordre, délais, preuve |
| `mesure_le`, `decide_le`, `retire_le`, `fichier_efface_le` | Le serveur | Suivi |

- L'heure affichée par un téléphone peut être fausse. On lui demande seulement **depuis combien de temps** la prise a commencé. Une durée reste juste même si l'heure ne l'est pas.
- Seule l'heure du serveur compte pour l'argent, les délais, les accords et les recours.
- La base et les exports sont en temps universel (UTC), au format ISO 8601. Les écrans affichent l'heure de Porto-Novo pour tout le monde.
- L'export actuel appelle « enregistre_le » la date de **réception**. L'issue [#84](https://github.com/digitaleflex/ORQELYA/issues/84) sépare les deux dates.

## 3. Le texte et la transcription

Trois textes différents, à ne jamais mélanger :

| Texte | D'où il vient | Valeur |
|---|---|---|
| **Phrase demandée** | La campagne, figée avec sa version | Ce que la personne devait lire |
| **Transcription humaine** | Une personne qui écoute | Ce qui a vraiment été dit |
| **Transcription automatique** | Un modèle nommé, avec sa version | Une suggestion, jamais une vérité |

- **Phrase lue (MVP) :** le texte est connu. Accepter une voix veut dire : « la personne a dit exactement cette phrase ». Aucune transcription à payer.
- **Parole libre (après le MVP) :** une personne transcrit, une autre relit. Issue [#89](https://github.com/digitaleflex/ORQELYA/issues/89).
- **Les tons d'abord :** en fon, le ton change le sens. Chaque campagne cite une convention d'écriture, versionnée. Issue [#86](https://github.com/digitaleflex/ORQELYA/issues/86). Les lettres et la saisie sont dans [#80](https://github.com/digitaleflex/ORQELYA/issues/80) et [#81](https://github.com/digitaleflex/ORQELYA/issues/81).

### Ce qui existe vraiment pour le fon

Situation lue le 1er janvier 2027. Nous n'avons essayé aucun de ces modèles.

- [J'aime Ma Langue](https://www.jaimemalangue.bj/en/), projet public béninois, annonce 700 heures de fon et 2 507 contributeurs. Son [corpus](https://huggingface.co/datasets/JaimeMaLangue/JML-fon-speech-v1) est publié sous licence CC BY 4.0, usage commercial compris.
- D'après [FonBench](https://arxiv.org/html/2612.04743), de la même équipe, les modèles publics généraux se trompent sur plus d'un mot sur deux en fon. Les modèles entraînés sur ce corpus descendent à environ 14 à 16 % d'erreurs. Nous n'avons pas trouvé ces derniers en téléchargement.
- Entraîné avec des textes sans tons, le même type de modèle remonte à 60 % d'erreurs quand on compte les tons.
- [Une autre étude](https://arxiv.org/html/2606.22274v1) annonce 9 % d'erreurs sur un petit jeu de test, mais seulement 36,5 sur 100 de qualité jugée par des humains sur des vidéos réelles.

**Conséquences :** pas de transcription automatique dans le MVP, et toujours une relecture humaine ensuite. Collecter du fon générique ferait doublon. Ce corpus ne donne ni l'âge, ni le sexe, ni la variété parlée, d'après [son article](https://arxiv.org/pdf/2612.00019) : ORQELYA doit apporter ce qui lui manque, ou une autre langue ou un domaine précis.

## 4. Les métadonnées

Une information vit à un seul endroit. Un champ inconnu reste vide ; il n'est jamais deviné.

| Groupe | Exemples | Où | Issue |
|---|---|---|---|
| Phrase et règles | Texte, langue et son code ISO 639-3, version, convention d'écriture | `campagne_versions` | #65, #80, #86 |
| Prise | Date réelle, source, traitements actifs, navigateur et système en clair | `fiches_prises` | #84 |
| Mesures | Durée, format, canaux, volume, silence, début et fin de parole | `controles_audio` | #84 |
| Locuteur | Tranche d'âge, genre, variété parlée, langue maternelle | `fiches_locuteurs` | #85 |
| Accord | Usage, durée, texte exact | `accords` | #52 |
| Décision | Résultat, motif, date | `decisions` | - |
| Fichiers calculés | Recette, empreinte de l'original | `fichiers_derives` | #87 |

- **On ne collecte pas** la position GPS, l'adresse IP dans la fiche, le numéro de série, le nom du micro ni l'ethnie.
- Les fichiers audio ne contiennent pas ces informations : le nom du fichier est aléatoire et tout le reste est en base.
- Une fiche ajoutée porte un numéro de version. Une nouvelle information s'ajoute sans réécrire les anciennes voix.
- L'export reste en CSV et JSON lisibles. Une description au format [Croissant](https://docs.mlcommons.org/croissant/docs/croissant-spec-1.1.html) pourra s'ajouter avec les versions figées (#38).

## 5. Le suivi

- Chaque voix garde un identifiant unique du téléphone au dataset : celui de sa révision.
- L'étape d'une voix se **calcule** à partir des faits déjà en base : reçue, contrôlée, en revue, décidée, convertie, effacée. Un second journal finirait par contredire le premier.
- Une voix qui reste trop longtemps à une étape apparaît dans une liste, avec la raison et un bouton pour relancer. Issue [#88](https://github.com/digitaleflex/ORQELYA/issues/88).
- Le fil lisible d'une voix est dans [#60](https://github.com/digitaleflex/ORQELYA/issues/60), l'état général du service dans [#79](https://github.com/digitaleflex/ORQELYA/issues/79).

## Ce qui a été vérifié

Le 1er janvier 2027, dans Chromium 159 avec un faux micro et un son de synthèse : les trois traitements du téléphone sont actifs par défaut et se coupent sur demande. Traitements actifs, le même son sort avec une crête à +0,3 dB, donc saturée, contre -5,1 dB sans eux. Le faux micro a aussi rendu deux canaux malgré la demande d'un seul : le serveur doit mesurer, pas supposer.

**Pas vérifié :** aucun vrai téléphone, pas de Safari, pas de vraie voix. Les issues demandent ces essais avant de figer les réglages.
