#!/usr/bin/env bash
# Runs a command in the api service of compose.yml (the `dev` stage of
# api/Dockerfile, api/ mounted at /app), so api/package.json never needs
# Python or uv on the workstation (container dependencies standard).
#
# Usage: scripts/api-container.sh [--db] [--write] [--tty] -- <command...>
#   --db     start PostgreSQL first (tests, migrations, shells); without it
#            the command runs with --no-deps
#   --write  run as the host user, for commands that write into api/
#   --tty    keep a terminal attached (shells)
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
deps=(--no-deps)
user=()
tty=(-T)
while [[ $# -gt 0 ]]; do
  case "$1" in
    --db) deps=() ;;
    --write) user=(--user "$(id -u):$(id -g)" -e UV_CACHE_DIR=/tmp/uv-cache -e RUFF_CACHE_DIR=/tmp/ruff-cache) ;;
    --tty) tty=() ;;
    --) shift; break ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
[[ $# -gt 0 ]] || { echo "Usage: $0 [--db] [--write] [--tty] -- <command...>" >&2; exit 2; }

if [[ ! -f "$root/.env.local" ]]; then
  echo "Missing $root/.env.local: copy .env.example to .env.local first." >&2
  exit 1
fi

PYTHON_VERSION="$(cat "$root/api/.python-version")"
export PYTHON_VERSION
# --project-name wins over COMPOSE_PROJECT_NAME, which .env.example sets for
# the VPS stacks and .env.local inherits.
exec docker compose --project-directory "$root" --project-name okroot-api \
  --env-file "$root/.env.local" run --rm "${tty[@]}" "${deps[@]}" "${user[@]}" api "$@"
