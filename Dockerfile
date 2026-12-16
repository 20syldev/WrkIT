ARG NODE_VERSION=22

# Debian, not Alpine: node-canvas (QR codes, avatars) only ships prebuilt binaries for glibc
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./

# Install scripts stay off, except the one of canvas that downloads its binary
RUN npm ci --omit=dev --ignore-scripts && npm rebuild canvas && npm cache clean --force

FROM node:${NODE_VERSION}-bookworm-slim
# tini: the bot handles no signal, a stop would wait for SIGKILL
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -f /var/lib/apt/lists/*_*

# Time zone of the log timestamps
ENV NODE_ENV=production \
    TZ=Europe/Paris
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY public ./public
USER node
EXPOSE 4000
ENTRYPOINT ["/usr/bin/tini","-s","--"]
CMD ["node","dist/index.js"]
