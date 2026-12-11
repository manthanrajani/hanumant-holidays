"""What happens after content changes: clear API cache tags and revalidate the Next.js pages."""

from __future__ import annotations

from collections.abc import Iterable

from app.core.cache import invalidate
from app.integrations.nextjs import revalidate_frontend
from app.workers.jobs import jobs


async def content_changed(tags: Iterable[str]) -> None:
    tag_list = sorted({t for t in tags if t})
    if not tag_list:
        return
    await invalidate(tag_list)
    await jobs.enqueue(revalidate_frontend, tag_list, retries=5)
