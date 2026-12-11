"""Inbound webhooks: Razorpay payments and WhatsApp Cloud API."""

from __future__ import annotations

import json
from typing import Annotated, Any

import structlog
from fastapi import APIRouter, Header, Query, Request, Response
from fastapi.responses import PlainTextResponse

from app.api.deps import DB
from app.core.config import settings
from app.core.exceptions import AppError
from app.core.security import constant_time_equals
from app.integrations import razorpay
from app.services import bookings

router = APIRouter(prefix="/webhooks", tags=["webhooks"])
log = structlog.get_logger(__name__)


@router.post(
    "/razorpay",
    summary="Razorpay webhook",
    description="Verifies `X-Razorpay-Signature` over the raw body. Handles `payment.captured`, `order.paid` "
    "and `payment.failed` idempotently.",
)
async def razorpay_webhook(
    request: Request,
    db: DB,
    x_razorpay_signature: Annotated[str | None, Header()] = None,
) -> dict[str, str]:
    body = await request.body()
    if not razorpay.verify_webhook_signature(body, x_razorpay_signature):
        log.warning("razorpay_webhook_bad_signature")
        raise AppError("Invalid signature", code="INVALID_SIGNATURE", status_code=400)
    try:
        event: dict[str, Any] = json.loads(body)
    except ValueError as exc:
        raise AppError("Invalid JSON", code="BAD_REQUEST") from exc
    result = await bookings.handle_webhook(db, event)
    log.info("razorpay_webhook", event_type=event.get("event"), result=result)
    return {"status": result}


@router.get("/whatsapp", response_class=PlainTextResponse, summary="WhatsApp webhook verification")
async def whatsapp_verify(
    mode: Annotated[str | None, Query(alias="hub.mode")] = None,
    token: Annotated[str | None, Query(alias="hub.verify_token")] = None,
    challenge: Annotated[str | None, Query(alias="hub.challenge", max_length=100)] = None,
) -> Response:
    expected = settings.whatsapp_verify_token.get_secret_value() if settings.whatsapp_verify_token else None
    if mode == "subscribe" and expected and token and constant_time_equals(token, expected):
        return PlainTextResponse(challenge or "")
    return PlainTextResponse("Forbidden", status_code=403)


@router.post("/whatsapp", summary="WhatsApp delivery status events")
async def whatsapp_events(request: Request) -> dict[str, str]:
    payload = await request.json()
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            for st in change.get("value", {}).get("statuses", []):
                log.info("whatsapp_status", status=st.get("status"), message_id=st.get("id"))
    return {"status": "ok"}
