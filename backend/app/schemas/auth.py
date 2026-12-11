from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import Field, field_validator

from app.models.enums import UserRole
from app.schemas.common import Schema


class LoginIn(Schema):
    # Not EmailStr: sign-in only looks the address up. Format rules (e.g. reserved domains such as
    # .test or .local used on internal accounts) belong to account creation, not login.
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email")
    @classmethod
    def _normalise(cls, v: str) -> str:
        return v.strip().lower()


class TokenOut(Schema):
    access_token: str
    token_type: str = "bearer"  # noqa: S105
    expires_in: int = Field(description="Seconds until the access token expires")
    refresh_token: str
    refresh_expires_in: int


class RefreshIn(Schema):
    refresh_token: str | None = Field(default=None, description="Optional if the refresh cookie is sent")


class UserOut(Schema):
    id: uuid.UUID
    name: str
    email: str
    phone: str | None
    role: UserRole
    is_active: bool
    last_login_at: datetime | None
    created_at: datetime


def check_password_strength(v: str) -> str:
    if len(v) < 10:
        raise ValueError("Use at least 10 characters")
    if v.lower() == v or v.upper() == v or not any(c.isdigit() for c in v):
        raise ValueError("Use upper and lower case letters and at least one number")
    return v


class ChangePasswordIn(Schema):
    current_password: str = Field(max_length=200)
    new_password: str = Field(max_length=200)

    @field_validator("new_password")
    @classmethod
    def _strong(cls, v: str) -> str:
        return check_password_strength(v)
