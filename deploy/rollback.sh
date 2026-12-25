#!/usr/bin/env bash
# Returns one component to an earlier image. It never touches the database:
# migrations stay applied (see Rollback in deploy/DEPLOYMENT.md). When the
# earlier image does not answer either, the current one is started again.
#   deploy/rollback.sh --env <stg|prod> --component <api|web> --to <tag|sha256:digest>
set -euo pipefail
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { echo "Usage: $0 --env <stg|prod> --component <api|web> --to <tag|sha256:digest>" >&2; exit 2; }

environment=""
component=""
target=""
while [[ $# -gt 0 ]]; do
  [[ $# -ge 2 ]] || usage
  case "$1" in
    --env) environment="$2" ;;
    --component) component="$2" ;;
    --to) target="$2" ;;
    *) usage ;;
  esac
  shift 2
done
[[ -n "$target" ]] || usage
case "$component" in
  api) digest_name=api; path=/api/health/ ;;
  web) digest_name=front; path=/ ;;
  *) usage ;;
esac
load_env "$environment"

service="$(service_of "$component")"
image="ghcr.io/lumina-w/okroot-$component"
current="$(env_value "$(digest_variable_of "$component")")"

if valid_digest "$target"; then
  digest="$target"
  # A digest still on the VPS needs no registry login.
  docker image inspect "$image@$digest" >/dev/null 2>&1 || docker pull "$image@$digest"
else
  [[ "$target" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]] || die "invalid tag: $target"
  digest="$(docker pull "$image:$target" | sed -n 's/^Digest: //p')"
  valid_digest "$digest" || die "could not resolve $image:$target to a digest"
fi
[[ "$digest" != "$current" ]] || die "$component already runs $digest"

# The web build bakes in the API URL of its environment, and the web-v* tags
# point at the staging build, so an image of the other branch is refused.
if [[ "$component" == "web" ]]; then
  [[ "$environment" == "prod" ]] && branch=main || branch=stg
  built="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$image@$digest")"
  [[ "$built" == "$branch-"* ]] \
    || die "$target was built as '${built:-unknown}', not for $environment: pass a $branch-<commit> tag or its digest"
fi

start() { # <digest>
  bash "$DEPLOY_DIR/set-image-digest.sh" "$digest_name" "$1" \
    && compose up -d --no-deps --wait --wait-timeout 180 "$service" \
    && compose exec -T nginx nginx -s reload \
    && wait_http "$path"
}

echo "Rolling $component back in $PROJECT_NAME: ${current:-none} -> $digest"
if start "$digest"; then
  echo "Rollback complete: $component runs $digest."
  exit 0
fi

echo "$component did not become healthy on $digest." >&2
valid_digest "$current" || die "no previous digest to return to"
if start "$current"; then
  die "rollback failed; $component runs $current again"
fi
die "rollback failed and $current is not healthy either: manual action needed (deploy/logs.sh --env $environment $component)"
