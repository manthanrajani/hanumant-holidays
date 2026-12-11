"""Human-readable, gap-free-per-year reference numbers: HH-ENQ-2026-000123, HH-BK-2026-000045."""

from __future__ import annotations

from typing import Literal

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ReferenceCounter
from app.utils.text import today_ist

Kind = Literal["ENQ", "BK"]


def format_reference(kind: str, year: int, value: int) -> str:
    return f"HH-{kind}-{year}-{value:06d}"


async def next_reference(db: AsyncSession, kind: Kind) -> str:
    """Atomic upsert-increment; the row lock serialises concurrent callers within the transaction."""
    year = today_ist().year
    stmt = (
        insert(ReferenceCounter)
        .values(kind=kind, year=year, value=1)
        .on_conflict_do_update(
            index_elements=[ReferenceCounter.kind, ReferenceCounter.year],
            set_={"value": ReferenceCounter.value + 1},
        )
        .returning(ReferenceCounter.value)
    )
    value = (await db.execute(stmt)).scalar_one()
    return format_reference(kind, year, value)
