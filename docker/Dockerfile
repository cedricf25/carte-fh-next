# Image de carte-fh.fr. Construite sur le serveur de rncmobile par le workflow
# .github/workflows/deploy.yml ; voir docs/deploiement.md.
#
# Aucune base n'est interrogée au build : les données sont des instantanés ANFR
# (fichiers .json.gz) lus à l'exécution dans le volume monté sur /data.

# Etape 1 : Dépendances
FROM node:22-alpine AS deps

RUN apk add --no-cache libc6-compat

WORKDIR /app

COPY package*.json ./
RUN npm ci

# Etape 2 : Build
FROM node:22-alpine AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_BASE_URL=""
ENV NEXT_PUBLIC_BASE_URL=${NEXT_PUBLIC_BASE_URL}
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# Etape 3 : Runner — DERNIÈRE ÉTAPE, VOLONTAIREMENT
#
# `docker build` sans `--target` construit la dernière étape du fichier : une
# étape ajoutée après celle-ci deviendrait silencieusement l'image du site.
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATA_DIR=/data

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Pays des visiteurs : sans la base des villes (110 Mo gardés en mémoire), geoip-lite
# se rabat sur celle des pays (6 Mo).
RUN rm -f node_modules/geoip-lite/data/geoip-city*

# Import ANFR, lancé à la main dans le conteneur (docs/deploiement.md). Il vit
# dans /opt/import, à part du standalone : celui-ci n'embarque que les
# dépendances tracées par Next, et `unzipper` n'en fait pas partie. Les chemins
# relatifs (scripts/ → src/lib/, src/services/) sont conservés tels quels.
WORKDIR /opt/import
COPY --from=builder /app/scripts/import-anfr.mjs /app/scripts/build-stats.mjs /app/scripts/build-history.mjs ./scripts/
COPY --from=builder /app/src/lib ./src/lib
COPY --from=builder /app/src/services/dataFiles.js ./src/services/
COPY --from=builder /app/package.json /tmp/package.json
RUN UNZIPPER_VERSION=$(node -p "require('/tmp/package.json').dependencies.unzipper") \
    && npm install --no-audit --no-fund --no-package-lock "unzipper@${UNZIPPER_VERSION}" \
    && rm /tmp/package.json \
    && npm pkg set type=module \
    && npm cache clean --force \
    && rm -rf src/lib/__tests__ \
    # Les scripts doivent trouver tous leurs imports : lancé sans argument, l'import
    # s'arrête sur son message d'usage, ou sur ERR_MODULE_NOT_FOUND s'il manque un
    # fichier à copier ici. Sans ce contrôle, l'image se construit et le cron casse.
    && node scripts/import-anfr.mjs 2>&1 | grep -q "Usage"

WORKDIR /app
RUN mkdir -p /data && chown nextjs:nodejs /data

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
