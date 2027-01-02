# Pages d'ORQELYA

HTML, CSS et modules JavaScript, sans dépendance ni compilation. Le [serveur](../serveur/README.md) envoie ces fichiers tels quels : une page modifiée se voit en rechargeant le navigateur.

| Fichier | Rôle |
| --- | --- |
| `style.css` | Couleurs, formes et mise en page. Les couleurs sont au début du fichier |
| `police/onest.woff2`, `police/OFL.txt` | Police Onest et sa licence, servies par l'application avec un cache long |
| `js/app.js` | Liste des pages, adresses, navigation et démarrage |
| `js/publiques.js` | Accueil, inscription, invitation, connexion, mot de passe oublié, nouveau mot de passe et vérification d'adresse |
| `js/contributeur.js` | Campagnes, accord, studio, mes voix, mes gains |
| `js/reviewer.js` | File, poste d'écoute, décisions |
| `js/responsable-apercu.js` | Vue d'ensemble |
| `js/responsable-campagnes.js` | Liste des campagnes, et une campagne |
| `js/responsable-regles.js` | Création, modification et nouvelle version |
| `js/responsable-sommes.js` | Sommes dues et lots |
| `js/responsable-equipe.js` | Équipe et historique |
| `js/compte.js` | Profil, mot de passe, accords donnés |
| `js/dom.js`, `js/lecteur.js` | Boutons, champs, dessins, messages et lecteur audio |
| `js/carrousel.js` | Éléments à glisser de côté sur téléphone, avec leurs flèches |
| `js/audio.js` | Micro et préparation du son |
| `js/domaine.js` | Règles du parcours, utilisées aussi par le serveur |
| `js/api.js` | Toutes les demandes au serveur |

## Ajouter une page

1. Écrivez une fonction qui reçoit le contexte (`donnees`, `moi`, `api`, `args`, `aller`) et renvoie ses éléments.
2. Ajoutez-la à `PAGES` dans `js/app.js`, sous chaque rôle qui y a droit. Mettez `fixe: true` si elle contient un formulaire, pour qu'une mise à jour des données n'efface pas la saisie.
3. Ajoutez un lien dans `NAV` si elle doit être dans la navigation.

Cacher une page ne protège rien : les droits se vérifient sur le serveur, dans `serveur/src/acces.ts` et `serveur/src/routes/`.

## Règles à garder

- L'écran du studio est orange seulement quand le micro est ouvert.
- La case de l'accord n'est jamais cochée d'avance.
- Accepter et rejeter restent bloqués tant que la voix n'a pas été écoutée jusqu'au bout.
- Un texte venu d'une personne passe par `h()`, jamais par `innerHTML`.
- La couleur ne porte jamais seule une information.

Les règles du parcours se testent avec `npm test`. Le parcours complet dans un navigateur est dans `serveur/tests/parcours.cjs`.

## Dessiner un écran

La [palette et les formes](style.css) donnent l'identité d'ORQELYA. Ces règles évitent une page qui ressemble à toutes les autres.

- **Montrez le produit.** Un morceau d'écran réel, avec un exemple marqué comme fictif, explique mieux qu'une icône.
- **Une seule action pleine par vue.** Les autres boutons sont en contour. Un bouton commence par un verbe et dit ce qui va se passer.
- **Pas de décor automatique :** trois cartes identiques avec une icône, une coche devant chaque ligne, un dégradé, un effet de verre, une ombre sous ce qui ne flotte pas.
- **Groupez par l'espace.** L'écart entre deux groupes vaut au moins le double de l'écart dans un groupe. Un trait vient ensuite, une carte en dernier.
- **Pas de long défilement sur téléphone.** Une suite d'éléments du même genre se glisse de côté : le suivant dépasse au bord, et deux flèches font la même chose que le doigt. Rien ne défile tout seul.
- **Coins emboîtés :** le rayon extérieur vaut le rayon intérieur plus la marge entre les deux.
- **Une animation explique quelque chose.** Pour une réponse à un geste, 150 à 250 ms. Elle s'arrête si l'appareil demande moins de mouvement, et un texte ou une icône dit la même chose.
- **Rien d'inventé :** ni chiffre, ni témoignage, ni logo de client, ni lien vers une page qui n'existe pas.
- **Une erreur dit comment la réparer,** à côté de l'endroit concerné. Une page vide dit quoi faire ensuite.

Avant la pull request, regardez l'écran à 360 px de large, avec un zoom de 200 % et au clavier seul. Mesurez le contraste sur le fond réellement affiché : 4,5 pour 1, ou 3 pour 1 pour un grand titre. Passez aussi par les états vide, chargement, erreur et hors ligne.

Ces règles s'inspirent des skills [anti-vibecode et better](https://github.com/Melvynx/shared-skills), réécrites pour ORQELYA. Ce dépôt ne publie pas de licence : ne copiez pas ses fichiers ici.

## Appareils et navigateurs essayes

Aucun essai sur telephone reel n'a encore ete note. Les essais prevus pour le jalon 1 :

| Appareil | Systeme | Navigateur | Resultat |
|---|---|---|---|
| _a completer_ | | | |

Pannes mobiles deja traitees dans js/audio.js : enregistrement vide refuse, AudioContext remis en marche au retour d'arriere-plan, MediaRecorder.start() sans intervalle, autoGainControl demande explicitement.
