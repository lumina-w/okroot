#!/usr/bin/env bash
# Checks that the api and the web app answer, and that the web app is the build
# its container claims to be (/version.json against the image label). Read-only.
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

body="$(mktemp)"
trap 'rm -f "$body"' EXIT
code="$(http_get /version.json "$body")"
served="$(sed -n 's/.*"commit":"\([^"]*\)".*/\1/p' "$body")"
version="$(sed -n 's/.*"version":"\([^"]*\)".*/\1/p' "$body")"
container="$(compose ps -q front)"
expected=""
[[ -z "$container" ]] \
  || expected="$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$container")"
if [[ "$code" != "200" || -z "$served" ]]; then
  echo "FAIL  web /version.json is missing (${code:-000}); images built before it do not serve it"
  failed=1
elif [[ "$served" != "$expected" ]]; then
  echo "FAIL  web /version.json is commit $served, the container was built from ${expected:-unknown}"
  failed=1
else
  echo "ok    web /version.json $version ($served)"
fi
exit "$failed"
