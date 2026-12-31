# Revue de sécurité — OWASP ASVS niveau 1

**Issue :** [#26](https://github.com/digitaleflex/ORQELYA/issues/26)
**Date de la revue technique :** 31 décembre 2026
**Périmètre :** serveur Fastify (`serveur/src/`), interface statique (`interface/js/`), schéma et migrations PostgreSQL, configuration et chaîne CI (`.github/`).
**Référentiel :** OWASP ASVS 4.0.3, niveau 1, avec les chapitres applicables à une application web et son API.
**Hors périmètre :** test d'intrusion payant, audit d'hébergement EFLEX, revue juridique des accords et de la conservation (#18, #23).

> **Signalement d'une vulnérabilité :** ne jamais ouvrir d'issue, de discussion ou de pull request publique pour une faille. Suivre [`SECURITY.md`](../../SECURITY.md) (signalement privé GitHub, ou contact du mainteneur sans détail d'exploitation). Cette revue n'inclut volontairement aucun détail exploitable.

## 1. Méthode et résultat d'ensemble

La revue a combiné :

- la lecture des routes et de leurs contrôles d'accès (`serveur/src/api.ts`), des comptes et sessions (`serveur/src/comptes.ts`), de la configuration (`serveur/src/config.ts`) et du stockage (`serveur/src/voix.ts`, `copies.ts`, `revue-courte.ts`) ;
- la lecture du modèle de données et des déclencheurs (`serveur/migrations/`) ;
- les tests d'API (`serveur/tests/api.test.ts`), dont une matrice de refus par rôle et par adresse ajoutée dans cette branche ;
- `npm audit` sur les dépendances verrouillées (`serveur/package-lock.json`) : aucune vulnérabilité connue signalée le 31 décembre 2026 ;
- la vérification des en-têtes HTTP, des cookies de session et des contrôles d'origine ;
- la configuration Dependabot et CodeQL ajoutée dans `.github/`.

**Résultat :** aucune vulnérabilité critique ou élevée n'a été identifiée dans le périmètre technique lors de cette revue interne. Les écarts de niveau 1 relèvent surtout de fonctions planifiées dans d'autres issues (#24 journal d'audit, #25 vérification d'adresse et mot de passe oublié, #30 conservation et restauration) et de la validation humaine qui reste à faire (§5). Les limites et risques résiduels sont listés au §4.

## 2. Contrôles vérifiés

### V2 — Authentification

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Longueur minimale des mots de passe | Conforme | 12 caractères minimum côté serveur (`MOT_DE_PASSE_MIN`) et dans l'interface ; 128 maximum, espaces acceptés, pas de troncature. |
| Stockage des mots de passe | Conforme | Hachage assuré par Better Auth (adaptateur base interne) ; aucun mot de passe en clair dans la base ou les journaux. |
| Limitation des tentatives | Conforme | 10 essais de connexion par adresse IP et 100 au total par fenêtre de 5 minutes (`serveur/src/limites.ts`), réponse `429` avec `Retry-After`. |
| Changement de mot de passe | Conforme | Demande le mot de passe actuel, révoque les autres sessions, ferme les sessions du membre lorsque le responsable réinitialise son mot de passe ou le désactive. |
| Vérification de l'adresse e-mail et récupération | **Écart connu** | Non implémentées ; suivies par #25. Le responsable peut donner un mot de passe provisoire. |
| Authentification à plusieurs facteurs | Non applicable au niveau 1 | — |

### V3 — Gestion des sessions

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Cookie de session | Conforme | `HttpOnly`, `Secure`, `SameSite=Lax` (vérifié par test), nom géré par Better Auth. |
| Expiration | Conforme | 30 jours, rafraîchie au plus une fois par 24 heures ; `getSession` sans rafraîchissement pour les contrôles de l'API. |
| Déconnexion | Conforme | `DELETE /api/session` ferme la session côté serveur et efface le cookie. |
| Compte désactivé | Conforme | Toute requête refuse le membre désactivé (`trouverMembre`), les sessions sont supprimées à la désactivation et une connexion sur compte désactivé est refusée sans conserver de session utile. |
| Fixation de session | Conforme | La session est recréée par Better Auth à la connexion ; le changement de mot de passe révoque les autres sessions. |
| Protection CSRF | Conforme | Toute méthode autre que `GET`/`HEAD` exige `Origin` égal à `URL_PUBLIQUE` ; `SameSite=Lax` en défense complémentaire. |

### V4 — Contrôle d'accès

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Autorisation côté serveur | Conforme | Chaque route vérifie la session, le rôle et, le cas échéant, l'appartenance à l'espace, la propriété de la voix ou l'affectation active. Les règles ne reposent jamais sur l'interface. |
| Moindre privilège par rôle | Conforme | Responsable : campagnes, équipe, affectations, export ; reviewer : écoute et décision des seules révisions affectées et non récusées, jamais le gestionnaire de campagne ni sa propre voix ; contributeur : accord, envoi et correction de ses seules voix. |
| Isolation par espace | Conforme pour l'espace unique actuel | Toutes les requêtes portent `espace_id` ; l'isolation multi-espaces viendra avec #33. |
| Contrôle d'objet direct | Conforme | Identifiants UUID validés par schéma ; les ressources d'un autre rôle ou d'un autre espace répondent `404` ou `403` selon le cas, sans fuite de données. |
| Matrice de refus par adresse | Conforme | Test `chaque adresse de l'API refuse les rôles non autorisés et les visiteurs sans session` couvre toutes les routes protégées : `401` sans session, `403` pour chaque rôle non autorisé, `404` pour les ressources hors périmètre. |

### V5 — Validation, assainissement et encodage

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Validation des entrées | Conforme | Schémas Fastify `additionalProperties: false`, tailles maximales, UUID, énumérations ; requêtes SQL paramétrées ; aucune concaténation de donnée utilisateur dans le SQL. |
| Taille des corps | Conforme | JSON limité à 300 ko ; audio à 2 Mo ; type audio reconnu par ses octets d'en-tête, pas par le type déclaré. |
| XSS et injection | Conforme | Interface construite avec `textContent`/`createElement` (`h`), aucun `innerHTML` ; CSP stricte `default-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'` ; CSV neutralise les formules. |
| Traversée de chemin | Conforme | Noms de fichiers audio générés (UUID) et contrôlés par expression régulière avant toute lecture ou écriture. |

### V7 — Journalisation et gestion des erreurs

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Messages d'erreur génériques | Conforme | Les erreurs `500` renvoient un message générique, les détails restent dans les journaux ; aucune trace de pile exposée. |
| Protection des journaux | Conforme | Cookies et en-tête `Authorization` masqués (`redact`) ; pas de journalisation des corps de requête. |
| Journal d'audit des actions sensibles | **Écart connu** | Les décisions, versions et affectations sont conservées en base avec auteur et date, mais il n'existe pas encore de journal d'audit centralisé ni d'alerte ; suivi par #24. |

### V8, V9, V10, V11, V12, V13 — Protection des données et logique métier

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| Intégrité des données financières | Conforme | Contraintes et déclencheurs en base : décisions et historiques en ajout seul, versions utilisées immuables, un seul accord actif, un seul enregistrement accepté par élément. |
| Opérations idempotentes | Conforme | Renvoi d'un même élément ou d'une même révision : pas de doublon ; accord et affectations protégés par contraintes et verrous. |
| Fichiers téléversés | Conforme dans le périmètre | Taille, format audio, empreinte SHA-256, stockage hors racine web, noms aléatoires, permissions `0600` ; contrôle du son côté serveur prévu par #27. |
| Communication | Conforme côté application | Application derrière relais HTTPS ; en-tête HSTS ajouté sur les réponses lorsque `URL_PUBLIQUE` est en HTTPS ; cookies `Secure`. |
| Secrets | Conforme | Aucun secret dans le dépôt ; `SECRET_SESSION` d'au moins 32 caractères et `CODE_INSTALLATION` contrôlés au démarrage ; copie S3 chiffrée AES-256-GCM. |
| Protection des données personnelles | Partielle, hors périmètre technique | Minimisation du nom dans les exports, retrait effectif des voix et copies ; durée de conservation et base juridique à faire valider (#18, #23, #30). |

### V14 — Configuration

| Point ASVS niveau 1 | État | Preuve ou remarque |
| --- | --- | --- |
| En-têtes de sécurité | Conforme | `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-store` par défaut et HSTS en HTTPS. |
| Fichiers exposés | Conforme | Seuls `index.html`, `style.css` et `js/*.js` sont servis ; le reste répond `404` (test dédié). |
| Dépendances | Conforme avec suivi continu | Versions exactes dans `package.json` et `package-lock.json`, installation `npm ci --ignore-scripts`, `npm audit` sans vulnérabilité connue au 31 décembre 2026 ; Dependabot et CodeQL activés dans `.github/`. |
| Mode de développement | Conforme | Pas de source map ni de débogage exposé ; journaux désactivés en test, activés en production avec masquage. |
| En-têtes de proxy | À vérifier au déploiement | `RELAIS` doit correspondre au nombre de relais HTTPS devant l'application pour que l'adresse IP de limitation soit juste. Crochets Dependabot et CodeQL à vérifier activés dans les réglages GitHub après fusion. |

## 3. Limites d'usage et espace disque ajoutés

- `serveur/src/limites.ts` définit 12 types d'action (`inscription`, `session`, `invitation`, `compte`, `equipe`, `campagne`, `affectation`, `accord`, `envoi`, `decision`, `lecture`, `audio`). Chaque action a une limite par compte (ou par adresse IP pour les actions publiques) et une limite globale, avec fenêtre de 5 minutes (10 minutes pour l'inscription). Le tableau détaillé est dans [`serveur/README.md`](../../serveur/README.md#limites-dusage).
- Une limite atteinte renvoie `429`, un message propre à l'action et `Retry-After`. Pour l'envoi d'une voix, le message précise que l'enregistrement reste gardé sur le téléphone ; l'interface conserve déjà la prise en cas d'erreur et permet de réessayer sans la perdre.
- Les compteurs sont en mémoire, donc par instance et remis à zéro au redémarrage : suffisant pour le serveur unique actuel, à remplacer par un stockage partagé si plusieurs instances sont ajoutées.
- `serveur/src/voix.ts` expose l'espace libre du volume des voix (`statfs`). Avant toute écriture d'un nouvel envoi ou d'une correction, l'API compare cet espace à `ESPACE_DISQUE_MIN_MO` (200 Mo par défaut). Sous le seuil, elle répond `507` sans rien écrire, avec un message invitant à conserver la prise sur le téléphone et à prévenir le responsable. La revue, l'export et les décisions restent disponibles.
- La dépendance `@fastify/rate-limit` a été retirée : la limitation est faite par le module interne, sans dépendance tierce supplémentaire.

## 4. Risques résiduels et points à suivre

1. **Relecture par une personne nommée non faite** : voir §5. C'est le seul critère d'acceptation de #26 qui ne peut pas être automatisé.
2. **Vérification d'adresse et récupération de mot de passe** absentes (#25) ; un responsable peut donner un mot de passe provisoire.
3. **Journal d'audit dédié** absent (#24) ; les traces métier sont en base mais pas centralisées ni alertées.
4. **Conservation et restauration** des voix à valider (#30) et cadre juridique de l'accord à faire relire (#18, #23).
5. **Limites en mémoire** : pas de plafond partagé entre plusieurs instances ; un redémarrage remet les compteurs à zéro.
6. **`SameSite=Lax`** conservé pour ne pas casser la navigation ; la protection CSRF repose d'abord sur le contrôle d'`Origin` strict, testé.
7. **Pas de test d'intrusion externe** : hors périmètre de l'issue et non réalisé.
8. **Configuration GitHub** : Dependabot et CodeQL sont déclarés dans `.github/` ; leur exécution réelle et l'activation du signalement privé de vulnérabilités se vérifient dans les réglages du dépôt après fusion.

## 5. Ce qui reste à faire par une personne nommée

Le critère « La relecture est faite par une personne nommée dans l'issue » de #26 **n'est pas rempli** par cette revue technique. Une personne nommée dans l'issue doit :

- [ ] relire ce document et le diff de la branche `issue/26-security` (limites, seuil disque, en-têtes, durcissement des comptes, tests de refus) ;
- [ ] vérifier les réglages GitHub : Dependabot, CodeQL et signalement privé des vulnérabilités ;
- [ ] confirmer que les écarts connus (#24, #25, #30) sont acceptés comme dettes avant l'ouverture au public, ou ouvrir une alerte privée selon `SECURITY.md` si elle constate une faille ;
- [ ] inscrire son nom et la date de sa relecture dans l'issue #26. Sans ce nom, l'issue ne peut pas être considérée comme terminée, même si les tests et l'analyse automatique passent.

Toute faille découverte pendant cette relecture humaine doit être signalée en privé selon [`SECURITY.md`](../../SECURITY.md), jamais dans l'issue.
