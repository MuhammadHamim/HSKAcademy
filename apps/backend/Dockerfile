FROM node:22-alpine AS builder
WORKDIR /app

# Native deps needed by node-gyp packages (e.g. nodejieba) during npm ci.
RUN apk add --no-cache python3 make g++

# Install workspace dependencies from monorepo root.
COPY package.json package-lock.json turbo.json tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages

RUN npm ci --include=dev

# Build only backend package.
RUN npx turbo run build --filter=@repo/backend

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Reuse installed dependencies and compiled output from builder.
COPY --from=builder /app /app
RUN npm prune --omit=dev

WORKDIR /app/apps/backend
EXPOSE 4000
CMD ["node", "dist/server.js"]
