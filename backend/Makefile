.PHONY: install dev test cov lint fmt typecheck check migrate migration seed reset requirements openapi secrets up down load

install:
	uv sync

dev:
	uv run uvicorn app.main:app --reload --port 8000

test:
	uv run pytest tests

cov:
	uv run pytest tests --cov --cov-report=term-missing:skip-covered

lint:
	uv run ruff check app scripts tests migrations/env.py
	uv run ruff format --check app scripts tests

fmt:
	uv run ruff check --fix app scripts tests
	uv run ruff format app scripts tests

typecheck:
	uv run mypy app scripts

check: lint typecheck test

migrate:
	uv run alembic upgrade head

migration:
	uv run alembic revision --autogenerate -m "$(m)"

seed:
	uv run python -m scripts.seed

reset:
	uv run python -m scripts.seed --reset

# Pinned requirement files for pip users, generated from uv.lock. Run after changing dependencies.
requirements:
	{ echo "# Generated from uv.lock. Regenerate with: make requirements"; \
	  uv export --frozen --no-dev --no-hashes --no-emit-project --format requirements-txt -q | tail -n +2; } > requirements.txt
	{ echo "# Generated from uv.lock. Regenerate with: make requirements"; echo "-r requirements.txt"; \
	  uv export --frozen --only-dev --no-hashes --no-emit-project --format requirements-txt -q | tail -n +2; } > requirements-dev.txt

openapi:
	uv run python -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > openapi.json

secrets:
	@uv run python -c "import secrets; from cryptography.fernet import Fernet; \
	print('JWT_SECRET=' + secrets.token_urlsafe(64)); \
	print('FERNET_KEY=' + Fernet.generate_key().decode()); \
	print('IP_HASH_SALT=' + secrets.token_urlsafe(32))"

up:
	docker compose up -d --build
	docker compose exec api python -m scripts.seed

down:
	docker compose down

load:
	uvx locust -f tests/load/locustfile.py --host http://localhost:8000
