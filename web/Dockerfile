# syntax=docker/dockerfile:1

# Base images pinned by digest (container dependencies standard): bump the
# digest on purpose. The install layer is reused until pnpm-lock.yaml changes;
# the pnpm store is a BuildKit cache mount, so local rebuilds skip downloads.
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.10.0 --activate

# Built from the repository root (docker build --file web/Dockerfile .): the
# workspace lockfile lives there. web/Dockerfile.dockerignore keeps every other
# component out of the context.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/
COPY ui/package.json ui/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter "web..." --store-dir /pnpm/store

# web builds the design system from source (@okroot/ui is a workspace package).
COPY ui/ ui/
COPY web/ web/
WORKDIR /app/web

# One image for every environment: the API is on the same origin and the Google
# client id is read when the container starts (web/docker/40-runtime-config.sh).
ENV VITE_API_BASE_URL=/api
ARG APP_COMMIT=unknown
RUN APP_COMMIT="$APP_COMMIT" pnpm build

FROM nginx:1.31-alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae AS final
# Tells deploy/ this image runs in any environment; the ones built before it had
# the API URL of theirs baked in.
LABEL co.okroot.environment="any"
COPY --chmod=755 web/docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD wget -q -O- http://127.0.0.1/ >/dev/null || exit 1
