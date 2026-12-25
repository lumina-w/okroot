#!/usr/bin/env bash
# Checks that the api and the web app answer. Read-only.
#   deploy/health.sh --env <stg|prod>
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -eq 2 && "$1" == "--env" ]] || { echo "Usage: $0 --env <stg|prod>" >&2; exit 2; }
load_env "$2"

failed=0
for check in "api /api/health/" "web /"; do
  read -r component path <<<"$check"
  code="$(http_get "$path")"
  if [[ "$code" == "200" ]]; then
    echo "ok    $component $path"
  else
    echo "FAIL  $component $path answered ${code:-000}"
    failed=1
  fi
done
exit "$failed"
