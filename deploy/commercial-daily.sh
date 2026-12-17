#!/usr/bin/env bash
# Daily jobs of the internal API for Lúmina OS: yesterday's activity counts,
# then retention of the commercial tables (apps/commercial/services/activity.py).
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"

docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$DEPLOY_DIR/docker-compose.prod.yml" \
  exec -T web python manage.py commercial_daily
