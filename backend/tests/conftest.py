"""Test setup: a real Postgres database (TEST_DATABASE_URL), migrated with Alembic once per session,
truncated between tests. Background jobs run inline; rate limiting and the scheduler are off."""

from __future__ import annotations

import asyncio
import os
import tempfile
import threading
from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from pathlib import Path

TEST_DB = os.environ.get("TEST_DATABASE_URL", "postgresql+asyncpg://localhost:5432/hanumant_test")
os.environ.update(
    {
        "ENV": "test",
        "DATABASE_URL": TEST_DB,
        "JOBS_MODE": "inline",
        "RUN_SCHEDULER": "false",
        "RATE_LIMIT_ENABLED": "false",
        "METRICS_ENABLED": "false",
        "EMAIL_DRIVER": "console",
        "WHATSAPP_DRIVER": "noop",
        "PAYMENTS_DRIVER": "mock",
        "REDIS_URL": "",
        "TURNSTILE_SECRET": "",
        "NEXT_REVALIDATE_SECRET": "",
        "STORAGE_DRIVER": "local",
        "MEDIA_DIR": str(Path(tempfile.gettempdir()) / "hh-test-media"),
        "LOG_LEVEL": "WARNING",
        "DB_POOL_SIZE": "20",
    }
)

import httpx  # noqa: E402
import pytest  # noqa: E402
from sqlalchemy import event, text  # noqa: E402

from app.core.cache import cache  # noqa: E402
from app.core.database import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402


def _migrate() -> None:
    from alembic import command
    from alembic.config import Config

    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))

    async def reset_schema() -> None:
        from sqlalchemy.ext.asyncio import create_async_engine

        eng = create_async_engine(TEST_DB)
        async with eng.begin() as conn:
            await conn.execute(text("DROP SCHEMA public CASCADE"))
            await conn.execute(text("CREATE SCHEMA public"))
        await eng.dispose()

    # env.py calls asyncio.run(); keep it off the test event loop.
    def run() -> None:
        asyncio.run(reset_schema())
        command.upgrade(cfg, "head")

    t = threading.Thread(target=run)
    t.start()
    t.join()


def pytest_sessionstart(session: pytest.Session) -> None:
    _migrate()


TABLES = ", ".join(t.name for t in reversed(Base.metadata.sorted_tables))


@pytest.fixture(autouse=True)
async def _clean_db() -> AsyncIterator[None]:
    async with engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
    await cache.clear()
    return


@pytest.fixture
async def client() -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=app, client=("127.0.0.1", 1234))
    async with httpx.AsyncClient(transport=transport, base_url="http://test/api/v1") as c:
        yield c


@pytest.fixture
async def db():  # type: ignore[no-untyped-def]
    from app.core.database import SessionFactory

    async with SessionFactory() as session:
        yield session


class QueryCounter:
    def __init__(self) -> None:
        self.count = 0
        self.statements: list[str] = []


@contextmanager
def count_queries() -> Iterator[QueryCounter]:
    counter = QueryCounter()

    def before(conn, cursor, statement, params, context, executemany):  # type: ignore[no-untyped-def]
        counter.count += 1
        counter.statements.append(statement)

    event.listen(engine.sync_engine, "before_cursor_execute", before)
    try:
        yield counter
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", before)
