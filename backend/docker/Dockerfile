FROM node:22.23.4-trixie-slim
WORKDIR /app
COPY package*.json ./
# npm is required only while constructing the runtime dependency tree. It and its
# bundled transitive packages are removed from the final runtime image: the
# application starts directly with Node and does not execute package-manager code.
RUN npm ci --omit=dev --ignore-scripts \
  && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
  && test ! -e /usr/local/lib/node_modules/npm \
  && hash -r \
  && ! command -v npm
COPY . .
# Pre-create the attachment file root with container-user ownership so a named
# volume mounted at this path is writable by the non-root node user.
RUN mkdir -p /var/lib/opscore/files && chown -R node:node /var/lib/opscore /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
CMD ["node","src/server.js"]
