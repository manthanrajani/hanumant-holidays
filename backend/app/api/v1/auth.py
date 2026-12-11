"""Staff authentication endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Request, Response, status

from app.api.deps import DB, ClientIP, CurrentUser
from app.core.config import settings
from app.core.rate_limit import LOGIN_LIMIT, limiter
from app.schemas.auth import ChangePasswordIn, LoginIn, RefreshIn, TokenOut, UserOut
from app.schemas.common import ErrorResponse, Message
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE = "hh_refresh"


def _set_refresh_cookie(response: Response, token: TokenOut) -> None:
    response.set_cookie(
        REFRESH_COOKIE,
        token.refresh_token,
        max_age=token.refresh_expires_in,
        httponly=True,
        secure=settings.is_production,
        samesite="strict",
        path=f"{settings.api_v1_prefix}/auth",
    )


@router.post(
    "/login",
    response_model=TokenOut,
    responses={401: {"model": ErrorResponse}, 423: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    summary="Sign in (admin panel)",
    description="Returns a 15-minute access token and a rotating 7-day refresh token (also set as an httpOnly "
    "cookie). Five failed attempts lock the account for 15 minutes.",
)
@limiter.limit(LOGIN_LIMIT)
async def login(request: Request, response: Response, db: DB, ip: ClientIP, body: LoginIn) -> TokenOut:
    token = await auth.login(db, body.email, body.password, ip=ip, user_agent=request.headers.get("user-agent"))
    _set_refresh_cookie(response, token)
    return token


@router.post(
    "/refresh",
    response_model=TokenOut,
    responses={401: {"model": ErrorResponse}},
    summary="Get a new access token",
    description="Send the refresh token in the body or the cookie. Each refresh token works once; reusing an "
    "old one signs out every session in that chain.",
)
@limiter.limit("30/minute")
async def refresh(request: Request, response: Response, db: DB, body: RefreshIn | None = None) -> TokenOut:
    raw = (body.refresh_token if body else None) or request.cookies.get(REFRESH_COOKIE)
    if not raw:
        from app.core.exceptions import Unauthorized

        raise Unauthorized("Session expired. Please sign in again.", code="INVALID_REFRESH_TOKEN")
    token = await auth.refresh(db, raw, user_agent=request.headers.get("user-agent"))
    _set_refresh_cookie(response, token)
    return token


@router.post("/logout", response_model=Message, status_code=status.HTTP_200_OK, summary="Sign out")
async def logout(request: Request, response: Response, db: DB, body: RefreshIn | None = None) -> Message:
    await auth.logout(db, (body.refresh_token if body else None) or request.cookies.get(REFRESH_COOKIE))
    response.delete_cookie(REFRESH_COOKIE, path=f"{settings.api_v1_prefix}/auth")
    return Message(detail="Signed out")


@router.get("/me", response_model=UserOut, summary="Current user")
async def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.post(
    "/change-password",
    response_model=Message,
    responses={422: {"model": ErrorResponse}},
    summary="Change password (signs out all other sessions)",
)
async def change_password(db: DB, ip: ClientIP, user: CurrentUser, body: ChangePasswordIn) -> Message:
    await auth.change_password(db, user, body.current_password, body.new_password, ip=ip)
    return Message(detail="Password changed. Please sign in again.")
