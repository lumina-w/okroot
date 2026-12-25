# Staging and production deployment

This is the source of truth for the OKroot application stacks:

- `stg.okroot.co`: staging app and API under `/api`.
- `app.okroot.co`: production app and API under `/api`.
- `okroot.co`: marketing site, deployed separately from `lumina-w/okroot-page`.

## Invariant

The VPS never builds application code outside GitHub Actions. The CD
workflows build, scan and push the backend and frontend images to GHCR and
record immutable `sha256:` digests; the deploy scripts only pull images, run
database operations and recreate containers.

The image jobs (`cd.yml` → `api-publish` and `web-publish`) run on
`ubuntu-latest`: the VPS never builds or pushes images and holds no write
credential. Only `cd.yml` → `deploy` runs on OKroot's own persistent runner
on the shared VPS, `okroot-vps` (push to `stg`/`main` only, never
`pull_request`). `ci.yml` → `api / production image` stays on
`ubuntu-latest`: it runs for pull requests and must never reach that runner.

## Architecture

Both environments can share one VPS without sharing state:

- Production Compose project: `okroot-production`, bound to `127.0.0.1:8080`.
- Staging Compose project: `okroot-staging`, bound to `127.0.0.1:8081`.
- Each project has its own PostgreSQL container, volume, network, `.env`, image
  digests, and backup directory.
- Host Nginx owns ports 80 and 443, terminates TLS, and proxies each hostname to
  its loopback port.
- Compose Nginx routes `/api` to Django and all other paths to the frontend.

No database, Django, frontend, or Compose gateway port is public.

## GitHub repository variables and secrets

Configuration lives in repository variables and secrets (Settings → Secrets and
variables → Actions), not in GitHub environments or organization secrets: on the
Free plan neither reaches a private repository. Values that differ between
staging and production carry a `_STG` or `_PROD` suffix, and the workflows pick
the suffix from the branch (`stg` or `main`). The
suffix is chosen as a literal, so a missing `_PROD` value stays empty instead of
falling back to the staging one.

Backend variables:

- `DEPLOY_ENABLED_STG`, `DEPLOY_ENABLED_PROD`: `false` until the VPS and
  secrets are ready, then `true`.
- `OKROOT_REPO_PATH_STG`, `OKROOT_REPO_PATH_PROD`: `/opt/okroot/staging/app`
  and `/opt/okroot/production/app`.
- `OKROOT_ENV_FILE_STG`, `OKROOT_ENV_FILE_PROD`: absolute `.env` path inside
  the matching checkout.
- `COMPOSE_PROJECT_NAME_STG`, `COMPOSE_PROJECT_NAME_PROD`: `okroot-staging`
  and `okroot-production`.

No `HOSTINGER_*` variable or SSH key is needed: every deploy job runs on the
`okroot-vps` runner, on the VPS itself.

Backend secrets:

- `GITLEAKS_LICENSE`, `CLAUDE_CODE_OAUTH_TOKEN`: used by gitleaks and the
  Claude workflows. `GITLEAKS_LICENSE` also goes in the Dependabot secrets.
- `AUTOMERGE_APP_PRIVATE_KEY`: key of the `lumina-w-automerge` GitHub App,
  used by the auto-merge into `dev` and the `dev -> stg` promotion.

The web image takes no repository variable: it calls the API on its own origin
(`/api`) and reads the Google client ID from `GOOGLE_CLIENT_ID` of the
environment's `.env` when the container starts. `VITE_API_BASE_URL_*` and
`VITE_GOOGLE_CLIENT_ID_*` are no longer read and can be deleted.

Pushes to `stg` publish staging images. Pushes to `main` publish production
images. Image publication still works while `DEPLOY_ENABLED_*` is `false`; the
VPS deploy is skipped.

## VPS prerequisites

- DNS records for `stg.okroot.co` and `app.okroot.co` point to the VPS.
- Docker Engine and the Compose plugin are installed.
- Host Nginx, Git, curl, cron, and Certbot are installed.
- The deployment user can run Docker without `sudo`.
- The firewall exposes only required SSH, TCP 80, and TCP 443 ports.
- Loopback ports 8080 and 8081 are not exposed by the firewall.

