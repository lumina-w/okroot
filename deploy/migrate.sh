#!/usr/bin/env bash
# Django migrations of the configured api image. --plan only prints them;
# without it the database is backed up first, as deploy.sh does.
#   deploy/migrate.sh --env <stg|prod> [--plan]
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { echo "Usage: $0 --env <stg|prod> [--plan]" >&2; exit 2; }

environment=""
plan=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env) [[ $# -ge 2 ]] || usage; environment="$2"; shift 2 ;;
    --plan) plan=1; shift ;;
    *) usage ;;
  esac
done
load_env "$environment"

if [[ "$plan" == "1" ]]; then
  compose run --rm -T --no-deps web python manage.py migrate --plan
  exit 0
fi

bash "$DEPLOY_DIR/backup-pg.sh"
compose run --rm -T --no-deps web python manage.py migrate --noinput
compose run --rm -T --no-deps web python manage.py createcachetable
