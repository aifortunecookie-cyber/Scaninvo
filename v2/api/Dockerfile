FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
COPY migrations ./migrations
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S scaninvo && adduser -S scaninvo -G scaninvo
RUN mkdir -p /data/uploads && chown -R scaninvo:scaninvo /data
COPY --from=build --chown=scaninvo:scaninvo /app/package.json ./
COPY --from=build --chown=scaninvo:scaninvo /app/node_modules ./node_modules
COPY --from=build --chown=scaninvo:scaninvo /app/dist ./dist
COPY --from=build --chown=scaninvo:scaninvo /app/migrations ./migrations
USER scaninvo
EXPOSE 8080
CMD ["sh", "-c", "node dist/cli/migrate.js && exec node dist/server.js"]
