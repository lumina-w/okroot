#!/usr/bin/env bash
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
ENV_FILE="${OKROOT_ENV_FILE:-$REPO_DIR/.env}"
COMPOSE_FILE="$DEPLOY_DIR/docker-compose.prod.yml"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: production env file not found: $ENV_FILE" >&2
  exit 1
fi

required=(
  SECRET_KEY
  ALLOWED_HOSTS
  DATABASE_URL
  POSTGRES_DB
  POSTGRES_USER
  POSTGRES_PASSWORD
  CORS_ALLOWED_ORIGINS
  COMPOSE_PROJECT_NAME
  OKROOT_DOMAIN
  OKROOT_HTTP_PORT
  OKROOT_DEPLOYMENT_ENV
  OKROOT_EDGE_ALIAS
  FRONT_IMAGE_DIGEST
  API_IMAGE_DIGEST
)

for name in "${required[@]}"; do
  if ! grep -Eq "^${name}=.+$" "$ENV_FILE"; then
    echo "ERROR: $name is missing or empty in $ENV_FILE" >&2
    exit 1
  fi
done

deployment_env="$(sed -n 's/^OKROOT_DEPLOYMENT_ENV=//p' "$ENV_FILE" | tail -n 1)"
if [[ "$deployment_env" != "staging" && "$deployment_env" != "production" ]]; then
  echo "ERROR: OKROOT_DEPLOYMENT_ENV must be staging or production" >&2
  exit 1
fi

if [[ "$deployment_env" == "production" ]]; then
  integration_required=(
    GOOGLE_CLIENT_ID ANTHROPIC_API_KEY CLOUDINARY_URL EMAIL_BACKEND EMAIL_HOST
    EMAIL_HOST_USER EMAIL_HOST_PASSWORD DEFAULT_FROM_EMAIL
    FRONTEND_PASSWORD_RESET_URL FRONTEND_EMAIL_CONFIRM_URL
    STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET PAYMENTS_SUCCESS_URL PAYMENTS_CANCEL_URL
  )
  for name in "${integration_required[@]}"; do
    if ! grep -Eq "^${name}=.+$" "$ENV_FILE"; then
      echo "ERROR: $name is missing or empty in $ENV_FILE" >&2
      exit 1
    fi
  done

  if grep -Eqi '=(replace-me|sha256:replace-|.*example\.apps\.googleusercontent\.com|sk-ant-\.\.\.|cloudinary://api_key:api_secret@cloud_name)' "$ENV_FILE"; then
    echo "ERROR: $ENV_FILE still contains example production values" >&2
    exit 1
  fi

  if grep -Eq '^EMAIL_BACKEND=django\.core\.mail\.backends\.console\.EmailBackend$' "$ENV_FILE"; then
    echo "ERROR: production email cannot use the console backend" >&2
    exit 1
  fi
fi

domain="$(sed -n 's/^OKROOT_DOMAIN=//p' "$ENV_FILE" | tail -n 1)"
if [[ "$domain" != "app.okroot.co" && "$domain" != "stg.okroot.co" ]]; then
  echo "ERROR: OKROOT_DOMAIN must be app.okroot.co or stg.okroot.co" >&2
  exit 1
fi

if ! grep -Eq "^ALLOWED_HOSTS=([^,]+,)*${domain//./\\.}(,[^,]+)*$" "$ENV_FILE"; then
  echo "ERROR: ALLOWED_HOSTS must include $domain" >&2
  exit 1
fi

if ! grep -Eq "^CORS_ALLOWED_ORIGINS=([^,]+,)*https://${domain//./\\.}(,[^,]+)*$" "$ENV_FILE"; then
  echo "ERROR: CORS_ALLOWED_ORIGINS must include https://$domain" >&2
  exit 1
fi

for name in FRONT_IMAGE_DIGEST API_IMAGE_DIGEST; do
  value="$(sed -n "s/^${name}=//p" "$ENV_FILE" | tail -n 1)"
  if [[ ! "$value" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "ERROR: $name must be an immutable sha256 digest" >&2
    exit 1
  fi
done

if ! grep -Eq '^DATABASE_URL=postgres(ql)?://[^[:space:]]+@db(:[0-9]+)?/' "$ENV_FILE"; then
  echo "ERROR: DATABASE_URL must use the Compose service host 'db'" >&2
  exit 1
fi

port="$(sed -n 's/^OKROOT_HTTP_PORT=//p' "$ENV_FILE" | tail -n 1)"
if [[ ! "$port" =~ ^[0-9]+$ ]] || ((port < 1024 || port > 65535)); then
  echo "ERROR: OKROOT_HTTP_PORT must be an unprivileged TCP port" >&2
  exit 1
fi

project="$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' "$ENV_FILE" | tail -n 1)"
if [[ ! "$project" =~ ^[a-z0-9][a-z0-9_-]+$ ]]; then
  echo "ERROR: COMPOSE_PROJECT_NAME is invalid" >&2
  exit 1
fi

docker compose --project-name "$project" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet
echo "Production configuration is valid."
