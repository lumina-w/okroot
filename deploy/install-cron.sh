#!/usr/bin/env bash
set -euo pipefail

BACKUP_SCHEDULE="0 2 * * *"
SUBSCRIPTION_SCHEDULE="15 2 * * *"
PURGE_SCHEDULE="30 2 * * *"
# 05:45 UTC = 00:45 COT: the activity day closes at midnight Colombia time.
COMMERCIAL_SCHEDULE="45 5 * * *"
MARKER="# okroot-maintenance managed by deploy/install-cron.sh"
DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1; }
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-$(env_value COMPOSE_PROJECT_NAME)}"
LOG_DIR="${OKROOT_LOG_DIR:-$REPO_DIR/logs}"
LOG_FILE="$LOG_DIR/${PROJECT_NAME}-maintenance.log"
BACKUP_SCRIPT="$DEPLOY_DIR/backup-pg.sh"
SUBSCRIPTION_SCRIPT="$DEPLOY_DIR/expire-subscriptions.sh"
PURGE_SCRIPT="$DEPLOY_DIR/purge-deleted-accounts.sh"
COMMERCIAL_SCRIPT="$DEPLOY_DIR/commercial-daily.sh"
CRONTAB_CMD="${CRONTAB_CMD:-crontab}"

mode="${1:-install}"
if [[ "$mode" != "install" && "$mode" != "--dry-run" && "$mode" != "--remove" ]]; then
  echo "Usage: $0 [--dry-run|--remove]" >&2
  exit 1
fi

current="$($CRONTAB_CMD -l 2>/dev/null || true)"
# Also drops the lines of the ops/ layout, so reinstalling after the move to
# deploy/ replaces them instead of leaving jobs that call missing scripts.
filtered="$(printf '%s' "$current" | grep -vE '^# okroot-(backup|maintenance) managed by (ops|deploy)/install-cron\.sh$' | grep -vE '(ops|deploy)/(backup-pg|expire-subscriptions|purge-deleted-accounts|commercial-daily)\.sh' || true)"

if [[ "$mode" == "--remove" ]]; then
  new_crontab="$filtered"
else
  if [[ "$mode" == "install" ]]; then
    mkdir -p "$LOG_DIR"
  fi
  backup_line="$BACKUP_SCHEDULE OKROOT_ENV_FILE=$ENV_FILE COMPOSE_PROJECT_NAME=$PROJECT_NAME $BACKUP_SCRIPT >> $LOG_FILE 2>&1"
  subscription_line="$SUBSCRIPTION_SCHEDULE OKROOT_ENV_FILE=$ENV_FILE COMPOSE_PROJECT_NAME=$PROJECT_NAME $SUBSCRIPTION_SCRIPT >> $LOG_FILE 2>&1"
  purge_line="$PURGE_SCHEDULE OKROOT_ENV_FILE=$ENV_FILE COMPOSE_PROJECT_NAME=$PROJECT_NAME $PURGE_SCRIPT >> $LOG_FILE 2>&1"
  commercial_line="$COMMERCIAL_SCHEDULE OKROOT_ENV_FILE=$ENV_FILE COMPOSE_PROJECT_NAME=$PROJECT_NAME $COMMERCIAL_SCRIPT >> $LOG_FILE 2>&1"
  if [[ -n "$filtered" ]]; then
    new_crontab="$filtered"$'\n'"$MARKER"$'\n'"$backup_line"$'\n'"$subscription_line"$'\n'"$purge_line"$'\n'"$commercial_line"
  else
    new_crontab="$MARKER"$'\n'"$backup_line"$'\n'"$subscription_line"$'\n'"$purge_line"$'\n'"$commercial_line"
  fi
fi

if [[ "$mode" == "--dry-run" ]]; then
  printf '%s\n' "$new_crontab"
  exit 0
fi

printf '%s\n' "$new_crontab" | "$CRONTAB_CMD" -
