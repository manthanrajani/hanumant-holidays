"""Hanumant Holidays API: application factory."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import structlog
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIASGIMiddleware
from sqlalchemy import text

from app.api.v1 import auth, webhooks
from app.api.v1.admin import router as admin_router
from app.api.v1.public import catalog, content, sales
from app.core.cache import cache
from app.core.config import settings
from app.core.database import engine
from app.core.exceptions import register_exception_handlers
from app.core.logging import RequestContextMiddleware, configure_logging
from app.core.middleware import SecurityHeadersMiddleware
from app.core.rate_limit import limiter, rate_limit_handler
from app.integrations.http import close_http_client
from app.services.inventory import release_expired_holds
from app.workers.jobs import jobs, scheduler

log = structlog.get_logger(__name__)

TAGS = [
    {"name": "packages", "description": "Tour packages, departures and group tours"},
    {"name": "destinations", "description": "Destinations in India and abroad"},
    {"name": "search", "description": "Typeahead search"},
    {"name": "content", "description": "Themes, reviews, FAQs, blog, offers and site settings"},
    {"name": "enquiries", "description": "Lead capture"},
    {"name": "newsletter", "description": "Double opt-in newsletter"},
    {"name": "bookings", "description": "Pricing, coupons, bookings and payments"},
    {"name": "auth", "description": "Staff sign-in for the admin panel"},
    {"name": "admin", "description": "Admin panel (JWT required)"},
    {"name": "webhooks", "description": "Razorpay and WhatsApp callbacks"},
    {"name": "ops", "description": "Health checks"},
]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    configure_logging()
    if settings.sentry_dsn:
        import sentry_sdk

        sentry_sdk.init(dsn=settings.sentry_dsn.get_secret_value(), environment=settings.env, traces_sample_rate=0.1)
    if settings.run_scheduler:
        scheduler.every(60, release_expired_holds)
        scheduler.start()
    log.info("startup", env=settings.env, cache="redis" if settings.redis_url else "memory")
    yield
    await scheduler.stop()
    await jobs.drain()
    await close_http_client()
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="REST API for the Hanumant Holidays website and admin panel. "
        "Money values are whole Indian rupees unless a field says paise.",
        openapi_tags=TAGS,
        lifespan=lifespan,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=f"{settings.api_v1_prefix}/openapi.json" if settings.is_production else "/openapi.json",
    )

    register_exception_handlers(app)
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, rate_limit_handler)

    # Middleware runs bottom-up on the way in: the last added is the outermost.
    app.add_middleware(SlowAPIASGIMiddleware)
    app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID", "If-None-Match"],
        expose_headers=["X-Request-ID", "ETag", "Retry-After"],
        max_age=600,
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestContextMiddleware)

    api = APIRouter(prefix=settings.api_v1_prefix)
    api.include_router(catalog.router)
    api.include_router(content.router)
    api.include_router(sales.router)
    api.include_router(auth.router)
    api.include_router(admin_router)
    api.include_router(webhooks.router)
    app.include_router(api)

    @app.get("/health", tags=["ops"], summary="Liveness")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/ready", tags=["ops"], summary="Readiness: database and cache reachable")
    async def ready() -> JSONResponse:
        checks = {"database": False, "cache": await cache.ping()}
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            checks["database"] = True
        except Exception as exc:
            log.error("ready_db_failed", error=str(exc))
        ok = all(checks.values())
        return JSONResponse({"status": "ok" if ok else "degraded", "checks": checks}, status_code=200 if ok else 503)

    if settings.storage_driver == "local":
        media = Path(settings.media_dir)
        media.mkdir(parents=True, exist_ok=True)
        app.mount("/media", StaticFiles(directory=media), name="media")

    if settings.metrics_enabled:
        from prometheus_fastapi_instrumentator import Instrumentator

        Instrumentator(excluded_handlers=["/health", "/ready", "/metrics"]).instrument(app).expose(
            app, include_in_schema=False
        )

    return app


app = create_app()
