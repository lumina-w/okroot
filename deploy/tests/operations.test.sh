#!/usr/bin/env bash
# Tests the operation scripts with stub docker and curl binaries on PATH.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
ROOT="${here%/deploy/tests}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

OLD="sha256:$(printf 'a%.0s' {1..64})"
NEW="sha256:$(printf 'b%.0s' {1..64})"
CALLS="$WORK/calls"
export OLD NEW CALLS WORK

mkdir -p "$WORK/bin"
cat > "$WORK/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$CALLS"
case "$*" in
  "pull "*) echo "Digest: $NEW" ;;
  *"image inspect --format"*) echo "${BUILT_AS:-stg-abc}" ;;
  "compose "*" exec "*" python manage.py boom") exit 3 ;;
  "compose "*" ps -q "*) echo container ;;
  "compose "*" ps --all "*" nginx") echo "${NGINX_STATE-running }" ;;
  "compose "*" ps --all "*) echo "running healthy" ;;
  "inspect --format {{.Config.Image}}"*) echo "ghcr.io/lumina-w/okroot-api@$OLD" ;;
  "inspect --format"*) echo "stg-abc" ;;
esac
STUB
# Answers 200, except the paths of FAIL_PATH, and only while the env file
# holds UNHEALTHY_DIGEST when that is set.
cat > "$WORK/bin/curl" <<'STUB'
#!/usr/bin/env bash
out=/dev/null
while [[ $# -gt 1 ]]; do case "$1" in -o) out="$2"; shift ;; esac; shift; done
path="/${1#http://*/}"
echo '<div id="root"></div><script src="/assets/index-1.js"></script>' > "$out"
code=200
case "$path" in
  /api/auth/me/ | /api/schema/) code=401 ;;
  /internal/*) code=404 ;;
esac
[[ "$path" == "${FAIL_PATH:-}" ]] && code=502
if [[ -n "${UNHEALTHY_DIGEST:-}" ]] && grep -q "$UNHEALTHY_DIGEST" "$WORK/.env"; then code=502; fi
printf '%s' "$code"
STUB
cat > "$WORK/bin/age" <<'STUB'
#!/usr/bin/env bash
while [[ $# -gt 0 ]]; do case "$1" in -o) out="$2"; shift ;; esac; shift; done
cat > "$out"
STUB
chmod +x "$WORK/bin/"*

fail() { echo "FAIL: $*" >&2; cat "$CALLS" >&2; exit 1; }
called() { grep -qF -- "$1" "$CALLS" || fail "docker was not called with: $1"; }
not_called() { if grep -qF -- "$1" "$CALLS"; then fail "docker was called with: $1"; fi; }
digest_is() { grep -qxF "$1=$2" "$WORK/.env" || fail "$1 is not $2"; }

reset() {
  : > "$CALLS"
  cat > "$WORK/.env" <<ENV
COMPOSE_PROJECT_NAME=okroot-staging
OKROOT_DEPLOYMENT_ENV=staging
OKROOT_DOMAIN=stg.okroot.co
OKROOT_HTTP_PORT=8081
API_IMAGE_DIGEST=$OLD
FRONT_IMAGE_DIGEST=$OLD
ENV
}

run() { # [VAR=value...] <script> [arguments]
  local vars=()
  while [[ "$1" == *=* ]]; do vars+=("$1"); shift; done
  local script="$1"
  shift
  env -u COMPOSE_PROJECT_NAME PATH="$WORK/bin:$PATH" OKROOT_ENV_FILE="$WORK/.env" \
    OKROOT_LOG_DIR="$WORK/logs" OKROOT_BACKUP_DIR="$WORK/backups" \
    OKROOT_BACKUP_AGE_RECIPIENT_FILE="$WORK/.env" OKROOT_HEALTH_RETRIES=1 OKROOT_HEALTH_INTERVAL=0 \
    "${vars[@]}" bash "$ROOT/deploy/$script" "$@" >"$WORK/out" 2>&1 </dev/null
}

# No script acts on a stack other than the one named by --env.
for args in "health.sh" "smoke.sh" "status.sh" "logs.sh api" "migrate.sh" "manage.sh -- check" \
  "rollback.sh --component api --to $NEW" "backup.sh" "restore.sh file.sql.gz"; do
  reset
  read -r script rest <<<"$args"
  # shellcheck disable=SC2086  # the rest is a list of words
  if run "$script" --env prod $rest; then fail "$script ran for prod on the staging env file"; fi
  grep -q "not production" "$WORK/out" || fail "$script did not name the mismatch: $(cat "$WORK/out")"
  [[ ! -s "$CALLS" ]] || fail "$script called docker on a mismatch"
done
reset
if run COMPOSE_PROJECT_NAME=okroot-production health.sh --env stg; then fail "a foreign COMPOSE_PROJECT_NAME was accepted"; fi

# health and smoke fail when one check fails.
reset
run health.sh --env stg || fail "health failed on a healthy stack"
if run FAIL_PATH=/api/health/ health.sh --env stg; then fail "health passed with the api down"; fi
run smoke.sh --env stg || fail "smoke failed on a healthy stack: $(cat "$WORK/out")"
for path in / /assets/index-1.js /api/v1/public/features /api/auth/me/ /internal/commercial/v1/; do
  if run FAIL_PATH="$path" smoke.sh --env stg; then fail "smoke passed with $path failing"; fi
done

# status compares the running digest with the configured one.
reset
run status.sh --env stg || fail "status failed: $(cat "$WORK/out")"
grep -q "digest:  $OLD" "$WORK/out" || fail "status does not print the digest"
if run NGINX_STATE=created status.sh --env stg; then fail "status passed with nginx down"; fi
if run NGINX_STATE= status.sh --env stg; then fail "status passed with nginx missing"; fi
sed -i "s/^API_IMAGE_DIGEST=.*/API_IMAGE_DIGEST=$NEW/" "$WORK/.env"
if run status.sh --env stg; then fail "status hid a digest mismatch"; fi

# logs takes component names, not Compose service names.
reset
run logs.sh --env stg api --follow
called "logs --tail=200 --follow web"
run logs.sh --env stg web
called "logs --tail=200 front"

# migrate --plan changes nothing; migrate backs up first.
reset
run migrate.sh --env stg --plan
called "migrate --plan"
not_called "--noinput"
not_called "pg_dump"
reset
run migrate.sh --env stg || fail "migrate failed: $(cat "$WORK/out")"
[[ "$(grep -nE 'pg_dump' "$CALLS" | cut -d: -f1)" -lt "$(grep -n 'migrate --noinput' "$CALLS" | cut -d: -f1)" ]] \
  || fail "migrate ran before the backup"
reset
if run OKROOT_BACKUP_AGE_RECIPIENT_FILE=/missing migrate.sh --env stg; then fail "migrate ran without a backup"; fi
not_called "--noinput"

# manage records the command and its exit code, and returns it.
reset
run manage.sh --env stg -- check --tag "two words"
called "exec -T web python manage.py check --tag two words"
grep -qE 'start: check --tag two\\ words$' "$WORK/logs/okroot-staging-manage.log" || fail "the command is not in the audit log"
status=0
run manage.sh --env stg -- boom || status=$?
[[ "$status" == "3" ]] || fail "manage returned $status, expected 3"
grep -q 'exit 3: boom$' "$WORK/logs/okroot-staging-manage.log" || fail "the exit code is not in the audit log"

# rollback changes one component, by tag or by digest.
reset
run rollback.sh --env stg --component api --to api-v1.0.0 || fail "rollback failed: $(cat "$WORK/out")"
digest_is API_IMAGE_DIGEST "$NEW"
digest_is FRONT_IMAGE_DIGEST "$OLD"
called "pull ghcr.io/lumina-w/okroot-api:api-v1.0.0"
called "up -d --no-deps --wait --wait-timeout 180 web"
not_called "migrate"
reset
run rollback.sh --env stg --component web --to "$NEW" || fail "web rollback failed: $(cat "$WORK/out")"
digest_is FRONT_IMAGE_DIGEST "$NEW"
not_called "pull "

# A web image built for the other environment is refused before any change.
reset
if run BUILT_AS=main-abc rollback.sh --env stg --component web --to web-v1.0.0; then fail "a production web build was accepted in staging"; fi
digest_is FRONT_IMAGE_DIGEST "$OLD"
not_called "up -d"

# An unhealthy target returns to the digest that was running.
reset
if run UNHEALTHY_DIGEST="$NEW" rollback.sh --env stg --component api --to "$NEW"; then fail "an unhealthy rollback passed"; fi
digest_is API_IMAGE_DIGEST "$OLD"
grep -q "runs $OLD again" "$WORK/out" || fail "the restored digest is not reported"

echo "operation scripts tests passed"
