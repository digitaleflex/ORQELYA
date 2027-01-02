# Règles pour écrire du code dans ORQELYA

Pour toute personne ou tout agent qui code ici. Le but n'est pas un petit nombre de lignes, mais **aucune ligne inutile** et un code qui se lit du premier coup.

Lisez d'abord l'[issue #43](https://github.com/digitaleflex/ORQELYA/issues/43) : ordre du travail, installation, tests, règles de code et liste « une issue est terminée quand ». Ce fichier ne les répète pas.

## Avant d'écrire

1. **Cherchez l'existant.** Une règle métier est peut-être déjà dans `interface/js/domaine.js`, un élément d'écran dans `interface/js/dom.js`, une aide de test dans `serveur/tests/aide.ts`. Node.js, Fastify, PostgreSQL ou le navigateur font peut-être déjà le travail.
2. **Relisez l'issue.** Faites ce qu'elle demande, tout ce qu'elle demande, et rien d'autre. Un défaut trouvé en chemin devient une autre issue.
3. **Pour un écran,** suivez aussi [Dessiner un écran](interface/README.md#dessiner-un-écran).

## En écrivant

- Choisissez la solution la plus simple qui respecte tous les critères de l'issue.
- Pas d'abstraction, d'option ou de paramètre « pour plus tard ». Une fonction utilisée une seule fois se justifie si son nom rend la lecture plus claire.
- Pas de gestion d'un cas qui ne peut pas arriver. Les entrées, les droits, l'argent et le consentement se vérifient toujours.
- Une nouvelle dépendance doit remplacer plus de complexité qu'elle n'en apporte.
- Supprimez ce que votre changement rend inutile : fonctions, styles, tests, textes et documentation.
- Ne raccourcissez pas au prix de la clarté : pas de ligne dense, de nom abrégé ni de test retiré.

## Avant la pull request

Relisez votre diff ligne par ligne : si on retire cette ligne, qu'est-ce qui casse ? Si rien ne casse, retirez-la. Puis, avec les [tests](serveur/README.md#travailler-en-local) :

```sh
git fetch origin master
npm ci --ignore-scripts   # à la racine du dépôt
npm run sobriete
```

## Ce que GitHub contrôle

Le contrôle **Sobriété** compare la pull request à `master`. Il refuse ce qu'elle **ajoute** ; les défauts déjà présents sont signalés sans bloquer.

| Refusé | Limite |
| --- | --- |
| Code mort | Fichier, export ou dépendance sans utilisation |
| Code copié | 5 lignes et 50 éléments de code identiques, hors tests |
| Fonction trop compliquée | Plus de 20 chemins possibles, ou complexité de lecture au-dessus de 15, hors tests |
| Fichier trop long | Plus de 500 lignes, hors tests |
| Imports en boucle | Aucun |

- L'outil ne voit pas une fonction interne inutilisée, et ne refuse pas une fonction longue mais simple : c'est à la relecture d'en juger.
- Ne découpez pas une fonction juste pour passer sous la limite. Cherchez d'abord à retirer des cas.
- **Exception :** `// fallow-ignore-next-line <règle> -- <raison>`. La raison est obligatoire et se discute à la relecture. Ne changez pas les limites de `.fallowrc.jsonc` dans une pull request de code.
- Déplacer du code ancien dans un nouveau fichier (#49, #56) ne bloque pas : il reste compté comme ancien.
