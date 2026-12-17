# Every target runs in Docker (container dependencies standard): nothing is
# installed on the workstation. The api service is the `dev` stage of
# api/Dockerfile; see compose.yml. Copy .env.example to .env.local first.
.PHONY: up down build lock run migrate makemigrations shell superuser test lint format lint-fix

export PYTHON_VERSION := $(shell cat api/.python-version)
# --project-name wins over COMPOSE_PROJECT_NAME, which .env.example sets for
# the VPS stacks (okroot-production) and .env.local inherits.
COMPOSE := docker compose --project-name okroot-api --env-file .env.local
RUN := $(COMPOSE) run --rm
# Commands that write files into the bind-mounted source run as the host user.
AS_ME := --user "$$(id -u):$$(id -g)" -e UV_CACHE_DIR=/tmp/uv-cache -e RUFF_CACHE_DIR=/tmp/ruff-cache

up:
	$(COMPOSE) up --build

down:
	$(COMPOSE) down

build:
	$(COMPOSE) build

# After changing dependencies in pyproject.toml: refresh uv.lock, then `make up`.
lock:
	$(RUN) $(AS_ME) --no-deps api uv lock

run: up

migrate:
	$(RUN) api python manage.py migrate

makemigrations:
	$(RUN) $(AS_ME) api python manage.py makemigrations

shell:
	$(RUN) api python manage.py shell_plus

superuser:
	$(RUN) api python manage.py createsuperuser

# One app or module: make test APPS=apps.scanner
APPS ?= apps/
test:
	$(RUN) api python manage.py test $(APPS)

lint:
	$(RUN) $(AS_ME) --no-deps api ruff check .
	$(RUN) $(AS_ME) --no-deps api ruff format . --check

format:
	$(RUN) $(AS_ME) --no-deps api ruff format .

lint-fix:
	$(RUN) $(AS_ME) --no-deps api ruff check . --fix
	$(RUN) $(AS_ME) --no-deps api ruff format .
