# Décisions techniques

La [structure du projet](../PROJECT_STRUCTURE.md#10-décisions-architecturales-à-prendre-avant-le-scaffolding) demande huit décisions avant de construire. Les voici, avec leur état.

**État commun :** *proposé*, sauf mention contraire. Ces choix sont déjà appliqués dans la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), pour que le prototype puisse être essayé. Ils deviennent officiels après l'accord du responsable principal de la maintenance, demandé dans [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

Les décisions 9 et 10 portent sur le produit et le design. Elles s'ajoutent aux huit demandées, et chacune indique son propre état.

Pour changer une décision, ne réécrivez pas l'ancienne : marquez-la *remplacée* et ajoutez la nouvelle à la suite.

## 1. Langage, framework et interface

- **Contexte :** un prototype utile vite, hébergeable partout et facile à faire évoluer.
- **Décision :** Node.js 26 et TypeScript, avec Fastify 5. Interface en HTML, CSS et JavaScript, sans framework ni compilation.
- **Écarté :** Next.js, car il obligerait à réécrire une interface qui marche, sans gain aujourd'hui ; NestJS, plus lourd que nécessaire ; les microservices.
- **Conséquences :** les règles du parcours sont écrites une seule fois pour le navigateur et le serveur. Si les écrans deviennent trop nombreux, React avec Vite reste possible sans toucher au serveur.

## 2. Base de données

- **Contexte :** des sommes dues, des accords et des décisions qui doivent rester exacts.
- **Décision :** PostgreSQL, avec du SQL direct et des migrations numérotées. Pas d'ORM.
- **Écarté :** Supabase hébergé par nos soins, qui ajoute une dizaine de services à maintenir ; un ORM, tant que les requêtes restent peu nombreuses.
- **Conséquences :** les contraintes importantes sont dans la base. Les migrations ne font qu'ajouter.

## 3. Comptes et droits

