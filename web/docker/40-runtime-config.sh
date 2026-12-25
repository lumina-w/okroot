#!/bin/sh
# Run by the nginx image before it starts. Writes the values that change per
# environment, so one image serves staging and production.
set -eu

target="${RUNTIME_CONFIG_FILE:-/usr/share/nginx/html/config.js}"
client_id="${GOOGLE_CLIENT_ID:-}"

# The value goes into a script: anything that is not a plain client id is left
# out, which only disables the Google button.
case "$client_id" in
  *[!A-Za-z0-9._-]*)
    echo "runtime-config: GOOGLE_CLIENT_ID is not a client id, ignored" >&2
    client_id=""
    ;;
esac

printf 'window.__OKROOT_CONFIG__ = { googleClientId: "%s" };\n' "$client_id" > "$target"
# The redirect keeps the mode of the built file, which nginx may not be able to read.
chmod 644 "$target"