If GHCR packages are private, log in once with a read-only package token:

```bash
docker login ghcr.io -u <github-user>
```

Do not store that token in `.env`, shell history, or this repository.

## Directory preparation

Create isolated checkouts and backup directories:

```bash
sudo install -d -o "$USER" -g "$USER" \
  /opt/okroot/staging/app \
  /opt/okroot/production/app \
  /opt/backups/okroot/okroot-staging/postgres \
  /opt/backups/okroot/okroot-production/postgres

git clone --branch stg git@github.com:lumina-w/okroot.git /opt/okroot/staging/app
git clone --branch main git@github.com:lumina-w/okroot.git /opt/okroot/production/app

cp /opt/okroot/staging/app/.env.example /opt/okroot/staging/app/.env
cp /opt/okroot/production/app/.env.example /opt/okroot/production/app/.env
chmod 600 /opt/okroot/staging/app/.env /opt/okroot/production/app/.env
```

## Environment files

Set real values in each untracked `.env`. At minimum, verify:

- `DJANGO_SETTINGS_MODULE=config.settings.production`.
- `COMPOSE_PROJECT_NAME`, `OKROOT_DOMAIN`, and `OKROOT_HTTP_PORT` match the
  environment.
- `ALLOWED_HOSTS` contains only the matching app hostname.
- `CORS_ALLOWED_ORIGINS` contains the matching HTTPS origin, plus
  `capacitor://localhost` and `https://localhost` for the native app.
- For account deletion with Apple: `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`
  are set, so purged accounts get their Apple grant revoked. Re-run
  `deploy/install-cron.sh` once so the purge job is installed.
- For the native app: `GOOGLE_NATIVE_CLIENT_IDS`, `APPLE_CLIENT_IDS`,
  `APPLE_TEAM_ID` and `ANDROID_SHA256_CERT_FINGERPRINTS` are set. The last two
  feed `/.well-known/apple-app-site-association` and
  `/.well-known/assetlinks.json`, which answer 404 until configured. Check both
  with `curl -i https://app.okroot.co/.well-known/assetlinks.json`.
- `DATABASE_URL` uses host `db` and matches the three `POSTGRES_` values.
- `FRONT_IMAGE_DIGEST` and `API_IMAGE_DIGEST` are published 64-character
  `sha256:` digests, never mutable tags.
- Auth email and payment URLs use the matching app hostname.
- Provider, SMTP, storage, payment, and AI credentials are correct for that
  environment.
- Production email uses SMTP, not Django's console backend.

URL-encode reserved characters in the PostgreSQL password inside
`DATABASE_URL`.

Validate each environment without starting or building anything:

```bash
cd /opt/okroot/staging/app
OKROOT_ENV_FILE=/opt/okroot/staging/app/.env bash deploy/validate-production.sh

cd /opt/okroot/production/app
OKROOT_ENV_FILE=/opt/okroot/production/app/.env bash deploy/validate-production.sh
```

## Host Nginx and TLS

Create `/etc/nginx/sites-available/okroot`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name stg.okroot.co app.okroot.co;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name stg.okroot.co;

    ssl_certificate /etc/letsencrypt/live/stg.okroot.co/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/stg.okroot.co/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name app.okroot.co;

    ssl_certificate /etc/letsencrypt/live/app.okroot.co/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.okroot.co/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

Obtain both certificates in standalone mode before enabling the HTTPS
configuration. Port 80 must be free during these two commands. Then enable the
site, validate Nginx, and reload it:

```bash
sudo certbot certonly --standalone -d stg.okroot.co
sudo certbot certonly --standalone -d app.okroot.co
sudo ln -s /etc/nginx/sites-available/okroot /etc/nginx/sites-enabled/okroot
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

## First deployment

Deploy staging first:

```bash
cd /opt/okroot/staging/app
bash deploy/deploy.sh --env stg --first-deploy \
  --api <sha256:digest> --web <sha256:digest>
