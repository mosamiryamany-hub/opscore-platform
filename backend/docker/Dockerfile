FROM node:22.23.4-trixie-slim AS build-env
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY . .
# Match the UID/GID of distroless' nonroot user. The application file provider
# needs this directory before the named volume is mounted by Compose.
RUN mkdir -p /var/lib/opscore/files \
  && chown -R 65532:65532 /var/lib/opscore /app

# The final image contains only the Node 22 runtime and app dependencies:
# no npm, shell, compiler, package manager, or build-stage tooling.
FROM gcr.io/distroless/nodejs22-debian13:nonroot
WORKDIR /app
COPY --from=build-env --chown=65532:65532 /app /app
COPY --from=build-env --chown=65532:65532 /var/lib/opscore/files /var/lib/opscore/files
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 PATH="/nodejs/bin:${PATH}"
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["node", "-e", "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"]
# Clear the inherited node ENTRYPOINT to preserve the existing
# Compose command contract for app, migrate, and webhook-worker services.
ENTRYPOINT []
CMD ["node","src/server.js"]
