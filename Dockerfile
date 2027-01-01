FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Native build dependency for sharp.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends libvips-dev \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build
# Keep development/test packages out of the runtime image.
RUN npm prune --omit=dev --legacy-peer-deps

FROM node:22-bookworm-slim AS runner

# Invalidate the OS-package layer on each CI image build so apt security fixes
# are not hidden behind a cached apt-get update/upgrade layer.
ARG DEBIAN_SECURITY_REFRESH=0

ENV NODE_ENV=production
ENV PORT=5000
WORKDIR /app

# Runtime shared library for sharp only; no compiler/build toolchain in this stage.
RUN printf '%s' "$DEBIAN_SECURITY_REFRESH" >/dev/null \
  && apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends libvips42 \
  && rm -rf /var/lib/apt/lists/* \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
  && mkdir -p /app/public \
  && chown node:node /app /app/public

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 5000

CMD ["node", "dist/main.js"]
