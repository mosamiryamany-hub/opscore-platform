FROM node:22.23.4-bookworm-slim AS build-env
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY . .
# The application uses Node's built-in TLS/crypto APIs, not the OpenSSL QUIC API.
# The official Node 22 binary bundles OpenSSL 3.0.x; assert it does not dynamically
# load the system libssl/libcrypto that would add an unrelated system QUIC stack.
RUN node -e "if (!/^3\\.0\\./.test(process.versions.openssl)) throw new Error('Node must use bundled OpenSSL 3.0.x; got ' + process.versions.openssl)" \
  && ldd /usr/local/bin/node > /tmp/node-runtime-libraries.txt \
  && if grep -Eq 'lib(ssl|crypto)\\.so' /tmp/node-runtime-libraries.txt; then cat /tmp/node-runtime-libraries.txt; echo 'Node unexpectedly links system OpenSSL' >&2; exit 1; fi \
  && mkdir -p /var/lib/opscore/files \
  && chown -R 65532:65532 /var/lib/opscore /app

# Final image: minimal Debian 13 runtime without shared system OpenSSL, shell,
# package manager, compiler, or build-stage tooling. Node carries its own
# OpenSSL 3.0.x build; the application process runs as UID/GID 65532.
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
