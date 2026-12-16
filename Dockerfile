ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:${NODE_VERSION}-alpine
# tini: the bot handles no signal, a stop would wait for SIGKILL
RUN apk add --no-cache tini
# The commands read the hours typed on Discord in local time
ENV NODE_ENV=production \
    TZ=Europe/Paris
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY public ./public
USER node
EXPOSE 4000
ENTRYPOINT ["/sbin/tini","-s","--"]
CMD ["node","dist/index.js"]
