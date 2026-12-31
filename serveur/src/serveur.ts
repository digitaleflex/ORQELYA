import { affecterAutomatiquement } from './affectation.ts';
import { creerApi } from './api.ts';
import { attendreBase, migrer, ouvrirBase } from './base.ts';
import { creerComptes, preparerPremierResponsable } from './comptes.ts';
import { lireConfig } from './config.ts';
import { creerControles } from './controles.ts';
import { copierVoix, creerCopies, effacerVoixRetirees, retrouverVoix } from './copies.ts';
import { creerEnvoyeur } from './courriel.ts';
import { terminerRevues } from './revue-courte.ts';
import { preparerDossier, voixSurDisque } from './voix.ts';

const config = lireConfig();
await preparerDossier(config.dossierVoix, config.volumeObligatoire);
const base = ouvrirBase(config.baseDeDonnees);
await attendreBase(base);
const nouvelles = await migrer(base);
const voix = await voixSurDisque(config.dossierVoix);
const copies = creerCopies(config);
let journalControles = (_message: string) => {};
const controles = creerControles({ base, config, voix, journal: (message) => journalControles(message) });
const courriel = creerEnvoyeur(config.smtp);
const outils = { base, voix, copies, controles, courriel };
const app = await creerApi({ config, comptes: creerComptes(base, config, courriel), ...outils }, { journal: true });
journalControles = (message) => app.log.info(message);
await controles.demarrer();

const responsable = await preparerPremierResponsable(base, config.codeInstallation);
if (!responsable && !config.codeInstallation) app.log.warn('Aucun responsable : ajoutez la variable CODE_INSTALLATION puis redéployez.');
if (!courriel) app.log.info('Aucun envoi de courriel : réglez SMTP_URL et SMTP_EXPEDITEUR pour activer les liens et invitations par e-mail.');
if (!config.conserverVoix) app.log.info('Mode sans conservation : chaque voix est effacée après sa revue.');
else if (!copies) app.log.warn('Aucune copie de secours des voix : les réglages COPIE_S3 sont vides.');
await app.listen({ port: config.port, host: '0.0.0.0' });
app.log.info({ migrations: nouvelles }, 'Prêt');

let enCours: Promise<unknown> | null = null;
const entretenir = () => {
  enCours ??= effacerVoixRetirees(outils).catch((e) => app.log.error(e.message))
    .then((): Promise<unknown> => (config.conserverVoix ? copierVoix(outils) : terminerRevues(outils))).catch((e) => app.log.error(e.message))
    // Rattrape une voix restée sans reviewer : panne, adresse vérifiée entre-temps, mandat expiré.
    .then((): Promise<unknown> => (config.affectationAuto ? affecterAutomatiquement(base) : Promise.resolve())).catch((e) => app.log.error(e.message))
    .finally(() => { enCours = null; });
};
enCours = (config.conserverVoix ? retrouverVoix(outils) : Promise.resolve({ retrouvees: 0, perdues: 0 })).then(({ retrouvees, perdues }) => {
  if (retrouvees) app.log.info(`${retrouvees} voix remises en place depuis la copie de secours.`);
  if (perdues) app.log.error(`${perdues} voix manquent sur le disque et n'ont pas de copie utilisable.`);
}).catch((e) => app.log.error(e.message)).finally(() => { enCours = null; entretenir(); });
const minuterie = setInterval(entretenir, 2 * 60_000);

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => { // finit les demandes en cours
    clearInterval(minuterie);
    await app.close();
    await enCours;
    await controles.arreter();
    await base.end();
    process.exit(0);
  });
}
