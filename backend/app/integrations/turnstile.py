"""Cloudflare Turnstile verification. Disabled (always passes) when TURNSTILE_SECRET is unset."""

from __future__ import annotations

import structlog

from app.core.config import settings
from app.core.exceptions import AppError
from app.integrations.http import http_client

log = structlog.get_logger(__name__)
VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


class BotCheckFailed(AppError):
    status_code = 400
    code = "BOT_CHECK_FAILED"
    detail = "Please complete the security check and try again."


async def verify_turnstile(token: str | None, ip: str | None) -> None:
    if not settings.turnstile_secret:
        return
    if not token:
        raise BotCheckFailed()
    try:
        res = await http_client().post(
            VERIFY_URL,
            data={"secret": settings.turnstile_secret.get_secret_value(), "response": token, "remoteip": ip or ""},
        )
        ok = bool(res.json().get("success"))
    except Exception as exc:
        # Fail open on Cloudflare outages: rate limits and the honeypot still apply.
        log.warning("turnstile_unreachable", error=str(exc))
        return
    if not ok:
        raise BotCheckFailed()
