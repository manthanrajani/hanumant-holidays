"""Security headers and client IP helpers."""

from __future__ import annotations

from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import settings

_SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"referrer-policy", b"strict-origin-when-cross-origin"),
    (b"x-frame-options", b"DENY"),
    (b"content-security-policy", b"frame-ancestors 'none'"),
    (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
    (b"cross-origin-opener-policy", b"same-origin"),
]
_HSTS = (b"strict-transport-security", b"max-age=63072000; includeSubDomains; preload")


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        # The interactive docs load their own scripts; leave their CSP alone.
        is_docs = scope.get("path", "").startswith(("/docs", "/redoc"))

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = message.setdefault("headers", [])
                existing = {k.lower() for k, _ in headers}
                for key, value in _SECURITY_HEADERS:
                    if key not in existing and not (is_docs and key == b"content-security-policy"):
                        headers.append((key, value))
                if settings.is_production:
                    headers.append(_HSTS)
            await send(message)

        await self.app(scope, receive, send_wrapper)


def client_ip(request: Request) -> str:
    """Client IP. `X-Forwarded-For` is trusted only behind a known proxy (TRUST_PROXY_HEADERS)."""
    if settings.trust_proxy_headers:
        for header in ("cf-connecting-ip", "x-real-ip"):
            if value := request.headers.get(header):
                return value.strip()
        if forwarded := request.headers.get("x-forwarded-for"):
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
