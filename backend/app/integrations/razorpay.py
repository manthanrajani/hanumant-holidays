"""Razorpay orders, refunds and signature checks.

PAYMENTS_DRIVER=mock creates local order ids so the whole booking flow works without keys;
signatures are still HMAC-verified with RAZORPAY_KEY_SECRET, exactly like production.
"""

from __future__ import annotations

import secrets
from typing import Any

import structlog

from app.core.config import settings
from app.core.exceptions import ServiceUnavailable
from app.core.security import constant_time_equals, hmac_sha256_hex
from app.integrations.http import http_client

log = structlog.get_logger(__name__)
API = "https://api.razorpay.com/v1"


def _auth() -> tuple[str, str]:
    return settings.razorpay_key_id, settings.razorpay_key_secret.get_secret_value()


async def create_order(amount_rupees: int, receipt: str, notes: dict[str, str]) -> dict[str, Any]:
    amount_paise = amount_rupees * 100
    if settings.payments_driver == "mock":
        return {"id": f"order_mock{secrets.token_hex(7)}", "amount": amount_paise, "currency": "INR"}
    try:
        res = await http_client().post(
            f"{API}/orders",
            auth=_auth(),
            json={"amount": amount_paise, "currency": "INR", "receipt": receipt[:40], "notes": notes},
        )
        res.raise_for_status()
    except Exception as exc:
        log.error("razorpay_order_failed", error=str(exc))
        raise ServiceUnavailable("Payments are temporarily unavailable. Please try again shortly.") from exc
    data: dict[str, Any] = res.json()
    return data


async def refund(payment_id: str, amount_rupees: int, notes: dict[str, str]) -> dict[str, Any]:
    if settings.payments_driver == "mock":
        return {"id": f"rfnd_mock{secrets.token_hex(7)}", "amount": amount_rupees * 100, "status": "processed"}
    res = await http_client().post(
        f"{API}/payments/{payment_id}/refund",
        auth=_auth(),
        json={"amount": amount_rupees * 100, "notes": notes, "speed": "normal"},
    )
    res.raise_for_status()
    data: dict[str, Any] = res.json()
    return data


def payment_signature(order_id: str, payment_id: str) -> str:
    return hmac_sha256_hex(settings.razorpay_key_secret.get_secret_value(), f"{order_id}|{payment_id}")


def verify_payment_signature(order_id: str, payment_id: str, signature: str) -> bool:
    return constant_time_equals(payment_signature(order_id, payment_id), signature or "")


def verify_webhook_signature(body: bytes, signature: str | None) -> bool:
    expected = hmac_sha256_hex(settings.razorpay_webhook_secret.get_secret_value(), body)
    return constant_time_equals(expected, signature or "")
