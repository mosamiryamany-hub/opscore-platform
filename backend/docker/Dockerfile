# Build on the official Node image, but publish minimal Alpine runtime targets.
# This keeps package managers/build tooling out of the shipped images and avoids
# carrying Debian dpkg into production containers.
FROM node:22.24.0-alpine3.25 AS runtime-base
WORKDIR /app

RUN npm install -g npm@11 --silent \
    && npm --version
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
# The runtime needs only Node, application dependencies and the application source.
# npm/corepack are build-time tooling and are deliberately absent from final images.
RUN rm -rf /usr/local/lib/node_modules /usr/lib/node_modules \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/bin/npm /usr/bin/npx \
    && (command -v npm >/dev/null 2>&1 && echo "NPM_STILL_PRESENT" && exit 1 || echo "NO_PACKAGE_MANAGER_IN_RUNTIME")
COPY . .
RUN mkdir -p /var/lib/opscore/files && chown -R 1000:1000 /var/lib/opscore /app

# The application runtime is a fresh minimal Alpine image. Only the Node runtime
# and production app tree cross the build boundary; no apk tooling or build tools
# from the builder are copied into this image.
FROM alpine:3.25 AS app
RUN apk add --no-cache ca-certificates libstdc++ \
    && mkdir -p /var/lib/opscore/files /app \
    && chown -R 1000:1000 /var/lib/opscore /app
WORKDIR /app
COPY --from=runtime-base --chown=1000:1000 /usr/local /usr/local
COPY --from=runtime-base --chown=1000:1000 /app /app
RUN node --version \
    && (command -v npm >/dev/null 2>&1 && echo "NPM_STILL_PRESENT" && exit 1 || echo "NO_PACKAGE_MANAGER_IN_RUNTIME")
USER 1000:1000
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
# Fail closed if an interrupted cross-resource restore has not been reconciled.
CMD ["sh","-ec","node scripts/self-hosted-storage-layout.js assert-ready; exec env NODE_ENV=production node src/server.js"]

# Maintenance-only builder: download and verify a pinned, signed upstream rclone
# release. curl/unzip/bash exist only in this discarded build stage.
FROM runtime-base AS backup-tools-build
USER root
RUN apk add --no-cache ca-certificates curl unzip bash coreutils
COPY scripts/install-rclone.sh /tmp/install-rclone.sh
RUN HOME=/root RCLONE_INSTALL_DIR=/usr/local/bin bash /tmp/install-rclone.sh \
    && rm -f /tmp/install-rclone.sh \
    && /usr/local/bin/rclone version | grep -Fx "rclone v1.76.1" >/dev/null

# One-shot maintenance runtime: same minimal Alpine base as the app, plus the
# verified static rclone binary. No curl, unzip, bash or package manager is copied
# from the builder stage.
FROM alpine:3.25 AS backup-tools
RUN apk add --no-cache ca-certificates libstdc++ \
    && mkdir -p /var/lib/opscore/files /app \
    && chown -R 1000:1000 /var/lib/opscore /app
WORKDIR /app
COPY --from=runtime-base --chown=1000:1000 /usr/local /usr/local
COPY --from=runtime-base --chown=1000:1000 /app /app
COPY --from=backup-tools-build /usr/local/bin/rclone /usr/local/bin/rclone
RUN chmod 0755 /usr/local/bin/rclone \
    && node --version \
    && rclone version | grep -Fx "rclone v1.76.1" >/dev/null
USER 1000:1000
ENV NODE_ENV=production
CMD ["node","scripts/self-hosted-storage-layout.js","assert-ready"]
