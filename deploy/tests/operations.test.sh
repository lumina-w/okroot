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
NGINX_CONF="$ROOT/deploy/nginx/nginx.prod.conf"
export OLD NEW CALLS WORK NGINX_CONF

mkdir -p "$WORK/bin"
cat > "$WORK/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "$*" >> "$CALLS"
case "$*" in
  "pull "*) echo "Digest: $NEW" ;;
  *"image inspect --format"*co.okroot.environment*) echo "${RUNS_IN:-}" ;;
  *"image inspect --format"*) echo "${BUILT_AS:-stg-abc}" ;;
  "compose "*" exec "*" python manage.py boom") exit 3 ;;
  "compose "*" exec -T nginx cat "*) [[ -n "${NGINX_CHANGED:-}" ]] || cat "$NGINX_CONF" ;;
  "compose "*" pull "*) [[ -z "${FAIL_PULL:-}" ]] || exit 1 ;;
  "compose "*" ps -q "*) echo container ;;
  "compose "*" ps --all "*" nginx") echo "${NGINX_STATE-running }" ;;
  "compose "*" ps --all "*) echo "running healthy" ;;
  "inspect --format"*image.revision*) echo "${REVISION:-abc}" ;;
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
  /version.json) [[ -n "${NO_VERSION:-}" ]] || echo '{"version":"1.2.0","commit":"abc"}' > "$out" ;;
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
SECRET_KEY=x
ALLOWED_HOSTS=stg.okroot.co
CORS_ALLOWED_ORIGINS=https://stg.okroot.co
DATABASE_URL=postgres://u:p@db:5432/okroot
POSTGRES_DB=okroot
POSTGRES_USER=u
POSTGRES_PASSWORD=p
OKROOT_EDGE_ALIAS=okroot-staging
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
for args in "deploy.sh --api $NEW" "health.sh" "smoke.sh" "status.sh" "logs.sh api" "migrate.sh" "manage.sh -- check" \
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
grep -q "version.json 1.2.0 (abc)" "$WORK/out" || fail "health does not print the web version"
if run FAIL_PATH=/api/health/ health.sh --env stg; then fail "health passed with the api down"; fi
if run NO_VERSION=1 health.sh --env stg; then fail "health passed without version.json"; fi
if run REVISION=def health.sh --env stg; then fail "health passed with another build served"; fi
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

# An image for every environment is accepted wherever it was built.
reset
run RUNS_IN=any BUILT_AS=main-abc rollback.sh --env stg --component web --to "$NEW" || fail "a shared web image was refused: $(cat "$WORK/out")"
digest_is FRONT_IMAGE_DIGEST "$NEW"

# An unhealthy target returns to the digest that was running.
reset
if run UNHEALTHY_DIGEST="$NEW" rollback.sh --env stg --component api --to "$NEW"; then fail "an unhealthy rollback passed"; fi
digest_is API_IMAGE_DIGEST "$OLD"
grep -q "runs $OLD again" "$WORK/out" || fail "the restored digest is not reported"

# deploy changes the components it is given, after a backup and the migrations.
line_of() { grep -nF -- "$1" "$CALLS" | head -n 1 | cut -d: -f1; }
reset
inode="$(stat -c %i "$WORK/.env")"
run deploy.sh --env stg --api "$NEW" || fail "deploy failed: $(cat "$WORK/out")"
digest_is API_IMAGE_DIGEST "$NEW"
digest_is FRONT_IMAGE_DIGEST "$OLD"
[[ "$(stat -c %i "$WORK/.env")" == "$inode" ]] || fail "the env file was replaced, which drops its ACL"
[[ "$(grep -c . "$WORK/.env")" == "14" ]] || fail "deploy lost lines of the env file"
[[ "$(line_of pg_dump)" -lt "$(line_of 'migrate --noinput')" ]] || fail "deploy migrated before the backup"
[[ "$(line_of 'migrate --noinput')" -lt "$(line_of 'up -d --remove-orphans')" ]] || fail "deploy switched before migrating"
called "exec -T nginx nginx -s reload"
not_called "--force-recreate"
reset
run NGINX_CHANGED=1 deploy.sh --env stg || fail "deploy failed: $(cat "$WORK/out")"
called "up -d --no-deps --force-recreate nginx"
reset
run deploy.sh --env stg --first-deploy --api "$NEW" --web "$NEW" || fail "first deploy failed: $(cat "$WORK/out")"
digest_is FRONT_IMAGE_DIGEST "$NEW"
not_called "pg_dump"

# A dry run and a bad digest change nothing.
reset
run deploy.sh --env stg --dry-run --api "$NEW" || fail "dry run failed: $(cat "$WORK/out")"
if run deploy.sh --env stg --api latest; then fail "a tag was accepted as a digest"; fi
digest_is API_IMAGE_DIGEST "$OLD"
not_called "pull "
not_called "up -d"

# A failure before the switch leaves the running stack alone.
for failure in FAIL_PULL=1 BUILT_AS=main-abc OKROOT_BACKUP_AGE_RECIPIENT_FILE=/missing; do
  reset
  if run "$failure" deploy.sh --env stg --api "$NEW" --web "$NEW"; then fail "deploy passed with $failure"; fi
  digest_is API_IMAGE_DIGEST "$OLD"
  digest_is FRONT_IMAGE_DIGEST "$OLD"
  not_called "up -d"
done

# After the switch, an unhealthy stack goes back to the previous digests.
reset
if run UNHEALTHY_DIGEST="$NEW" deploy.sh --env stg --api "$NEW" --web "$NEW"; then fail "an unhealthy deploy passed"; fi
digest_is API_IMAGE_DIGEST "$OLD"
digest_is FRONT_IMAGE_DIGEST "$OLD"
[[ "$(grep -cF 'up -d --remove-orphans' "$CALLS")" == "2" ]] || fail "the previous stack was not started again"
grep -q "Rolled back" "$WORK/out" || fail "the rollback is not reported"
reset
if run FAIL_PATH=/ deploy.sh --env stg; then fail "deploy passed with the web app down"; fi
grep -q "No earlier digest" "$WORK/out" || fail "an impossible rollback is not reported"

echo "operation scripts tests passed"
