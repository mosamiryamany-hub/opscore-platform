FROM node:22.23.4-bookworm-slim AS runtime-base
WORKDIR /app

# CI passes the exact source commit. Local builds remain explicitly marked
# unknown instead of silently looking production-bound.
ARG OPSCORE_SOURCE_COMMIT=unknown
LABEL org.opencontainers.image.revision="${OPSCORE_SOURCE_COMMIT}" \
      org.opencontainers.image.source="https://github.com/mosamiryamany-hub/opscore-platform"

# Security (team 4 finding, Trivy run 48795593276 and 48849927699): apply the Debian
# fixes available in the current bookworm archive, then upgrade the bundled npm CLI
# so the dependency install below uses a current one. npm itself is removed from the
# runtime image further down: nothing in this image runs it, and its bundled `tar`
# carried 22 of the HIGH findings Trivy attributes to the "Node.js" target.
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade \
    && rm -rf /var/lib/apt/lists/* \
    && npm install -g npm@11 --silent \
    && npm --version
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
# Remove every package manager from the runtime base: nothing in this image runs
# one, and npm's bundled tooling is what Trivy reports as Node.js HIGH findings.
RUN rm -rf /usr/local/lib/node_modules /usr/lib/node_modules \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/bin/npm /usr/bin/npx \
    && (command -v npm >/dev/null 2>&1 && echo "NPM_STILL_PRESENT" && exit 1 || echo "NO_PACKAGE_MANAGER_IN_RUNTIME")
COPY . .
# Pre-create the attachment file root with container-user ownership so a named
# volume mounted at this path is writable by the non-root node user.
RUN mkdir -p /var/lib/opscore/files && chown -R node:node /var/lib/opscore /app

# The application image deliberately contains no object-storage transfer client
# and receives no off-host storage credentials.
FROM runtime-base AS app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
# Fail closed if an interrupted cross-resource restore has not been reconciled.
CMD ["sh","-ec","node scripts/self-hosted-storage-layout.js assert-ready; exec env NODE_ENV=production node src/server.js"]

# Maintenance-only image: rclone and its download tooling exist only here.
# S3 credentials are injected only into this one-shot service by Compose.
FROM runtime-base AS backup-tools
USER root
# curl and unzip exist only to fetch and unpack the pinned rclone release. Both pull
# the libcurl and krb5 stacks, which shipped 50+ HIGH findings with no published fix,
# so they are removed again in the same layer once rclone is verified. rclone itself
# is a static binary and needs neither: `rclone version` is re-checked after the purge.
COPY scripts/install-rclone.sh /tmp/install-rclone.sh
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates curl unzip bash \
    && rm -rf /var/lib/apt/lists/* \
    && HOME=/root RCLONE_INSTALL_DIR=/usr/local/bin bash /tmp/install-rclone.sh \
    && rm -f /tmp/install-rclone.sh \
    && /usr/local/bin/rclone version | grep -Fx "rclone v1.76.0" >/dev/null \
    && DEBIAN_FRONTEND=noninteractive apt-get purge -y --auto-remove curl unzip \
    && rm -rf /var/lib/apt/lists/* \
    && /usr/local/bin/rclone version | grep -Fx "rclone v1.76.0" >/dev/null \
    && (command -v curl >/dev/null 2>&1 && echo "CURL_STILL_PRESENT" && exit 1 || echo "TRANSFER_CLIENTS_REMOVED")
USER node
ENV NODE_ENV=production
CMD ["node","scripts/self-hosted-storage-layout.js","assert-ready"]
