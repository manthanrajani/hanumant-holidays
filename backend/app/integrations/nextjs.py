"""On-demand revalidation of the Next.js frontend (POST /api/revalidate)."""

from __future__ import annotations

import structlog

from app.core.config import settings
from app.integrations.http import http_client

log = structlog.get_logger(__name__)


async def revalidate_frontend(tags: list[str]) -> None:
    """Raises on failure so the job runner retries with backoff."""
    if not (settings.next_revalidate_url and settings.next_revalidate_secret):
        log.debug("revalidate_skipped", tags=tags)
        return
    res = await http_client().post(
        settings.next_revalidate_url,
        json={"secret": settings.next_revalidate_secret.get_secret_value(), "tags": tags},
        timeout=10,
    )
    res.raise_for_status()
    log.info("frontend_revalidated", tags=tags)
