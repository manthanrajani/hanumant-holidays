"""Shared FastAPI dependencies: DB session, current user, role checks, pagination."""

from __future__ import annotations

import uuid
from collections.abc import Callable, Coroutine
from typing import Annotated, Any

import jwt
from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import Forbidden, Unauthorized
from app.core.middleware import client_ip
from app.core.security import decode_access_token
from app.models import User
from app.models.enums import UserRole

DB = Annotated[AsyncSession, Depends(get_db)]

_bearer = HTTPBearer(auto_error=False, description="Access token from POST /api/v1/auth/login")


async def get_current_user(db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]) -> User:
    if creds is None:
        raise Unauthorized()
    try:
        payload = decode_access_token(creds.credentials)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        raise Unauthorized("Session expired. Please sign in again.", code="TOKEN_INVALID") from exc
    user = await db.get(User, user_id)
    if user is None or not user.is_active or payload.get("ver") != user.token_version:
        raise Unauthorized("Session expired. Please sign in again.", code="TOKEN_INVALID")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_role(*roles: UserRole) -> Callable[[User], Coroutine[Any, Any, User]]:
    async def checker(user: CurrentUser) -> User:
        if user.role not in roles:
            raise Forbidden()
        return user

    return checker


StaffUser = Annotated[User, Depends(require_role(UserRole.admin, UserRole.staff))]
AdminUser = Annotated[User, Depends(require_role(UserRole.admin))]


def ip_of(request: Request) -> str:
    return client_ip(request)


ClientIP = Annotated[str, Depends(ip_of)]


class Pagination:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1, le=10_000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=50)] = 12,
    ) -> None:
        self.page = page
        self.page_size = page_size


Paging = Annotated[Pagination, Depends()]
