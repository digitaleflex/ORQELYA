// Petit serveur de fichiers pour essayer le prototype en local.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

createServer(async (req, res) => {
  try {
    const chemin = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const fichier = normalize(join(racine, chemin === '/' ? 'index.html' : chemin));
    const type = types[extname(fichier)];
    if (!fichier.startsWith(racine.endsWith(sep) ? racine : racine + sep) || !type) throw new Error('refusé');
    const contenu = await readFile(fichier);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(contenu);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Introuvable');
  }
}).listen(port, '127.0.0.1', () => console.log(`Prototype : http://localhost:${port}`));
