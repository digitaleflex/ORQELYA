# Décisions techniques

La [structure du projet](../PROJECT_STRUCTURE.md#10-décisions-architecturales-à-prendre-avant-le-scaffolding) demande huit décisions avant de construire. Les voici, avec leur état.

**État commun :** *proposé*, sauf mention contraire. Ces choix sont déjà appliqués dans la [PR #14](https://github.com/digitaleflex/ORQELYA/pull/14), pour que le prototype puisse être essayé. Ils deviennent officiels après l'accord du responsable principal de la maintenance, demandé dans [#18](https://github.com/digitaleflex/ORQELYA/issues/18).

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
