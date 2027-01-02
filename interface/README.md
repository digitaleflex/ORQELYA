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
| `js/responsable.js` | Vue d'ensemble, campagnes, sommes dues, équipe, historique |
| `js/compte.js` | Profil, mot de passe, accords donnés |
| `js/dom.js`, `js/lecteur.js` | Boutons, champs, dessins, messages et lecteur audio |
| `js/audio.js` | Micro et préparation du son |
| `js/domaine.js` | Règles du parcours, utilisées aussi par le serveur |
| `js/api.js` | Toutes les demandes au serveur |

## Ajouter une page

1. Écrivez une fonction qui reçoit le contexte (`donnees`, `moi`, `api`, `args`, `aller`) et renvoie ses éléments.
2. Ajoutez-la à `PAGES` dans `js/app.js`, sous chaque rôle qui y a droit. Mettez `fixe: true` si elle contient un formulaire, pour qu'une mise à jour des données n'efface pas la saisie.
3. Ajoutez un lien dans `NAV` si elle doit être dans la navigation.

Cacher une page ne protège rien : les droits se vérifient dans `serveur/src/api.ts`.

## Règles à garder

- L'écran du studio est orange seulement quand le micro est ouvert.
- La case de l'accord n'est jamais cochée d'avance.
- Accepter et rejeter restent bloqués tant que la voix n'a pas été écoutée jusqu'au bout.
- Un texte venu d'une personne passe par `h()`, jamais par `innerHTML`.
- La couleur ne porte jamais seule une information.

Les règles du parcours se testent avec `npm test`. Le parcours complet dans un navigateur est dans `serveur/tests/parcours.cjs`.

## Appareils et navigateurs essayes

Aucun essai sur telephone reel n'a encore ete note. Les essais prevus pour le jalon 1 :

| Appareil | Systeme | Navigateur | Resultat |
|---|---|---|---|
| _a completer_ | | | |

Pannes mobiles deja traitees dans js/audio.js : enregistrement vide refuse, AudioContext remis en marche au retour d'arriere-plan, MediaRecorder.start() sans intervalle, autoGainControl demande explicitement.
