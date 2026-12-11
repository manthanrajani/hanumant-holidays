"""Application settings, loaded from environment variables (and `.env` in development)."""

from __future__ import annotations

import base64
import hashlib
from decimal import Decimal
from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-change-me-in-production-0123456789"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- app ---
    env: Literal["development", "test", "production"] = "development"
    app_name: str = "Hanumant Holidays API"
    api_v1_prefix: str = "/api/v1"
    public_base_url: str = "http://localhost:8000"
    business_tz: str = "Asia/Kolkata"
    log_level: str = "INFO"
    log_json: bool = False

    # --- database / cache ---
    database_url: str = "postgresql+asyncpg://localhost:5432/hanumant"
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_statement_timeout_ms: int = 5000
    redis_url: str | None = None
    cache_ttl_seconds: int = 300

    # --- auth / crypto ---
    jwt_secret: SecretStr = SecretStr(_DEV_JWT_SECRET)
    jwt_access_minutes: int = 15
    jwt_refresh_days: int = 7
    fernet_key: SecretStr | None = None
    ip_hash_salt: SecretStr = SecretStr("dev-ip-salt")
    login_max_attempts: int = 5
    login_lockout_minutes: int = 15

    # --- frontend ---
    frontend_url: str = "http://localhost:3000"
    admin_url: str = "http://localhost:3000/admin"
    cors_extra_origins: list[str] = Field(default_factory=list)
    next_revalidate_url: str | None = "http://localhost:3000/api/revalidate"
    next_revalidate_secret: SecretStr | None = None

    # --- payments ---
    payments_driver: Literal["mock", "razorpay"] = "mock"
    razorpay_key_id: str = "rzp_test_mock"
    razorpay_key_secret: SecretStr = SecretStr("mock_key_secret")
    razorpay_webhook_secret: SecretStr = SecretStr("mock_webhook_secret")

    # --- bot protection ---
    turnstile_secret: SecretStr | None = None

    # --- media ---
    storage_driver: Literal["local", "cloudinary"] = "local"
    media_dir: str = "media"
    cloudinary_url: SecretStr | None = None
    upload_max_bytes: int = 10 * 1024 * 1024

    # --- email ---
    email_driver: Literal["console", "smtp", "resend"] = "console"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_tls: bool = False
    resend_api_key: SecretStr | None = None
    email_from: str = "Hanumant Holidays <hello@hanumantholidays.com>"
    sales_notify_email: str | None = None

    # --- whatsapp ---
    whatsapp_driver: Literal["noop", "cloud_api"] = "noop"
    whatsapp_token: SecretStr | None = None
    whatsapp_phone_number_id: str | None = None
    whatsapp_verify_token: SecretStr | None = None
    whatsapp_template_enquiry: str = "enquiry_received"
    whatsapp_template_booking: str = "booking_confirmed"
    sales_whatsapp_number: str | None = None

    # --- pricing (all money is whole rupees) ---
    gst_percent: Decimal = Decimal("5")
    tcs_percent: Decimal = Decimal("5")
    tcs_high_percent: Decimal = Decimal("20")
    tcs_threshold: int = 1_000_000
    deposit_percent: Decimal = Decimal("25")
    deposit_min_per_person: int = 5000
    seat_hold_minutes: int = 15
    filling_fast_ratio: Decimal = Decimal("0.2")

    # --- operations ---
    trust_proxy_headers: bool = False
    rate_limit_enabled: bool = True
    metrics_enabled: bool = True
    sentry_dsn: SecretStr | None = None
    jobs_mode: Literal["background", "inline"] = "background"
    run_scheduler: bool = True

    # --- bootstrap admin (used by scripts/seed.py) ---
    admin_email: str | None = None
    admin_password: SecretStr | None = None
    admin_name: str = "Admin"

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def cors_origins(self) -> list[str]:
        origins = {self.frontend_url.rstrip("/")}
        # The admin panel may live on its own origin.
        admin = self.admin_url.split("/", 3)
        if len(admin) >= 3:
            origins.add("/".join(admin[:3]))
        origins.update(o.rstrip("/") for o in self.cors_extra_origins)
        return sorted(origins)

    @property
    def fernet_key_bytes(self) -> bytes:
        if self.fernet_key:
            return self.fernet_key.get_secret_value().encode()
        # Development only: deterministic key derived from the JWT secret.
        digest = hashlib.sha256(b"fernet:" + self.jwt_secret.get_secret_value().encode()).digest()
        return base64.urlsafe_b64encode(digest)

    @model_validator(mode="after")
    def _check_production(self) -> Settings:
        if not self.is_production:
            return self
        problems: list[str] = []
        secret = self.jwt_secret.get_secret_value()
        if secret == _DEV_JWT_SECRET or len(secret) < 32:
            problems.append("JWT_SECRET must be a random value of at least 32 characters")
        if not self.fernet_key:
            problems.append("FERNET_KEY is required")
        if self.ip_hash_salt.get_secret_value() == "dev-ip-salt":
            problems.append("IP_HASH_SALT must be set")
        if self.payments_driver != "razorpay":
            problems.append("PAYMENTS_DRIVER must be 'razorpay' in production")
        if self.razorpay_key_secret.get_secret_value().startswith("mock"):
            problems.append("RAZORPAY_KEY_SECRET must be set")
        if self.razorpay_webhook_secret.get_secret_value().startswith("mock"):
            problems.append("RAZORPAY_WEBHOOK_SECRET must be set")
        if self.jobs_mode != "background":
            problems.append("JOBS_MODE must be 'background' in production")
        if problems:
            raise ValueError("Invalid production configuration: " + "; ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
