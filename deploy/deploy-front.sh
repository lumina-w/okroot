#!/usr/bin/env bash
set -euo pipefail

NEW_DIGEST="${1:-}"
DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
COMPOSE_FILE="$DEPLOY_DIR/docker-compose.prod.yml"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi

env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"
HEALTH_HOST="$(env_value OKROOT_DOMAIN)"
HTTP_PORT="$(env_value OKROOT_HTTP_PORT)"
compose=(docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$COMPOSE_FILE")

if [[ ! "$NEW_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Usage: $0 <sha256-digest>" >&2
  exit 1
fi

OLD_DIGEST="$(sed -n 's/^FRONT_IMAGE_DIGEST=//p' "$ENV_FILE" | tail -n 1)"
OKROOT_ENV_FILE="$ENV_FILE" bash "$DEPLOY_DIR/set-image-digest.sh" front "$NEW_DIGEST"

# Initialize or replace the digest before validating the full production
# configuration. A first deploy may start with an unset or placeholder value.
OKROOT_ENV_FILE="$ENV_FILE" COMPOSE_PROJECT_NAME="$PROJECT_NAME" \
  bash "$DEPLOY_DIR/validate-production.sh"

rollback() {
  if [[ "$OLD_DIGEST" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "Frontend health check failed; restoring previous digest." >&2
    OKROOT_ENV_FILE="$ENV_FILE" bash "$DEPLOY_DIR/set-image-digest.sh" front "$OLD_DIGEST"
    "${compose[@]}" pull front
    "${compose[@]}" up -d --no-deps front
  fi
}

trap rollback ERR
"${compose[@]}" pull front
"${compose[@]}" up -d --no-deps front

for attempt in {1..30}; do
  if curl -fsS --max-time 5 \
       -H "Host: $HEALTH_HOST" \
       "http://127.0.0.1:$HTTP_PORT/" >/dev/null; then
    trap - ERR
    echo "Frontend deploy complete after ${attempt} health-check attempt(s)."
    exit 0
  fi
  sleep 5
done

false
