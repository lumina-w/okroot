#!/usr/bin/env bash
set -euo pipefail

REPO="${OKROOT_REPO_PATH:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
DEPLOY_DIR="$REPO/deploy"
COMPOSE="$DEPLOY_DIR/docker-compose.prod.yml"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO/.env}"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi

env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"
HEALTH_HOST="$(env_value OKROOT_DOMAIN)"
HTTP_PORT="$(env_value OKROOT_HTTP_PORT)"
HEALTH_PATH="/api/health/"
HEALTH_RETRIES=30
HEALTH_INTERVAL=5

FIRST_DEPLOY=0
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --first-deploy) FIRST_DEPLOY=1 ;;
    --dry-run) DRY_RUN=1 ;;
    *) echo "Usage: $0 [--first-deploy] [--dry-run]" >&2; exit 1 ;;
  esac
done

compose=(docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$COMPOSE")

# Checks the configuration and the compose file without pulling, backing up
# or restarting anything: the check to run on the VPS after the layout changes.
if [[ "$DRY_RUN" == "1" ]]; then
  OKROOT_ENV_FILE="$ENV_FILE" COMPOSE_PROJECT_NAME="$PROJECT_NAME" \
    bash "$DEPLOY_DIR/validate-production.sh"
  "${compose[@]}" config --quiet
  echo "Dry run OK: $COMPOSE with $ENV_FILE (project $PROJECT_NAME)."
  exit 0
fi

if [[ "$FIRST_DEPLOY" == "0" ]] && [[ -z "$("${compose[@]}" ps -q web)" ]]; then
  FIRST_DEPLOY=1
fi

cd "$REPO"

echo "[0/5] Validating deployment configuration"
OKROOT_ENV_FILE="$ENV_FILE" COMPOSE_PROJECT_NAME="$PROJECT_NAME" \
  bash "$DEPLOY_DIR/validate-production.sh"

echo "[1/5] Pulling immutable images"
"${compose[@]}" pull db web front nginx

if [[ "$FIRST_DEPLOY" == "0" ]]; then
  echo "[2/5] Backing up PostgreSQL"
  OKROOT_ENV_FILE="$ENV_FILE" COMPOSE_PROJECT_NAME="$PROJECT_NAME" bash "$DEPLOY_DIR/backup-pg.sh"
else
  echo "[2/5] First deploy, backup skipped"
fi

echo "[3/5] Starting database"
"${compose[@]}" up -d db

echo "[4/5] Applying migrations and creating the cache table"
"${compose[@]}" run --rm web python manage.py migrate --noinput
"${compose[@]}" run --rm web python manage.py createcachetable

echo "[5/5] Starting application stack"
"${compose[@]}" up -d --remove-orphans

attempt=1
while [[ "$attempt" -le "$HEALTH_RETRIES" ]]; do
  if curl -fsS --max-time 5 \
       -H "Host: $HEALTH_HOST" \
       "http://127.0.0.1:$HTTP_PORT$HEALTH_PATH" >/dev/null 2>&1; then
    echo "Deploy complete after ${attempt} health-check attempt(s)."
    exit 0
  fi
  attempt=$((attempt + 1))
  sleep "$HEALTH_INTERVAL"
done

echo "Deploy failed: $HEALTH_PATH did not become healthy." >&2
echo "Inspect: docker compose --project-name $PROJECT_NAME --env-file $ENV_FILE -f $COMPOSE logs --tail=100 web nginx" >&2
exit 1
