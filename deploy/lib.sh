#!/usr/bin/env bash
# Shared by the operation scripts (rollback, status, health, smoke, logs,
# migrate, manage, backup, restore). Sourced, never run.
#
# Each environment has its own checkout and .env on the VPS, so --env does not
# pick a stack: it states which one the caller means, and the script refuses
# when the env file (OKROOT_ENV_FILE, or .env at the checkout root) is another.

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
COMPOSE_FILE="$DEPLOY_DIR/docker-compose.prod.yml"

die() { echo "ERROR: $*" >&2; exit 1; }

env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }

valid_digest() { [[ "${1:-}" =~ ^sha256:[0-9a-f]{64}$ ]]; }

# load_env <stg|prod>: resolve the stack and check it is the one asked for.
load_env() {
  local expected actual project
  case "${1:-}" in
    stg) expected=staging ;;
    prod) expected=production ;;
    *) die "--env must be stg or prod" ;;
  esac
  ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
  [[ -f "$ENV_FILE" ]] || die "missing environment file: $ENV_FILE"
  ENV_FILE="$(cd "$(dirname "$ENV_FILE")" && pwd)/$(basename "$ENV_FILE")"

  actual="$(env_value OKROOT_DEPLOYMENT_ENV)"
  [[ "$actual" == "$expected" ]] \
    || die "$ENV_FILE is '${actual:-unset}', not $expected: run this from the checkout of $expected or set OKROOT_ENV_FILE"
  project="$(env_value COMPOSE_PROJECT_NAME)"
  [[ -n "$project" ]] || die "COMPOSE_PROJECT_NAME is not set in $ENV_FILE"
  [[ "${COMPOSE_PROJECT_NAME:-$project}" == "$project" ]] \
    || die "COMPOSE_PROJECT_NAME is $COMPOSE_PROJECT_NAME in the shell but $project in $ENV_FILE"

  PROJECT_NAME="$project"
  HEALTH_HOST="$(env_value OKROOT_DOMAIN)"
  HTTP_PORT="$(env_value OKROOT_HTTP_PORT)"
  # docker-compose.prod.yml and the older scripts read these two.
  export OKROOT_ENV_FILE="$ENV_FILE" COMPOSE_PROJECT_NAME="$PROJECT_NAME"
  # Exported values would win over the env file in Compose.
  unset API_IMAGE_DIGEST FRONT_IMAGE_DIGEST
}

compose() {
  docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

# The Compose services keep their names from before the monorepo: `web` is
# Django and `front` is the web app. The scripts take the component names.
service_of() {
  case "$1" in
    api) echo web ;;
    web) echo front ;;
    nginx | db) echo "$1" ;;
    *) return 1 ;;
  esac
}

digest_variable_of() {
  case "$1" in
    api) echo API_IMAGE_DIGEST ;;
    web) echo FRONT_IMAGE_DIGEST ;;
    *) return 1 ;;
  esac
}

# http_get <path> [output file]: status code through the Compose nginx, on the
# loopback port, with the public Host. 000 when nothing answers.
http_get() {
  curl -sS --max-time 10 -o "${2:-/dev/null}" -w '%{http_code}' \
    -H "Host: $HEALTH_HOST" "http://127.0.0.1:$HTTP_PORT$1" 2>/dev/null || true
}

# wait_http <path>: until it answers 200.
wait_http() {
  local attempt
  for ((attempt = 1; attempt <= ${OKROOT_HEALTH_RETRIES:-30}; attempt++)); do
    [[ "$(http_get "$1")" == "200" ]] && return 0
    sleep "${OKROOT_HEALTH_INTERVAL:-5}"
  done
  return 1
}
