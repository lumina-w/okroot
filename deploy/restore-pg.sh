#!/usr/bin/env bash
set -euo pipefail

BACKUP_FILE="${1:-}"
DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"
compose=(docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$DEPLOY_DIR/docker-compose.prod.yml")

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "Usage: $0 <backup-file.sql.gz>" >&2
  exit 1
fi

if [[ "$BACKUP_FILE" == *.age ]]; then
  echo "ERROR: $BACKUP_FILE is encrypted. Decrypt it off the server (age -d -i <private key> -o <file>.sql.gz $BACKUP_FILE), copy the .sql.gz here and pass that." >&2
  exit 1
fi

POSTGRES_USER="$("${compose[@]}" exec -T db printenv POSTGRES_USER | tr -d '\r')"
POSTGRES_DB="$("${compose[@]}" exec -T db printenv POSTGRES_DB | tr -d '\r')"

echo "This will replace all data in $POSTGRES_DB."
read -r -p "Type 'yes' to continue: " confirmation
[[ "$confirmation" == "yes" ]] || { echo "Aborted."; exit 1; }

"${compose[@]}" exec -T db \
  psql -U "$POSTGRES_USER" -d postgres \
  -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\";" \
  -c "CREATE DATABASE \"$POSTGRES_DB\" OWNER \"$POSTGRES_USER\";"

gunzip -c "$BACKUP_FILE" \
  | "${compose[@]}" exec -T db psql -U "$POSTGRES_USER" "$POSTGRES_DB"

echo "Restore complete."
