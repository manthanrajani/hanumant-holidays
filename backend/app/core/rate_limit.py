"""Per-IP rate limiting (slowapi). Redis-backed when REDIS_URL is set, else in-memory."""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded

from app.core.config import settings
from app.core.exceptions import error_body
from app.core.middleware import client_ip

ENQUIRY_LIMIT = "5/minute"
LOGIN_LIMIT = "10/minute"
SUGGEST_LIMIT = "60/minute"
BOOKING_LIMIT = "10/minute"
NEWSLETTER_LIMIT = "5/minute"
DEFAULT_LIMIT = "120/minute"

limiter = Limiter(
    key_func=client_ip,
    default_limits=[DEFAULT_LIMIT],
    storage_uri=settings.redis_url or "memory://",
    enabled=settings.rate_limit_enabled,
    headers_enabled=False,
    key_prefix="rl",
    swallow_errors=True,  # if Redis is down, serve traffic rather than fail closed
)


async def rate_limit_handler(_: Request, exc: Exception) -> JSONResponse:
    retry = "60"
    if isinstance(exc, RateLimitExceeded) and exc.limit is not None:
        retry = str(exc.limit.limit.get_expiry())
    return JSONResponse(
        error_body("Too many requests. Please wait a minute and try again.", "RATE_LIMITED"),
        status_code=429,
        headers={"Retry-After": retry},
    )
