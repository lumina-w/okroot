#!/usr/bin/env bash
# Tests deploy/backup-pg.sh with stub docker and age binaries on PATH.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
ROOT="${here%/deploy/tests}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/bin"
cat > "$WORK/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "CREATE TABLE secret_plaintext_marker ();"
STUB
cat > "$WORK/bin/age" <<'STUB'
#!/usr/bin/env bash
out=""
while [[ $# -gt 0 ]]; do
  case "$1" in -o) out="$2"; shift 2 ;; *) shift ;; esac
done
{ echo "age-encryption.org/v1 stub"; base64; } > "$out"
STUB
chmod +x "$WORK/bin/docker" "$WORK/bin/age"
printf 'COMPOSE_PROJECT_NAME=okroot-test\n' > "$WORK/.env"
echo "age1stubrecipient" > "$WORK/recipient.pub"

run_backup() {
  PATH="$WORK/bin:$PATH" OKROOT_ENV_FILE="$WORK/.env" \
    OKROOT_BACKUP_DIR="$WORK/backups" "$@" bash "$ROOT/deploy/backup-pg.sh"
}

fail() { echo "FAIL: $*" >&2; exit 1; }

# Without a recipient file the script refuses and writes nothing.
if run_backup env OKROOT_BACKUP_AGE_RECIPIENT_FILE="$WORK/missing.pub" >/dev/null 2>&1; then
  fail "backup ran without a recipient file"
fi
[[ -z "$(find "$WORK/backups" -type f 2>/dev/null)" ]] || fail "files written without a recipient"

# With a recipient it writes only an encrypted, owner-only file.
touch -d '10 days ago' "$WORK/legacy.sql.gz"
mkdir -p "$WORK/backups/daily"
mv "$WORK/legacy.sql.gz" "$WORK/backups/daily/okroot-20200101-000000.sql.gz"
run_backup env OKROOT_BACKUP_AGE_RECIPIENT_FILE="$WORK/recipient.pub" >/dev/null

mapfile -t files < <(find "$WORK/backups/daily" -type f)
[[ ${#files[@]} -eq 1 ]] || fail "expected one backup file, got ${#files[@]}: ${files[*]}"
[[ "${files[0]}" == *.sql.gz.age ]] || fail "backup is not .sql.gz.age: ${files[0]}"
[[ "$(stat -c %a "${files[0]}")" == "600" ]] || fail "backup mode is not 600"
if grep -q secret_plaintext_marker "${files[0]}"; then fail "plaintext found in backup"; fi

echo "backup-pg.sh tests passed"