```

After staging verification, deploy production:

```bash
cd /opt/okroot/production/app
bash deploy/deploy.sh --env prod --first-deploy \
  --api <sha256:digest> --web <sha256:digest>

OKROOT_ENV_FILE=/opt/okroot/production/app/.env \
COMPOSE_PROJECT_NAME=okroot-production \
bash deploy/install-cron.sh
```

The first deployment skips backup because no database container exists. Every
later backend deployment creates and validates a backup before migrations.
Install the maintenance cron only for production unless staging maintenance is
explicitly required.

## Verification

```bash
docker compose --project-name okroot-staging \
  --env-file /opt/okroot/staging/app/.env \
  -f /opt/okroot/staging/app/deploy/docker-compose.prod.yml ps

docker compose --project-name okroot-production \
  --env-file /opt/okroot/production/app/.env \
  -f /opt/okroot/production/app/deploy/docker-compose.prod.yml ps

curl -fsS https://stg.okroot.co/
curl -fsS https://stg.okroot.co/api/health/
curl -fsS https://app.okroot.co/
curl -fsS https://app.okroot.co/api/health/
```

### API reference (staff only)

The OpenAPI reference is served by the backend on the app domain in every
environment: `/api/schema/`, `/api/docs/` (Swagger UI) and `/api/redoc/`
(ReDoc). It requires an `is_staff` account; anyone else gets 401 or 403.
`/admin/` is restricted to private networks by Nginx, so on staging and
production fetch the schema with a staff JWT:

```bash
# Prompt for the password instead of putting it on the command line.
read -rs OKROOT_STAFF_PASSWORD
ACCESS=$(curl -fsS https://stg.okroot.co/api/auth/login/ \
  -H 'Content-Type: application/json' \
  -d "{\"email\": \"dev@example.com\", \"password\": \"$OKROOT_STAFF_PASSWORD\"}" \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["access"])')
