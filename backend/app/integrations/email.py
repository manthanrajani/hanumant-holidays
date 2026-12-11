"""Email delivery: console (dev), SMTP or Resend. Bodies are rendered from Jinja templates."""

from __future__ import annotations

import base64
from dataclasses import dataclass, field
from email.message import EmailMessage as MimeMessage
from email.utils import make_msgid
from pathlib import Path
from typing import Any

import structlog
from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.config import settings
from app.integrations.http import http_client

log = structlog.get_logger(__name__)

_templates = Environment(
    loader=FileSystemLoader(Path(__file__).resolve().parent.parent / "templates"),
    autoescape=select_autoescape(["html"]),
    trim_blocks=True,
    lstrip_blocks=True,
)


def _inr(value: int | float | None) -> str:
    """₹1,23,456 (Indian digit grouping)."""
    if value is None:
        return "-"
    n = round(value)
    sign, s = ("-" if n < 0 else ""), str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups: list[str] = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return f"{sign}₹{s}"


_templates.filters["inr"] = _inr


@dataclass
class Attachment:
    filename: str
    content: bytes
    mime_type: str = "application/pdf"


@dataclass
class Email:
    to: list[str]
    subject: str
    html: str
    text: str = ""
    reply_to: str | None = None
    attachments: list[Attachment] = field(default_factory=list)


def render(template: str, **context: Any) -> str:
    base = {"site_url": settings.frontend_url, "brand": "Hanumant Holidays"}
    return _templates.get_template(f"email/{template}.html").render(**base, **context)


async def send_email(message: Email) -> None:
    recipients = [r for r in message.to if r]
    if not recipients:
        return
    message.to = recipients
    if settings.email_driver == "console":
        log.info("email_console", to=recipients, subject=message.subject, attachments=len(message.attachments))
        return
    if settings.email_driver == "resend":
        await _send_resend(message)
    else:
        await _send_smtp(message)
    log.info("email_sent", to=recipients, subject=message.subject, driver=settings.email_driver)


async def _send_resend(message: Email) -> None:
    if not settings.resend_api_key:
        raise RuntimeError("RESEND_API_KEY is not set")
    payload: dict[str, Any] = {
        "from": settings.email_from,
        "to": message.to,
        "subject": message.subject,
        "html": message.html,
    }
    if message.text:
        payload["text"] = message.text
    if message.reply_to:
        payload["reply_to"] = message.reply_to
    if message.attachments:
        payload["attachments"] = [
            {"filename": a.filename, "content": base64.b64encode(a.content).decode()} for a in message.attachments
        ]
    res = await http_client().post(
        "https://api.resend.com/emails",
        json=payload,
        headers={"Authorization": f"Bearer {settings.resend_api_key.get_secret_value()}"},
    )
    res.raise_for_status()


async def _send_smtp(message: Email) -> None:
    import aiosmtplib

    mime = MimeMessage()
    mime["From"] = settings.email_from
    mime["To"] = ", ".join(message.to)
    mime["Subject"] = message.subject
    mime["Message-ID"] = make_msgid(domain="hanumantholidays.com")
    if message.reply_to:
        mime["Reply-To"] = message.reply_to
    mime.set_content(message.text or "Please view this email in an HTML-capable client.")
    mime.add_alternative(message.html, subtype="html")
    for att in message.attachments:
        maintype, subtype = att.mime_type.split("/", 1)
        mime.add_attachment(att.content, maintype=maintype, subtype=subtype, filename=att.filename)
    await aiosmtplib.send(
        mime,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_username,
        password=settings.smtp_password.get_secret_value() if settings.smtp_password else None,
        start_tls=settings.smtp_tls,
        timeout=15,
    )
