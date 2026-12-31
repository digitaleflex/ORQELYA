# Image de l'application ORQELYA : serveur et interface. Lue par EFLEX, qui gère HTTPS et la base.
FROM node:26-alpine
ENV NODE_ENV=production PORT=3000 DOSSIER_VOIX=/app/voix VOLUME_OBLIGATOIRE=1
WORKDIR /app/serveur
COPY serveur/package.json serveur/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY serveur/ ./
COPY prototype/ /app/prototype/
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD wget -q -O /dev/null http://127.0.0.1:$PORT/api/sante || exit 1
# Démarre en root pour confier le volume des voix au compte « node », puis abandonne root (src/voix.ts).
CMD ["node", "src/serveur.ts"]
