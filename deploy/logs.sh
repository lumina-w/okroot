#!/usr/bin/env bash
# Logs of one service.
#   deploy/logs.sh --env <stg|prod> <api|web|nginx|db> [--follow]
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { echo "Usage: $0 --env <stg|prod> <api|web|nginx|db> [--follow]" >&2; exit 2; }

environment=""
component=""
options=(--tail=200)
while [[ $# -gt 0 ]]; do
  case "$1" in
    --env) [[ $# -ge 2 ]] || usage; environment="$2"; shift 2 ;;
    --follow) options+=(--follow); shift ;;
    -*) usage ;;
    *) [[ -z "$component" ]] || usage; component="$1"; shift ;;
  esac
done
service="$(service_of "$component")" || usage
load_env "$environment"

compose logs "${options[@]}" "$service"
