#!/usr/bin/env bash
# Smoke tests of a deployed environment: only GET requests, no credentials.
#   deploy/smoke.sh --env <stg|prod>
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -eq 2 && "$1" == "--env" ]] || { echo "Usage: $0 --env <stg|prod>" >&2; exit 2; }
load_env "$2"

failed=0
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

report() { # <ok: 0|1> <description>
  if [[ "$1" == "0" ]]; then echo "ok    $2"; else echo "FAIL  $2"; failed=1; fi
}

expect() { # <status> <path> <what it proves>
  local code
  code="$(http_get "$2" "$body")"
  if [[ "$code" == "$1" ]]; then report 0 "$3 ($2: $code)"; else report 1 "$3 ($2: ${code:-000}, expected $1)"; fi
}

expect 200 / "the web app is served"
script="$(grep -oE '/assets/[^"]+\.js' "$body" | head -n 1 || true)"
if grep -q 'id="root"' "$body" && [[ -n "$script" ]]; then
  expect 200 "$script" "its main script exists"
else
  report 1 "index.html has the app root and a built script"
fi
expect 200 /api/health/ "the api is up"
expect 200 /api/v1/public/features "the api reads the database"
expect 401 /api/auth/me/ "private endpoints ask for a token"
expect 401 /api/schema/ "the API reference is staff only"
expect 404 /internal/commercial/v1/ "the internal API is not public"

exit "$failed"
