#!/usr/bin/env bash
# Checks what the built web image serves per environment.
#   web/docker/image.test.sh <image> <commit>
set -euo pipefail

image="${1:?usage: $0 <image> <commit>}"
commit="${2:?usage: $0 <image> <commit>}"
container=""
trap '[[ -z "$container" ]] || docker rm -f "$container" >/dev/null' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }

start() { # <GOOGLE_CLIENT_ID>
  [[ -z "$container" ]] || docker rm -f "$container" >/dev/null
  container="$(docker run -d -e GOOGLE_CLIENT_ID="$1" "$image")"
  for _ in {1..20}; do
    get / >/dev/null 2>&1 && return 0
    sleep 0.5
  done
  docker logs "$container" >&2
  fail "the container did not answer"
}

get() { docker exec "$container" wget -q -O- "http://127.0.0.1$1"; }

start "123-abc.apps.googleusercontent.com"
grep -qF 'googleClientId: "123-abc.apps.googleusercontent.com"' <<<"$(get /config.js)" || fail "config.js lacks the client id"
grep -qF '<script src="/config.js"></script>' <<<"$(get /)" || fail "index.html does not load config.js"
grep -qF "\"commit\":\"$commit\"" <<<"$(get /version.json)" || fail "version.json lacks the commit"
if grep -qF 'config.js' <<<"$(get /sw.js)"; then fail "the service worker precaches config.js"; fi
if docker exec "$container" grep -rqE 'https://(app|stg)\.okroot\.co/api' /usr/share/nginx/html/assets; then
  fail "the bundle has the API URL of one environment"
fi

start '"};alert(1);//'
[[ "$(get /config.js)" == 'window.__OKROOT_CONFIG__ = { googleClientId: "" };' ]] || fail "an unsafe client id reached config.js"

[[ "$(docker image inspect --format '{{index .Config.Labels "co.okroot.environment"}}' "$image")" == "any" ]] \
  || fail "the image is not labelled for every environment"

echo "web image tests passed"
