// Commandes d'administration, pour un serveur où l'on a un terminal.
//   node src/commandes.ts inviter-responsable
//   node src/commandes.ts nouveau-mot-de-passe personne@exemple.org
import { migrer, ouvrirBase, transaction } from './base.ts';
import { changerMotDePasse, creerComptes, creerInvitation } from './comptes.ts';
import { lireConfig } from './config.ts';

const [commande, argument] = process.argv.slice(2);
const config = lireConfig();
const base = ouvrirBase(config.baseDeDonnees);
try {
  if (commande === 'inviter-responsable') {
    await migrer(base);
    const { rows: [espace] } = await base.query('select id from espaces order by cree_le limit 1');
    const code = await creerInvitation(base, { espaceId: espace.id, role: 'responsable', places: 1, auteur: null });
    console.log(`Lien valable 14 jours, pour une seule personne :\n${config.urlPublique}/#invitation=${code}`);
  } else if (commande === 'nouveau-mot-de-passe' && argument) {
    const { rows: [compte] } = await base.query('select id from auth_user where email = $1', [argument.trim().toLowerCase()]);
    if (!compte) throw new Error('Aucun compte avec ce courriel.');
    const motDePasse = await transaction(base, (c) => changerMotDePasse(c, creerComptes(base, config), compte.id));
    console.log(`Nouveau mot de passe : ${motDePasse}\nLes anciennes sessions sont fermées.`);
  } else {
    throw new Error('Commandes : inviter-responsable, nouveau-mot-de-passe <courriel>');
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally { await base.end(); }
