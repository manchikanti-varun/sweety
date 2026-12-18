# Sweety API. Build from the repository root (the pnpm workspace and its lockfile live there):
#   docker build -f server/Dockerfile .
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS base
# Same pnpm as "packageManager" in the root package.json.
ARG PNPM_VERSION=12.21.0
RUN npm install --global pnpm@${PNPM_VERSION}
WORKDIR /app
# Only the manifests first, so dependency layers stay cached while source code changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY server/package.json server/
COPY client/package.json client/

# 1. Compile TypeScript with all dependencies (the root package provides `tsc`).
FROM base AS build
RUN pnpm install --frozen-lockfile --filter @sweety/server --filter sweety
COPY server/ server/
RUN pnpm --filter @sweety/server build

# 2. Runtime: production dependencies only, compiled code and the SQL migrations.
FROM base AS runtime
ENV NODE_ENV=production
RUN pnpm install --frozen-lockfile --prod --filter @sweety/server && pnpm store prune
COPY --from=build /app/server/dist server/dist
COPY server/database server/database
WORKDIR /app/server
USER node
EXPOSE 5001
# Exec form: node is PID 1 and receives SIGTERM, which server.ts handles gracefully.
CMD ["node", "dist/server.js"]
