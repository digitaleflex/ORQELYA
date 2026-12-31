import { creerApi } from './api.ts';
import { migrer, ouvrirBase } from './base.ts';
import { creerComptes, preparerPremierResponsable } from './comptes.ts';
import { lireConfig } from './config.ts';
import { copierVoix, creerCopies, effacerVoixRetirees, retrouverVoix } from './copies.ts';
import { preparerDossier, voixSurDisque } from './voix.ts';

const config = lireConfig();
await preparerDossier(config.dossierVoix, config.volumeObligatoire);
const base = ouvrirBase(config.baseDeDonnees);
const nouvelles = await migrer(base);
const voix = await voixSurDisque(config.dossierVoix);
const copies = creerCopies(config);
const outils = { base, voix, copies };
const app = await creerApi({ config, comptes: creerComptes(base, config), ...outils }, { journal: true });

const responsable = await preparerPremierResponsable(base, config.codeInstallation);
if (!responsable && !config.codeInstallation) app.log.warn('Aucun responsable : ajoutez la variable CODE_INSTALLATION puis redéployez.');
if (!copies) app.log.warn('Aucune copie de secours des voix : les réglages COPIE_S3 sont vides.');
await app.listen({ port: config.port, host: '0.0.0.0' });
app.log.info({ migrations: nouvelles }, 'Prêt');

let enCours: Promise<unknown> | null = null;
const entretenir = () => {
  enCours ??= effacerVoixRetirees(outils).catch((e) => app.log.error(e.message))
    .then(() => copierVoix(outils)).catch((e) => app.log.error(e.message))
    .finally(() => { enCours = null; });
};
enCours = retrouverVoix(outils).then(({ retrouvees, perdues }) => {
  if (retrouvees) app.log.info(`${retrouvees} voix remises en place depuis la copie de secours.`);
  if (perdues) app.log.error(`${perdues} voix manquent sur le disque et n'ont pas de copie utilisable.`);
}).catch((e) => app.log.error(e.message)).finally(() => { enCours = null; entretenir(); });
const minuterie = setInterval(entretenir, 2 * 60_000);

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => { // finit les demandes en cours
    clearInterval(minuterie);
    await app.close();
    await enCours;
    await base.end();
    process.exit(0);
  });
}
