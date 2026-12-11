"""Response cache with tag-based invalidation.

Uses Redis when `REDIS_URL` is set (shared across workers), otherwise an in-process LRU.
Public GET routes call `cached_json()`, which also adds `Cache-Control` and `ETag` and answers
`If-None-Match` with 304. Admin writes call `invalidate()` with the same tags the Next.js
frontend uses (`packages`, `package:{slug}`, `destinations`, ...).
"""

from __future__ import annotations

import hashlib
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable, Iterable
from typing import Any, Protocol

import pydantic_core
import structlog
from fastapi import Request, Response

from app.core.config import settings

log = structlog.get_logger(__name__)

PUBLIC_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300"


class CacheBackend(Protocol):
    async def get(self, key: str) -> bytes | None: ...
    async def set(self, key: str, value: bytes, ttl: int, tags: Iterable[str]) -> None: ...
    async def invalidate_tags(self, tags: Iterable[str]) -> int: ...
    async def clear(self) -> None: ...
    async def ping(self) -> bool: ...


class MemoryCache:
    def __init__(self, max_entries: int = 2000) -> None:
        self._data: OrderedDict[str, tuple[float, bytes]] = OrderedDict()
        self._tags: dict[str, set[str]] = {}
        self._max = max_entries

    async def get(self, key: str) -> bytes | None:
        item = self._data.get(key)
        if item is None:
            return None
        expires, value = item
        if expires < time.monotonic():
            self._data.pop(key, None)
            return None
        self._data.move_to_end(key)
        return value

    async def set(self, key: str, value: bytes, ttl: int, tags: Iterable[str]) -> None:
        self._data[key] = (time.monotonic() + ttl, value)
        self._data.move_to_end(key)
        for tag in tags:
            self._tags.setdefault(tag, set()).add(key)
        while len(self._data) > self._max:
            self._data.popitem(last=False)

    async def invalidate_tags(self, tags: Iterable[str]) -> int:
        removed = 0
        for tag in tags:
            for key in self._tags.pop(tag, set()):
                removed += self._data.pop(key, None) is not None
        return removed

    async def clear(self) -> None:
        self._data.clear()
        self._tags.clear()

    async def ping(self) -> bool:
        return True


class RedisCache:
    def __init__(self, url: str) -> None:
        from redis.asyncio import Redis

        self._redis = Redis.from_url(url, socket_timeout=0.5, socket_connect_timeout=0.5)

    async def get(self, key: str) -> bytes | None:
        try:
            value = await self._redis.get(f"c:{key}")
        except Exception as exc:  # cache must never take the API down
            log.warning("cache_get_failed", error=str(exc))
            return None
        return value if isinstance(value, bytes) else None

    async def set(self, key: str, value: bytes, ttl: int, tags: Iterable[str]) -> None:
        try:
            pipe = self._redis.pipeline(transaction=False)
            pipe.set(f"c:{key}", value, ex=ttl)
            for tag in tags:
                pipe.sadd(f"t:{tag}", f"c:{key}")
                pipe.expire(f"t:{tag}", ttl * 4)
            await pipe.execute()
        except Exception as exc:
            log.warning("cache_set_failed", error=str(exc))

    async def invalidate_tags(self, tags: Iterable[str]) -> int:
        removed = 0
        try:
            for tag in tags:
                keys = await self._redis.smembers(f"t:{tag}")
                if keys:
                    removed += int(await self._redis.delete(*keys))
                await self._redis.delete(f"t:{tag}")
        except Exception as exc:
            log.warning("cache_invalidate_failed", error=str(exc))
        return removed

    async def clear(self) -> None:
        async for key in self._redis.scan_iter(match="[ct]:*"):
            await self._redis.delete(key)

    async def ping(self) -> bool:
        try:
            return bool(await self._redis.ping())
        except Exception:
            return False


cache: CacheBackend = RedisCache(settings.redis_url) if settings.redis_url else MemoryCache()


def to_json(data: Any) -> bytes:
    """Serialise pydantic models, lists of models, dates, UUIDs and decimals to JSON bytes."""
    return pydantic_core.to_json(data, by_alias=True)


def _cache_key(request: Request) -> str:
    query = "&".join(f"{k}={v}" for k, v in sorted(request.query_params.multi_items()))
    return f"{request.url.path}?{query}"


def _etag(body: bytes) -> str:
    return '"' + hashlib.blake2b(body, digest_size=12).hexdigest() + '"'


async def cached_json(
    request: Request,
    producer: Callable[[], Awaitable[Any]],
    *,
    tags: Iterable[str],
    ttl: int | None = None,
) -> Response:
    key = _cache_key(request)
    body = await cache.get(key)
    hit = body is not None
    if body is None:
        body = to_json(await producer())
        await cache.set(key, body, ttl or settings.cache_ttl_seconds, list(tags))
    etag = _etag(body)
    headers = {"Cache-Control": PUBLIC_CACHE_CONTROL, "ETag": etag, "X-Cache": "HIT" if hit else "MISS"}
    if etag in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=headers)
    return Response(content=body, media_type="application/json", headers=headers)


async def invalidate(tags: Iterable[str]) -> None:
    tag_list = sorted(set(tags))
    removed = await cache.invalidate_tags(tag_list)
    log.info("cache_invalidated", tags=tag_list, keys=removed)
