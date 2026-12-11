"""Staff authentication: login with lockout, rotating refresh tokens with reuse detection."""

from __future__ import annotations

import uuid
from datetime import timedelta

import structlog
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import AppError, Unauthorized, ValidationFailed
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token,
    new_refresh_token,
    password_needs_rehash,
    verify_password,
)
from app.models import RefreshToken, User
from app.schemas.auth import TokenOut
from app.services.audit import record
from app.utils.ids import uuid7
from app.utils.text import utcnow

log = structlog.get_logger(__name__)

REFRESH_REUSE_GRACE = timedelta(seconds=30)


class AccountLocked(AppError):
    status_code = 423
    code = "ACCOUNT_LOCKED"
    detail = "Too many failed attempts. Try again in 15 minutes."


async def _issue(
    db: AsyncSession, user: User, family_id: uuid.UUID, user_agent: str | None
) -> tuple[TokenOut, RefreshToken]:
    access, expires_in = create_access_token(user.id, user.role.value, user.token_version)
    raw = new_refresh_token()
    now = utcnow()
    row = RefreshToken(
        id=uuid7(),
        user_id=user.id,
        family_id=family_id,
        token_hash=hash_token(raw),
        created_at=now,
        expires_at=now + timedelta(days=settings.jwt_refresh_days),
        user_agent=(user_agent or "")[:300] or None,
    )
    db.add(row)
    token = TokenOut(
        access_token=access,
        expires_in=expires_in,
        refresh_token=raw,
        refresh_expires_in=settings.jwt_refresh_days * 86400,
    )
    return token, row


async def login(db: AsyncSession, email: str, password: str, *, ip: str | None, user_agent: str | None) -> TokenOut:
    user = await db.scalar(select(User).where(User.email == email.lower()).with_for_update())
    now = utcnow()
    if user and user.locked_until and user.locked_until > now:
        raise AccountLocked()

    if user is None or not user.is_active or not verify_password(password, user.password_hash if user else None):
        if user is not None:
            user.failed_login_count += 1
            if user.failed_login_count >= settings.login_max_attempts:
                user.locked_until = now + timedelta(minutes=settings.login_lockout_minutes)
                user.failed_login_count = 0
                log.warning("account_locked", user_id=str(user.id))
            await record(db, user=user, action="login_failed", entity="user", entity_id=user.id, ip=ip)
            await db.commit()
        raise Unauthorized("Incorrect email or password", code="INVALID_CREDENTIALS")

    user.failed_login_count = 0
    user.locked_until = None
    user.last_login_at = now
    if password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
    token, _ = await _issue(db, user, uuid7(), user_agent)
    await record(db, user=user, action="login", entity="user", entity_id=user.id, ip=ip)
    await db.commit()
    return token


async def refresh(db: AsyncSession, raw_token: str, *, user_agent: str | None) -> TokenOut:
    row = await db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_token)).with_for_update()
    )
    now = utcnow()
    if row is None:
        raise Unauthorized("Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN")
    if row.revoked_at is not None:
        if row.replaced_by_id is not None and now - row.revoked_at < REFRESH_REUSE_GRACE:
            # Parallel requests from the same browser raced to refresh; the winner already has new tokens.
            raise Unauthorized("Session was just refreshed. Retry the request.", code="REFRESH_RACE")
        # A rotated token was used again: likely stolen. Kill the whole session family.
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await db.commit()
        log.warning("refresh_token_reuse", user_id=str(row.user_id), family=str(row.family_id))
        raise Unauthorized("Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN")
    if row.expires_at <= now:
        raise Unauthorized("Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN")

    user = await db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise Unauthorized("Account disabled", code="ACCOUNT_DISABLED")
    token, new_row = await _issue(db, user, row.family_id, user_agent)
    row.revoked_at = now
    row.replaced_by_id = new_row.id
    await db.commit()
    return token


async def logout(db: AsyncSession, raw_token: str | None) -> None:
    if not raw_token:
        return
    row = await db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_token)))
    if row is not None:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=utcnow())
        )
        await db.commit()


async def revoke_all(db: AsyncSession, user: User) -> None:
    """Sign the user out everywhere: revoke refresh tokens and invalidate access tokens."""
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    user.token_version += 1


async def change_password(db: AsyncSession, user: User, current: str, new: str, *, ip: str | None) -> None:
    if not verify_password(current, user.password_hash):
        raise ValidationFailed("Current password is incorrect", fields={"current_password": "Incorrect password"})
    if current == new:
        raise ValidationFailed("Choose a different password", fields={"new_password": "Same as current password"})
    user.password_hash = hash_password(new)
    await revoke_all(db, user)
    await record(db, user=user, action="change_password", entity="user", entity_id=user.id, ip=ip)
    await db.commit()