- **Décision :** Better Auth dans l'application, avec une adresse e-mail, un mot de passe et une session par cookie. Le rôle est rangé par espace. L'inscription libre ne crée qu'un compte contributeur ; les autres rôles entrent par invitation.
- **Conséquences :** les comptes restent dans notre base. L'envoi d'e-mails passe par SMTP, réglé par `SMTP_URL` et `SMTP_EXPEDITEUR` ([#25](https://github.com/digitaleflex/ORQELYA/issues/25)) ; sans ces variables, l'application garde son fonctionnement manuel, et le service d'envoi reste à choisir et à créer par l'équipe. Les rôles détaillés de la spécification viendront avec [#22](https://github.com/digitaleflex/ORQELYA/issues/22) et [#33](https://github.com/digitaleflex/ORQELYA/issues/33).

## 4. Stockage des voix

- **Décision :** des fichiers dans un dossier privé, hors de la base, derrière une petite interface (écrire, lire, supprimer, vérifier la présence). Un stockage compatible S3 pourra la remplacer.
- **Écarté :** le son dans la base ; MinIO, archivé en avril 2026.
- **Conséquences :** changer de stockage ne touche pas au reste. Pour le premier test, rien n'est conservé.

## 5. Tâches de fond et traitement du son

- **Décision :** une minuterie dans l'application pour effacer et copier les voix. FFmpeg et pg-boss (qui utilise PostgreSQL) mesurent le son en arrière-plan depuis [#27](https://github.com/digitaleflex/ORQELYA/issues/27).
- **Écarté :** Redis et une file séparée, tant que PostgreSQL suffit.
- **Conséquences :** la durée et le volume mesurés par le navigateur restent indicatifs ; ceux du serveur sont conservés avec la version des contrôles. L'image Docker installe FFmpeg et reste utilisable avec 1 Go de mémoire.

## 6. Paiements

- **Décision :** l'application calcule les sommes dues, sans rien payer. Les règlements seront d'abord notés à la main ([#35](https://github.com/digitaleflex/ORQELYA/issues/35)). Le Mobile Money viendra plus tard, dans une autre décision.
- **Conséquences :** aucune donnée bancaire n'est collectée aujourd'hui.

## 7. Hébergement, secrets et sauvegardes

- **État :** l'hébergement sur EFLEX puis sur un serveur dédié est **décidé** par Giovany. Le reste est proposé.
- **Décision :** une image Docker unique. EFLEX pour le prototype, un serveur dédié après sa validation. Les tests passent sur GitHub avant la fusion, et la fusion lance la mise à jour.
- **Conséquences :** l'application ne dépend pas d'EFLEX. EFLEX ne sauvegarde pas les fichiers de voix, et revenir à une version ne restaure pas la base. Rien n'a encore été essayé sur EFLEX ([#15](https://github.com/digitaleflex/ORQELYA/issues/15)).

## 8. Confidentialité et conservation

- **Contexte :** une voix est une donnée personnelle, même sans nom.
- **Décision :** l'accord est obligatoire avant tout envoi, et son texte exact est gardé. L'export ne contient pas le nom. Un retrait efface les voix et leurs copies.
- **À confirmer :** la durée de conservation et la somme due après un retrait ([#18](https://github.com/digitaleflex/ORQELYA/issues/18)).
- **Conséquences :** un juriste doit relire l'accord et le cadre applicable avant toute vraie collecte.

## 9. Plateformes d'inspiration pour les parcours

- **État :** *proposé*, ajouté à la demande de Giovany le 1er janvier 2027.
- **Contexte :** des plateformes connues ont déjà résolu une partie de nos parcours. Une référence commune évite de tout réinventer et aide à trancher un choix d'écran.
- **Décision :** s'inspirer de quatre plateformes, chacune pour un parcours précis. Karya et Common Voice passent en premier, car elles sont les plus proches de la collecte de voix.

| Plateforme | Ce qu'elle fait | Ce que nous en gardons | Pour qui |
|---|---|---|---|
| [Karya](https://time.com/6297403/india-ai-karya-startup) | Lire une phrase sur son téléphone, être payé, puis recevoir un bonus si la voix est validée | Une seule tâche simple à la fois, et un gain toujours visible | Contributeur |
| [Mozilla Common Voice](https://community.mozilla.org/en/activities/contributing-to-common-voice/) | Enregistrer au moins cinq phrases par envoi, et valider une voix par oui ou par non | De petites séries et une écoute rapide | Contributeur, reviewer |
| [Label Studio](https://docs.humansignal.com/guide/quality) | Accepter, corriger ou rejeter à la suite, et suivre l'accord entre annotateurs | Un enchaînement sans retour à la liste, et un suivi de la qualité | Reviewer, responsable |
| [Prolific](https://researcher-help.prolific.com/en/articles/445230-prolific-s-payment-model) | Réserver le budget à la publication, puis payer à l'approbation | Un parcours clair, de la campagne au paiement | Responsable, client |

- **Limites :** on reprend des idées de parcours, ni le design ni le code. Ces plateformes ont été étudiées dans leur documentation et dans la presse, sans être essayées. Le gain toujours visible est notre choix : la source sur Karya n'en parle pas. La revue de Label Studio n'existe que dans sa version payante.
- **Écarté :** copier une plateforme entière, ou remplacer le moteur par l'une d'elles.
- **Conséquences :** ces exemples n'ajoutent aucune fonctionnalité au MVP. Une idée retenue a sa propre issue. En cas de désaccord, la [spécification du domaine](../02-domain/DOMAIN_SPECIFICATION.md) l'emporte : par exemple, un rejet garde toujours un motif.

## 10. Organisation des écrans inspirée de GitHub

- **État :** *proposé*. Giovany pense à GitHub, sans certitude. Ce point n'est pas tranché.
- **Contexte :** la vision d'ORQELYA applique déjà aux données le principe de la pull request. Mais GitHub s'adresse à des habitués sur ordinateur, alors que nos contributeurs enregistrent surtout au téléphone.
- **Proposition :** s'inspirer de GitHub pour l'organisation des écrans du responsable et du reviewer : listes denses, états clairs, historique visible et [revue comme une pull request](https://docs.github.com/en/pull-requests/reference/pull-request-reviews) (approuver, demander une correction, garder chaque décision dans un fil).
- **Ce qui ne change pas :** l'écran du contributeur reste très simple, avec une action à la fois. Les couleurs, les formes et la police restent celles de la maquette, elle-même à confirmer dans [#18](https://github.com/digitaleflex/ORQELYA/issues/18).
- **Écarté :** reprendre l'apparence de GitHub, ou donner la même interface à tous les rôles.
- **Conséquences si la proposition est acceptée :** seules les pages du responsable et du reviewer sont à revoir, chacune dans sa propre issue. D'ici là, aucun écran ne change.
