#!/usr/bin/env bash
# Encrypted PostgreSQL backup (backup-pg.sh, which the cron calls) of the named
# environment. Media lives in Cloudinary, not on the VPS.
#   deploy/backup.sh --env <stg|prod>
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -eq 2 && "$1" == "--env" ]] || { echo "Usage: $0 --env <stg|prod>" >&2; exit 2; }
load_env "$2"
exec bash "$DEPLOY_DIR/backup-pg.sh"
