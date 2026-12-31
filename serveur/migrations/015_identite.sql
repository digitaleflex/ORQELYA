-- Identité (#25) : l'envoi de courriels et la vérification de l'adresse.
-- Les comptes créés avant cette migration étaient utilisés sans vérification : on les considère
-- comme vérifiés pour ne pas les bloquer quand un service SMTP est réglé. Les nouveaux comptes
-- créés avec SMTP restent à vérifier ; sans SMTP, ils sont marqués vérifiés à l'inscription.
update "auth_user" set "emailVerified" = true where "emailVerified" = false;
