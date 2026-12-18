# Sweety web app: a static Vite build served by Nginx, which also forwards /api to the API.
# Build from the repository root: docker build -f client/Dockerfile .
ARG NODE_VERSION=26

FROM node:${NODE_VERSION}-slim AS build
ARG PNPM_VERSION=12.21.0
RUN npm install --global pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY server/package.json server/
COPY client/package.json client/
RUN pnpm install --frozen-lockfile --filter @sweety/client --filter sweety
COPY client/ client/
# Same-origin API: the browser calls /api on the site it was loaded from, so no CORS
# or cross-site cookie settings are needed.
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN pnpm --filter @sweety/client build

# Unprivileged Nginx: runs as a non-root user and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY client/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY client/nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 8080