curl -fsS -H "Authorization: Bearer $ACCESS" https://stg.okroot.co/api/schema/ > schema.yml
```

The browser UIs (`/api/docs/`, `/api/redoc/`) accept a Django admin session,
so they open directly wherever `/admin/` is reachable (local development).

Before opening production access, verify login, refresh, password email,
Google login if enabled, one image upload, one scan with quota accounting, and
both payment webhook signatures. The Stripe webhook endpoint must send
`checkout.session.completed` and `invoice.paid`; without `invoice.paid`, Pro
expires 30 days after checkout even though Stripe keeps billing.

## Deploy runner

OKroot has its own persistent self-hosted runner on the shared VPS, separate
from TerraCore's `terracore-vps`: label `okroot-vps`, registered at the
`lumina-w` organization level, running as its own systemd service and system user (`okroot-runner` in
these examples). Hostinger drops inbound SSH from cloud IP ranges, so a
GitHub-hosted runner never reaches the VPS; this runner only dials out to
github.com and runs everything in place.

Jobs on it:

- `okroot` `cd.yml` → `deploy`.

Image builds (`api-publish` and `web-publish`) never run here: they run on
`ubuntu-latest`. The runner is registered with `--no-default-labels`, so its
jobs use `runs-on: [okroot-vps]`, and it belongs to an `okroot` runner group
that only admits `okroot`.

The runner user is in the `docker` group, which is root-equivalent on the VPS.
Use the `okroot-vps` label only on that push job, never on
`ci.yml` or any `pull_request` job.

What the runner user needs:

1. **Docker.** Membership of the `docker` group, to build images and run
   `docker compose` for both stacks.

2. **Write access to both checkouts and their `.env`.** The backend `deploy`
   job runs `git fetch` and `git reset --hard <sha>` in
   `OKROOT_REPO_PATH_*` and runs `deploy/deploy.sh`, which writes the new digests
   in the `.env`. The checkout's `origin` must be fetchable by this
   user, and Git must trust the directory if another user owns it
   (`git config --global --add safe.directory <path>` as the runner user).
   The script rewrites the `.env` in place, so it keeps its
   owner, mode and ACL. Run `setfacl` after any `chmod`, never before:
   `chmod` resets the ACL mask.

   ```bash
   for env in staging production; do
     d=/opt/okroot/$env/app
     sudo setfacl -R -m u:okroot-runner:rwX "$d"
     sudo setfacl -R -d -m u:okroot-runner:rwX "$d"
     sudo chmod 640 "$d/.env"
     sudo setfacl -m u:okroot-runner:rw "$d/.env"
     getfacl -p "$d/.env"    # must show user:okroot-runner:rw-
   done
   ```

3. **Write access to the backup directory.** `deploy/deploy.sh` backs up PostgreSQL
   before migrating (`deploy/backup-pg.sh`, under `/opt/backups/okroot/`). The
   dump is encrypted with `age` to the public key in
   `/etc/lumina-w-backups/age-backups.pub` (`OKROOT_BACKUP_AGE_RECIPIENT_FILE`),
   so `age` and that file must exist on the server; without them the script
   refuses to run and the deploy stops before migrating. The private key is
   kept off the server by the owner.

4. **Pull the OKroot images, read-only and per job.** The deploy jobs log in
   to GHCR with their own `GITHUB_TOKEN` (`packages: read`) in a per-job
   `DOCKER_CONFIG` and log out at the end: no registry credential stays in
   the runner user's home. Each package (`okroot-api`, `okroot-web`, and
   `okroot-back` and `okroot-front` while a rollback to them is possible) must
   grant read access to the `okroot` repository's Actions
   (Package settings → Manage Actions access). The image push uses the
   `api-publish` and `web-publish` jobs' `GITHUB_TOKEN` (`packages: write`) on
   `ubuntu-latest`, never on the VPS.

## Deployment flow

For every component:

1. Feature branches merge into `dev` through a pull request.
2. `dev` promotes to `stg` through a pull request.
3. GitHub builds, scans, and publishes staging images from `stg`.
4. After staging validation, `stg` promotes to `main` through a pull request.
5. GitHub builds, scans, and publishes production images from `main`.
6. With `DEPLOY_ENABLED_*` set to `true`, `cd.yml` → `deploy` runs on the
   `okroot-vps` runner: `deploy/deploy.sh` with the digest of every image it
   built, then `deploy/health.sh` and `deploy/smoke.sh`. A failed smoke test
   turns the job red but does not roll back.

`deploy/deploy.sh --env <env> [--api <digest>] [--web <digest>]`:

- A component that is not passed keeps its running digest.
- It validates the `.env`, pulls, backs up PostgreSQL and migrates before it
  replaces any container. A failure up to there restores the digests in the
  `.env`.
- When the new stack is not healthy, it starts the previous digests again and
  exits with an error. Applied migrations stay, so a migration must work with
  the previous api image.
- `--dry-run` only checks the `.env` and the Compose file.

No deployment command contains `docker compose build` or `docker build`.

## Operating an environment

Every script takes `--env stg` or `--env prod` and runs from the checkout of that
environment. `--env` does not choose the stack: it is checked against
`OKROOT_DEPLOYMENT_ENV` of the `.env` (or of `OKROOT_ENV_FILE`), and the script
stops on a mismatch. Components are named `api` and `web`; in Compose those
services are still called `web` and `front`.

| Command | What it does |
|---|---|
| `deploy/status.sh --env <env>` | Version, tag and digest of api and web, and the state of each service |
| `deploy/deploy.sh --env <env>` | See [Deployment flow](#deployment-flow) |
| `deploy/health.sh --env <env>` | `GET /api/health/`, the web app, and that `/version.json` is the build of the running image |
| `deploy/smoke.sh --env <env>` | Read-only smoke tests: web app, api, database, closed endpoints |
| `deploy/logs.sh --env <env> <api, web, nginx or db> [--follow]` | Last 200 log lines of a service |
| `deploy/migrate.sh --env <env> [--plan]` | Backs up and migrates; `--plan` only prints the migrations |
| `deploy/manage.sh --env <env> -- <command>` | One Django management command, recorded in `logs/<compose-project>-manage.log` |
| `deploy/rollback.sh` | See [Rollback](#rollback) |
| `deploy/backup.sh --env <env>` | Encrypted PostgreSQL backup, the same one the cron makes |
| `deploy/restore.sh --env <env> <file>` | Replaces the database with a decrypted backup, after confirmation |

`manage.sh` writes the arguments to its log: never pass a secret in them.

## Rollback

Run it from the checkout of the environment. It changes one component, by image
tag (`stg-<commit>` or `main-<commit>`, as `deploy/status.sh` prints it, or an
`api-v*` or `web-v*` release tag) or by digest, and starts the running image again when the
earlier one does not become healthy:

```bash
bash deploy/rollback.sh --env <stg or prod> --component <api or web> --to <tag or digest>
```

- An image that is no longer on the VPS is pulled, which needs a GHCR login with
  a read-only token.
- One web image serves every environment, so its `web-v*` release tags are valid
  in both. Images built before that have the API URL of their branch baked in:
  the script refuses them in the other environment, and `deploy/health.sh`
  reports that they have no `/version.json`.
- The next CD run that builds the component replaces the digest again.

Migrations are not automatically reversed. Restore a matching backup only
after reviewing the migration and accepting that newer data will be replaced:

```bash
stack=(docker compose --project-name <project> --env-file <environment-file> -f deploy/docker-compose.prod.yml)
"${stack[@]}" stop web     # the api: PostgreSQL does not drop a database with open connections
bash deploy/restore.sh --env <stg or prod> <decrypted-backup>.sql.gz
"${stack[@]}" start web
```

Backups are `<backup>.sql.gz.age`. Copy one off the server, decrypt it with the
private key (`age -d -i <private key> -o <backup>.sql.gz <backup>.sql.gz.age`)
and bring the `.sql.gz` back for the restore; the script refuses an `.age` file.

## Maintenance

`deploy/install-cron.sh` installs daily PostgreSQL backup at 02:00 server time and
`expire_subscriptions` at 02:15 and `purge_deleted_accounts` (accounts past
the deletion grace period) at 02:30. Logs use
`logs/<compose-project>-maintenance.log`. Backups default to
`/opt/backups/okroot/<compose-project>/postgres`, encrypted with `age`, retain seven daily copies,
and retain weekly copies for 28 days.

Use `bash deploy/install-cron.sh --dry-run` to inspect entries and
`bash deploy/install-cron.sh --remove` to remove them.

## Moving to the monorepo layout

The deploy files moved from the repository root and `ops/` to `deploy/`, and
the api image from `okroot-back` (`BACK_IMAGE_DIGEST`) to `okroot-api`
(`API_IMAGE_DIGEST`). The first CD run of each stack after the move builds
the api and writes `API_IMAGE_DIGEST`; `BACK_IMAGE_DIGEST` stays in the
`.env`, so a rollback to the previous layout still finds its digest. After
that run, on each stack:

1. Reinstall the cron, which replaces the `ops/` lines:
   `OKROOT_ENV_FILE=<environment-file> COMPOSE_PROJECT_NAME=<project> bash deploy/install-cron.sh`.
2. Check the configuration without touching the stack:
   `bash deploy/deploy.sh --env <stg or prod> --dry-run`.
3. The next morning, check that the nightly backup ran
   (`logs/<compose-project>-maintenance.log` and a new file under
   `/opt/backups/okroot/<compose-project>/postgres`).

The web app moved from okroot-front into `web/`, and its image from
`okroot-front` to `okroot-web`; the Compose service keeps its name `front` and
its variable `FRONT_IMAGE_DIGEST`. The first CD run after the import changes
`web/`, so it builds both images and writes both digests before recreating
the stack. From then on `FRONT_IMAGE_DIGEST` holds an `okroot-web` digest: a
rollback to a digest published by okroot-front needs the image line of
`deploy/docker-compose.prod.yml` at its previous value (revert the import),
not only the old digest. okroot-front no longer dispatches deploys here.
