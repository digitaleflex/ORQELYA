// Envoi de courriels par SMTP, réglé uniquement par variables d'environnement (#25).
// Sans réglage SMTP, aucun envoyeur n'est créé et l'application fonctionne comme avant.
import nodemailer from 'nodemailer';
import type { Smtp } from './config.ts';

export type MessageCourriel = { a: string; sujet: string; texte: string };
export type Envoyeur = { envoyer(message: MessageCourriel): Promise<void> };

export function creerEnvoyeur(smtp: Smtp | null): Envoyeur | null {
  if (!smtp) return null;
  const adresse = new URL(smtp.url);
  const transport = nodemailer.createTransport({
    host: adresse.hostname,
    port: adresse.port ? Number(adresse.port) : adresse.protocol === 'smtps:' ? 465 : 587,
    secure: adresse.protocol === 'smtps:',
    ...(adresse.username && { auth: { user: decodeURIComponent(adresse.username), pass: decodeURIComponent(adresse.password) } }),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    envoyer: async ({ a, sujet, texte }) => {
      await transport.sendMail({ from: smtp.expediteur, to: a, subject: sujet, text: texte });
    },
  };
}
