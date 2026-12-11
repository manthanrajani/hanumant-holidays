"""WhatsApp Cloud API (Meta) template messages, with a no-op driver for development."""

from __future__ import annotations

import structlog

from app.core.config import settings
from app.integrations.http import http_client

log = structlog.get_logger(__name__)

GRAPH_URL = "https://graph.facebook.com/v21.0"


async def send_template(to_e164: str, template: str, params: list[str], language: str = "en") -> None:
    to = to_e164.lstrip("+")
    if settings.whatsapp_driver == "noop":
        log.info("whatsapp_noop", to=f"…{to[-4:]}", template=template)
        return
    if not (settings.whatsapp_token and settings.whatsapp_phone_number_id):
        raise RuntimeError("WhatsApp Cloud API is not configured")
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {
            "name": template,
            "language": {"code": language},
            "components": [{"type": "body", "parameters": [{"type": "text", "text": p[:1000]} for p in params]}],
        },
    }
    res = await http_client().post(
        f"{GRAPH_URL}/{settings.whatsapp_phone_number_id}/messages",
        json=payload,
        headers={"Authorization": f"Bearer {settings.whatsapp_token.get_secret_value()}"},
    )
    res.raise_for_status()
    log.info("whatsapp_sent", to=f"…{to[-4:]}", template=template)
