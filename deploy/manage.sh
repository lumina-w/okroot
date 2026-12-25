#!/usr/bin/env bash
# Runs one Django management command in the running api and records who ran
# what in logs/<project>-manage.log. The arguments are written to that log:
# never pass a secret in them.
#   deploy/manage.sh --env <stg|prod> -- <command> [arguments]
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -ge 4 && "$1" == "--env" && "$3" == "--" ]] \
  || { echo "Usage: $0 --env <stg|prod> -- <command> [arguments]" >&2; exit 2; }
load_env "$2"
shift 3

log_dir="${OKROOT_LOG_DIR:-$REPO_DIR/logs}"
log_file="$log_dir/$PROJECT_NAME-manage.log"
operator="${SUDO_USER:-$(id -un)}"
printf -v command '%q ' "$@"
audit() { printf '%s %s %s: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$operator" "$1" "${command% }" >>"$log_file"; }

umask 027
mkdir -p "$log_dir"
audit start || die "cannot write the audit log $log_file: nothing was run"

tty=(-T)
[[ -t 0 && -t 1 ]] && tty=()
status=0
compose exec "${tty[@]}" web python manage.py "$@" || status=$?
audit "exit $status"
exit "$status"
