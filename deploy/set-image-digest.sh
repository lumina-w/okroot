#!/usr/bin/env bash
set -euo pipefail

target="${1:-}"
digest="${2:-}"
DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"

case "$target" in
  api) name="API_IMAGE_DIGEST" ;;
  front) name="FRONT_IMAGE_DIGEST" ;;
  *) echo "Usage: $0 <api|front> <sha256-digest>" >&2; exit 1 ;;
esac

if [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "ERROR: invalid image digest" >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: production env file not found: $ENV_FILE" >&2
  exit 1
fi

# Rewrite the file in place (cat > file) instead of mv: the file keeps its
# inode, owner, mode and ACL, so the deploy runner user (gh-runner) only needs
# read/write on this one file, not write access on the checkout.
temp_file="$(mktemp)"
trap 'rm -f "$temp_file"' EXIT

awk -v key="$name" -v value="$digest" '
  BEGIN { updated = 0 }
  index($0, key "=") == 1 { print key "=" value; updated = 1; next }
  { print }
  END { if (!updated) print key "=" value }
' "$ENV_FILE" > "$temp_file"

if [[ ! -s "$temp_file" ]]; then
  echo "ERROR: refusing to overwrite $ENV_FILE with an empty file" >&2
  exit 1
fi
cat "$temp_file" > "$ENV_FILE"
if ! grep -qxF "$name=$digest" "$ENV_FILE"; then
  echo "ERROR: $name was not updated in $ENV_FILE" >&2
  exit 1
fi

echo "$name updated."
