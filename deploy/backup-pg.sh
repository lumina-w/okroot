#!/usr/bin/env bash
set -euo pipefail
umask 077

DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"
BACKUP_DIR="${OKROOT_BACKUP_DIR:-/opt/backups/okroot/$PROJECT_NAME/postgres}"
# Public key only: the private key never lives on the server.
RECIPIENT_FILE="${OKROOT_BACKUP_AGE_RECIPIENT_FILE:-/etc/lumina-w-backups/age-backups.pub}"
RETAIN_DAILY=7
RETAIN_WEEKLY=28
compose=(docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$DEPLOY_DIR/docker-compose.prod.yml")

if [[ ! -s "$RECIPIENT_FILE" ]]; then
  echo "ERROR: age recipient file not found: $RECIPIENT_FILE (refusing to write an unencrypted dump)" >&2
  exit 1
fi
command -v age >/dev/null || { echo "ERROR: age is not installed" >&2; exit 1; }

timestamp="$(date +%Y%m%d-%H%M%S)"
day_of_week="$(date +%u)"
mkdir -p "$BACKUP_DIR/daily" "$BACKUP_DIR/weekly"

daily_file="$BACKUP_DIR/daily/okroot-${timestamp}.sql.gz.age"
temp_file="${daily_file}.tmp"

"${compose[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip | age -R "$RECIPIENT_FILE" -o "$temp_file"

if [[ ! -s "$temp_file" ]]; then
  echo "ERROR: database dump is empty" >&2
  rm -f "$temp_file"
  exit 1
fi

mv "$temp_file" "$daily_file"

if [[ "$day_of_week" == "7" ]]; then
  cp "$daily_file" "$BACKUP_DIR/weekly/okroot-${timestamp}.sql.gz.age"
fi

find "$BACKUP_DIR/daily" -name 'okroot-*.sql.gz*' -mtime +"$RETAIN_DAILY" -delete
find "$BACKUP_DIR/weekly" -name 'okroot-*.sql.gz*' -mtime +"$RETAIN_WEEKLY" -delete

echo "Backup created: $daily_file"
