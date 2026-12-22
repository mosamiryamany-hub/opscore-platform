# Build on the official Node image, but publish minimal Alpine runtime targets.
# This keeps package managers/build tooling out of the shipped images and avoids
# carrying Debian dpkg into production containers.
FROM node:22.24.0-alpine3.25 AS runtime-base
RUN apk upgrade --no-cache
WORKDIR /app

RUN npm install -g npm@11 --silent \
    && npm --version
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
# The runtime needs only Node, application dependencies and the application source.
# npm/corepack are build-time tooling and are deliberately absent from final images.
# Browser map engines are built into the same-origin web root before npm is
# removed from the runtime image. This makes self-hosted installs independent
# of a separate host-side vendor step.
COPY . .
RUN npm run vendor:map-engines
RUN rm -rf /usr/local/lib/node_modules /usr/lib/node_modules \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/bin/npm /usr/bin/npx \
    && (command -v npm >/dev/null 2>&1 && echo "NPM_STILL_PRESENT" && exit 1 || echo "NO_PACKAGE_MANAGER_IN_RUNTIME") \
    && mkdir -p /var/lib/opscore/files \
    && chown -R 1000:1000 /var/lib/opscore /app

# The application runtime is a fresh minimal Alpine image. Only the Node runtime
# and production app tree cross the build boundary; no apk tooling or build tools
# from the builder are copied into this image.
FROM alpine:3.25 AS app
RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates libstdc++ \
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

# Build rclone from the verified v1.76.1 source tag using Go 1.27.5.
# The build asserts the patched x/net module version in the final binary build info.
# The upstream release fixes the Go standard-library CVEs; its go.mod still pins
# golang.org/x/net v0.62.0, so update that module to v0.64.0 before compiling to
# include the fixes for CVE-2026-97044 and CVE-2026-97047. The final image receives
# only the verified binary, never the Go toolchain or Git.
FROM golang:1.27.5-alpine3.25 AS rclone-build
RUN apk add --no-cache git
WORKDIR /src
RUN git init \
    && git remote add origin https://github.com/rclone/rclone.git \
    && git fetch --depth=1 origin tag v1.76.1 \
    && git checkout --detach 90b51bb9bccc1df9ab0edb9524b30345315ab00b \
    && test "$(git rev-parse HEAD)" = "90b51bb9bccc1df9ab0edb9524b30345315ab00b"
RUN go get golang.org/x/net@v0.64.0 \
    && go mod tidy \
    && go mod verify
RUN mkdir -p /out \
    && CGO_ENABLED=0 go build -v -trimpath -ldflags="-s -w -X github.com/rclone/rclone/fs.Version=v1.76.1" -o /out/rclone .
RUN go version -m /out/rclone | tee /tmp/rclone-build-info \
    && grep -E "golang.org/x/net[[:space:]]+v0.64.0" /tmp/rclone-build-info \
    && grep -F "go1.27.5" /tmp/rclone-build-info \
    && /out/rclone version | tee /tmp/rclone-version \
    && grep -Fx "rclone v1.76.1" /tmp/rclone-version

# One-shot maintenance runtime: minimal Alpine plus the patched static rclone binary.
# No Go toolchain, Git, curl, unzip, bash or package manager is copied from builders.
FROM alpine:3.25 AS backup-tools
RUN apk upgrade --no-cache \
    && apk add --no-cache ca-certificates libstdc++ \
    && mkdir -p /var/lib/opscore/files /app \
    && chown -R 1000:1000 /var/lib/opscore /app
WORKDIR /app
COPY --from=runtime-base --chown=1000:1000 /usr/local /usr/local
COPY --from=runtime-base --chown=1000:1000 /app /app
COPY --from=rclone-build /out/rclone /usr/local/bin/rclone
RUN chmod 0755 /usr/local/bin/rclone \
    && node --version \
    && rclone version | grep -Fx "rclone v1.76.1" >/dev/null
USER 1000:1000
ENV NODE_ENV=production
CMD ["node","scripts/self-hosted-storage-layout.js","assert-ready"]
