#!/usr/bin/env bash
# Replaces the database of the named environment with a decrypted backup
# (restore-pg.sh, which asks for confirmation).
#   deploy/restore.sh --env <stg|prod> <backup>.sql.gz
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -eq 3 && "$1" == "--env" ]] || { echo "Usage: $0 --env <stg|prod> <backup>.sql.gz" >&2; exit 2; }
load_env "$2"
exec bash "$DEPLOY_DIR/restore-pg.sh" "$3"
