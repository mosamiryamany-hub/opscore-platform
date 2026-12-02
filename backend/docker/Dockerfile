FROM node:22.23.4-bookworm-slim AS build-env
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY . .
# OpsCore uses HTTP/TLS but does not use QUIC. Fail the image build if this
# Node binary exposes the experimental QUIC runtime surface or dynamically loads
# system OpenSSL. The exact OpenSSL version is recorded rather than guessed.
RUN node -e "console.log('Node bundled OpenSSL:', process.versions.openssl); if (process.allowedNodeEnvironmentFlags.has('--experimental-quic')) throw new Error('QUIC flag unexpectedly available'); try { require('node:quic'); throw new Error('node:quic unexpectedly available'); } catch (error) { if (error.code !== 'ERR_UNKNOWN_BUILTIN_MODULE') throw error; }" \
  && node --help > /tmp/node-help.txt \
  && if grep -q -- '--experimental-quic' /tmp/node-help.txt; then echo 'Node help unexpectedly exposes QUIC' >&2; exit 1; fi \
  && ldd /usr/local/bin/node > /tmp/node-runtime-libraries.txt \
  && if grep -Eq 'lib(ssl|crypto)\\.so' /tmp/node-runtime-libraries.txt; then cat /tmp/node-runtime-libraries.txt; echo 'Node unexpectedly links system OpenSSL' >&2; exit 1; fi \
  && mkdir -p /var/lib/opscore/files \
  && chown -R 65532:65532 /var/lib/opscore /app

# Final image: minimal Debian 13 runtime without shared system OpenSSL, shell,
# package manager, compiler, or build-stage tooling. Node carries its own
# build-time OpenSSL without exposing the QUIC API; the application process runs as UID/GID 65532.
FROM gcr.io/distroless/base-nossl-debian13:nonroot
WORKDIR /app
COPY --from=build-env --chown=65532:65532 /usr/local/bin/node /usr/local/bin/node
COPY --from=build-env --chown=65532:65532 /app /app
COPY --from=build-env --chown=65532:65532 /var/lib/opscore/files /var/lib/opscore/files
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 PATH="/usr/local/bin:/usr/bin"
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["/usr/local/bin/node", "-e", "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"]
ENTRYPOINT []
CMD ["node","src/server.js"]
