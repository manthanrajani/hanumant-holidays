"""Background jobs and the periodic scheduler.

Jobs run as asyncio tasks after the response is sent (JOBS_MODE=background) with retries and
exponential backoff, or are awaited in place (JOBS_MODE=inline, used by tests). Every job opens
its own DB session. To move to a dedicated worker later (ARQ/Celery), swap `enqueue` only.
"""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import Awaitable, Callable
from typing import Any

import structlog

from app.core.config import settings

log = structlog.get_logger(__name__)

JobFn = Callable[..., Awaitable[Any]]


class JobRunner:
    def __init__(self) -> None:
        self._tasks: set[asyncio.Task[None]] = set()

    async def enqueue(self, fn: JobFn, *args: Any, retries: int = 3, **kwargs: Any) -> None:
        if settings.jobs_mode == "inline":
            await self._run(fn, args, kwargs, retries)
            return
        task = asyncio.create_task(self._run(fn, args, kwargs, retries), name=fn.__name__)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _run(self, fn: JobFn, args: tuple[Any, ...], kwargs: dict[str, Any], retries: int) -> None:
        for attempt in range(1, retries + 1):
            try:
                await fn(*args, **kwargs)
                return
            except Exception as exc:
                if attempt == retries:
                    log.exception("job_failed", job=fn.__name__, attempts=attempt, error=str(exc))
                    return
                delay = 2 ** (attempt - 1)
                log.warning("job_retry", job=fn.__name__, attempt=attempt, delay=delay, error=str(exc))
                await asyncio.sleep(delay)

    async def drain(self, grace_seconds: float = 10.0) -> None:
        if not self._tasks:
            return
        log.info("jobs_draining", pending=len(self._tasks))
        _, pending = await asyncio.wait(self._tasks, timeout=grace_seconds)
        for task in pending:
            task.cancel()


jobs = JobRunner()


class Scheduler:
    """Runs small periodic maintenance tasks inside the API process."""

    def __init__(self) -> None:
        self._task: asyncio.Task[None] | None = None
        self._entries: list[tuple[float, JobFn]] = []

    def every(self, seconds: float, fn: JobFn) -> None:
        self._entries.append((seconds, fn))

    def start(self) -> None:
        if self._entries and self._task is None:
            self._task = asyncio.create_task(self._loop(), name="scheduler")

    async def _loop(self) -> None:
        loop = asyncio.get_running_loop()
        next_run = [loop.time() + 5 for _ in self._entries]
        while True:
            now = loop.time()
            for i, (interval, fn) in enumerate(self._entries):
                if now >= next_run[i]:
                    next_run[i] = now + interval
                    try:
                        await fn()
                    except Exception as exc:
                        log.exception("scheduled_job_failed", job=fn.__name__, error=str(exc))
            await asyncio.sleep(1)

    async def stop(self) -> None:
        if self._task:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None


scheduler = Scheduler()
