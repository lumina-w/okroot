#!/usr/bin/env bash
# Version, tag and digest of the running api and web, and the state of every
# service (by its Compose name: web is the api, front is the web app). Read-only;
# exits 1 when something is down or differs from the env file.
#   deploy/status.sh --env <stg|prod>
#
# The tag is the one CD built (<branch>-<commit>). The version comes from the
# release tags of this checkout, so it is "unknown" when they are not fetched.
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ $# -eq 2 && "$1" == "--env" ]] || { echo "Usage: $0 --env <stg|prod>" >&2; exit 2; }
load_env "$2"

label() { docker inspect --format "{{index .Config.Labels \"org.opencontainers.image.$2\"}}" "$1"; }

failed=0
echo "Stack: $PROJECT_NAME ($HEALTH_HOST)"
for component in api web; do
  configured="$(env_value "$(digest_variable_of "$component")")"
  container="$(compose ps -q "$(service_of "$component")")"
  if [[ -z "$container" ]]; then
    echo "$component: not running (configured digest: ${configured:-none})"
    failed=1
    continue
  fi
  image="$(docker inspect --format '{{.Config.Image}}' "$container")"
  revision="$(label "$container" revision)"
  tag="$(label "$container" version)"
  version="$(git -C "$REPO_DIR" describe --tags --match "$component-v*" "${revision:-none}" 2>/dev/null || true)"
  echo "$component:"
  echo "  version: ${version:-unknown}"
  echo "  tag:     ${tag:-unknown}"
  echo "  digest:  ${image##*@}"
  if [[ "${image##*@}" != "$configured" ]]; then
    echo "  WARNING: $ENV_FILE asks for ${configured:-no digest}; the next deploy changes it"
    failed=1
  fi
done
echo "services:"
for service in db web front nginx; do
  state="$(compose ps --all --format '{{.State}} {{.Health}}' "$service")"
  echo "  $service: ${state:-missing}"
  case "$state" in
    "running " | running | "running healthy") ;;
    *) failed=1 ;;
  esac
done
exit "$failed"
