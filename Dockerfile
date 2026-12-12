# Produktions-Image: baut das Frontend (Vite) und liefert es zusammen mit der
# API aus einem Node-Prozess aus (gleicher Origin → kein CORS). Build-Kontext
# ist die Monorepo-Wurzel (Repository-Wurzel).

# --- Build-Stufe: Abhängigkeiten + Frontend-Build ---
FROM node:22-alpine AS build
WORKDIR /app

# Manifeste zuerst kopieren → npm-Cache-Layer bleibt bei reinen Quelländerungen erhalten.
COPY package.json package-lock.json ./
COPY packages/gedcom-core/package.json packages/gedcom-core/
COPY apps/server/package.json apps/server/
# Desktop-Workspace nur für ein konsistentes Lockfile (npm ci); wird im Image nicht genutzt.
COPY apps/desktop/package.json apps/desktop/
RUN npm ci

COPY . .
RUN npm run build            # → /app/dist

# --- Laufzeit-Stufe ---
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

# node_modules und Quellen aus der Build-Stufe übernehmen (Server läuft via tsx).
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY packages ./packages
COPY apps/server ./apps/server
COPY --from=build /app/dist ./dist

# Der Server liefert das gebaute Frontend aus und legt Medien hier ab.
ENV STATIC_DIR=/app/dist
ENV MEDIA_DIR=/app/data/media
EXPOSE 3001

CMD ["npm", "run", "start", "-w", "@stemmly/server"]
