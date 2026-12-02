FROM node:22.23.4-trixie-slim
WORKDIR /app
# Keep the Node 22 runtime but replace the image-bundled npm (10.x) with the
# current npm 12 line. npm 12.2.3 requires Node >=22.22.2, satisfied by 22.23.4.
RUN npm install --global npm@12.2.3 \
  && test "$(npm --version)" = "12.2.3" \
  && apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
  && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY . .
# Pre-create the attachment file root with container-user ownership so a named
# volume mounted at this path is writable by the non-root node user.
RUN mkdir -p /var/lib/opscore/files && chown -R node:node /var/lib/opscore /app
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "require('node:http').get('http://127.0.0.1:3000/api/health',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
CMD ["npm","start"]
