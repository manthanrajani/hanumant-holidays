"""Audit log: every admin write records who did what. Added to the caller's transaction."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from enum import Enum
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_ip
from app.models import AuditLog, User

SENSITIVE = {"password", "password_hash", "id_number", "id_number_encrypted", "token", "token_hash"}


def _jsonable(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, (uuid.UUID, Decimal)):
        return str(value)
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_jsonable(v) for v in value]
    return value


def diff(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    changes: dict[str, Any] = {}
    for key in sorted(set(before) | set(after)):
        if key in ("updated_at", "created_at", "search_vector"):
            continue
        old, new = before.get(key), after.get(key)
        if old != new:
            if key in SENSITIVE:
                changes[key] = {"from": "***", "to": "***"}
            else:
                changes[key] = {"from": _jsonable(old), "to": _jsonable(new)}
    return changes


async def record(
    db: AsyncSession,
    *,
    user: User | None,
    action: str,
    entity: str,
    entity_id: uuid.UUID | str | None = None,
    summary: str | None = None,
    changes: dict[str, Any] | None = None,
    ip: str | None = None,
) -> None:
    db.add(
        AuditLog(
            user_id=user.id if user else None,
            action=action,
            entity=entity,
            entity_id=str(entity_id) if entity_id else None,
            summary=(summary or "")[:300] or None,
            diff=_jsonable(changes or {}),
            ip_hash=hash_ip(ip),
        )
    )
