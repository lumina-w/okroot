#!/usr/bin/env bash
# Deploys images by digest. A component that is not passed keeps its running
# digest. When something fails, the previous digests come back, and so does the
# previous stack if it was already replaced. Migrations stay applied.
#   deploy/deploy.sh --env <stg|prod> [--api <sha256:digest>] [--web <sha256:digest>]
#                    [--first-deploy] [--dry-run]
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() {
  echo "Usage: $0 --env <stg|prod> [--api <sha256:digest>] [--web <sha256:digest>] [--first-deploy] [--dry-run]" >&2
  exit 2
}

environment=""
api_digest=""
web_digest=""
first_deploy=0
dry_run=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --first-deploy) first_deploy=1; shift; continue ;;
    --dry-run) dry_run=1; shift; continue ;;
  esac
  [[ $# -ge 2 ]] || usage
  case "$1" in
    --env) environment="$2" ;;
    --api) valid_digest "$2" || die "invalid api digest: $2"; api_digest="$2" ;;
    --web) valid_digest "$2" || die "invalid web digest: $2"; web_digest="$2" ;;
    *) usage ;;
  esac
  shift 2
done
load_env "$environment"

# Checks the configuration in the env file without writing it, pulling, backing
# up or restarting anything.
if [[ "$dry_run" == "1" ]]; then
  bash "$DEPLOY_DIR/validate-production.sh"
  echo "Dry run OK: $COMPOSE_FILE with $ENV_FILE (project $PROJECT_NAME)."
  exit 0
fi

previous_api="$(env_value API_IMAGE_DIGEST)"
previous_web="$(env_value FRONT_IMAGE_DIGEST)"
switched=0

# The file is bind mounted: git replaces it on a checkout, and the running
# container keeps the old one until it is recreated. When it did not change, a
# reload is enough for nginx to resolve the containers that were replaced.
refresh_nginx() {
  if compose exec -T nginx cat /etc/nginx/nginx.conf | cmp -s - "$DEPLOY_DIR/nginx/nginx.prod.conf"; then
    compose exec -T nginx nginx -s reload
  else
    compose up -d --no-deps --force-recreate nginx
  fi
}

start_stack() {
  compose up -d --remove-orphans \
    && refresh_nginx \
    && wait_http /api/health/ \
    && wait_http /
}

restore() {
  local status=$? changed=0
  trap - EXIT
  [[ "$status" != "0" ]] || return 0
  echo "Deploy failed in $PROJECT_NAME." >&2
  if [[ "$(env_value API_IMAGE_DIGEST)" != "$previous_api" ]] && valid_digest "$previous_api"; then
    set_digest api "$previous_api" && changed=1
  fi
  if [[ "$(env_value FRONT_IMAGE_DIGEST)" != "$previous_web" ]] && valid_digest "$previous_web"; then
    set_digest web "$previous_web" && changed=1
  fi
  if [[ "$switched" == "0" ]]; then
    echo "The running stack was not replaced." >&2
  elif [[ "$changed" == "0" ]]; then
    echo "No earlier digest to return to. Inspect: deploy/status.sh --env $environment" >&2
  elif start_stack; then
    echo "Rolled back: api $previous_api, web $previous_web. Applied migrations stay." >&2
  else
    echo "The previous digests are not healthy either: manual action needed (deploy/status.sh --env $environment)." >&2
  fi
  exit "$status"
}
trap restore EXIT

[[ -z "$api_digest" ]] || set_digest api "$api_digest"
[[ -z "$web_digest" ]] || set_digest web "$web_digest"

if [[ "$first_deploy" == "0" && -z "$(compose ps -q web)" ]]; then
  first_deploy=1
fi

echo "[0/5] Validating deployment configuration"
bash "$DEPLOY_DIR/validate-production.sh"

echo "[1/5] Pulling immutable images"
compose pull db web front nginx
check_web_image "$environment" "$(env_value FRONT_IMAGE_DIGEST)"

if [[ "$first_deploy" == "0" ]]; then
  echo "[2/5] Backing up PostgreSQL"
  bash "$DEPLOY_DIR/backup-pg.sh"
else
  echo "[2/5] First deploy, backup skipped"
fi

echo "[3/5] Starting database"
compose up -d db

echo "[4/5] Applying migrations and creating the cache table"
compose run --rm web python manage.py migrate --noinput
compose run --rm web python manage.py createcachetable

echo "[5/5] Starting application stack"
switched=1
start_stack || die "the stack did not become healthy (deploy/logs.sh --env $environment api)"

echo "Deploy complete in $PROJECT_NAME: api $(env_value API_IMAGE_DIGEST), web $(env_value FRONT_IMAGE_DIGEST)."
