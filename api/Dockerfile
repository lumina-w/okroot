# syntax=docker/dockerfile:1
# okroot api image. Built with the repository root as context
# (`docker build --file api/Dockerfile .`); api/Dockerfile.dockerignore keeps
# every other folder out of it.
# Stages (container dependencies standard, engineering-standards):
#   deps     production dependencies from uv.lock, nothing else
#   dev      deps plus the dev dependency group and uv; local, CI lint, tests
#   build    deps plus the source and collected static files
#   runtime  what staging and production run; the default target
# Dependencies install only here, when the image is built. A source change
# reuses the dependency layers; only a pyproject.toml or uv.lock change
# reinstalls them.
#
# PYTHON_VERSION comes from api/.python-version (Compose and CI pass it). Base
# images are pinned by digest; the deps stage fails when the pinned Python
# image does not match PYTHON_VERSION, so a version bump also needs a new
# digest.
ARG PYTHON_VERSION

FROM ghcr.io/astral-sh/uv:0.13.13@sha256:b22461f453ec935bce4a4c3f81f6a0b108868936a28d19ba268187a561bb27af AS uv

FROM python:${PYTHON_VERSION}-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS deps
ARG PYTHON_VERSION
RUN python -c 'import platform, sys; v, want = platform.python_version(), sys.argv[1]; sys.exit(0 if v == want or v.startswith(want + ".") else f"python image is {v}, .python-version is {want}")' "${PYTHON_VERSION:?PYTHON_VERSION build argument is required}"
ENV UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_PYTHON_DOWNLOADS=never \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy
WORKDIR /build
COPY api/pyproject.toml api/uv.lock api/.python-version ./
RUN --mount=from=uv,source=/uv,target=/bin/uv \
    --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project

FROM deps AS dev
COPY --from=uv /uv /usr/local/bin/uv
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH=/opt/venv/bin:$PATH
WORKDIR /app
# Compose and CI bind-mount the checkout over this copy; it only makes the
# image usable on its own. The virtualenv stays in /opt/venv, outside the mount.
COPY api/ .
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]

FROM deps AS build
COPY api/ .
RUN SECRET_KEY=collectstatic-build-only \
    ALLOWED_HOSTS=localhost \
    DATABASE_URL=sqlite:////tmp/collectstatic.sqlite3 \
    DJANGO_SETTINGS_MODULE=config.settings.production \
    /opt/venv/bin/python manage.py collectstatic --noinput

FROM python:${PYTHON_VERSION}-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016 AS runtime
# wget backs the health checks (this image's and the Compose files'). The
# only-upgrade line pulls Debian security fixes the pinned base image does not
# carry yet (libc6 for CVE-2026-136270); drop it once the base digest has them.
RUN apt-get update \
    && apt-get install -y --no-install-recommends wget \
    && apt-get install -y --no-install-recommends --only-upgrade libc6 libc-bin \
    && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --home-dir /app --shell /usr/sbin/nologin app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH=/opt/venv/bin:$PATH
WORKDIR /app
# Owned by root: the app user can read the code and the virtualenv, not
# change them.
COPY --from=build /opt/venv /opt/venv
COPY --from=build /build /app
USER app
EXPOSE 8000
# Production settings answer only ALLOWED_HOSTS and redirect plain HTTP, so
# the probe sends the first allowed host and the proxy's HTTPS header.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD host="${ALLOWED_HOSTS%%,*}"; host="${host# }"; host="${host#.}"; \
        case "$host" in ""|"*") host=localhost ;; esac; \
        wget -q -O /dev/null --header="X-Forwarded-Proto: https" --header="Host: $host" \
            http://127.0.0.1:8000/api/health/ || exit 1
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "120", "--log-level", "info", "--access-logfile", "-"]
