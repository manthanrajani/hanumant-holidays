"""Slugs, Indian phone numbers, HTML sanitising and money/date helpers."""

from __future__ import annotations

import re
import unicodedata
from datetime import UTC, date, datetime
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo

import nh3
import phonenumbers

from app.core.config import settings

IST = ZoneInfo(settings.business_tz)

_SLUG_STRIP = re.compile(r"[^a-z0-9]+")


def slugify(value: str, max_length: int = 80) -> str:
    text = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    slug = _SLUG_STRIP.sub("-", text).strip("-")
    return slug[:max_length].rstrip("-") or "item"


def normalize_phone(raw: str, region: str = "IN") -> str:
    """Return E.164 (`+919876543210`). Raises ValueError for anything that is not a valid number.

    Indian numbers must be mobiles (6–9 series); international numbers are accepted with a `+` prefix.
    """
    cleaned = re.sub(r"[\s\-().]", "", raw or "")
    if not cleaned:
        raise ValueError("Enter a valid mobile number")
    try:
        parsed = phonenumbers.parse(cleaned, region)
    except phonenumbers.NumberParseException as exc:
        raise ValueError("Enter a valid mobile number") from exc
    if not phonenumbers.is_valid_number(parsed):
        raise ValueError("Enter a valid mobile number")
    if parsed.country_code == 91:
        kind = phonenumbers.number_type(parsed)
        if kind not in (phonenumbers.PhoneNumberType.MOBILE, phonenumbers.PhoneNumberType.FIXED_LINE_OR_MOBILE):
            raise ValueError("Enter a valid 10-digit Indian mobile number")
    return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)


_ALLOWED_TAGS = {
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "ul",
    "ol",
    "li",
    "h2",
    "h3",
    "h4",
    "blockquote",
    "a",
    "img",
    "figure",
    "figcaption",
    "hr",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
}
_ALLOWED_ATTRS = {"a": {"href", "title", "target"}, "img": {"src", "alt", "width", "height"}}


def sanitize_html(value: str | None) -> str | None:
    if value is None:
        return None
    return nh3.clean(
        value,
        tags=_ALLOWED_TAGS,
        attributes=_ALLOWED_ATTRS,
        url_schemes={"http", "https", "mailto", "tel"},
        link_rel="noopener noreferrer",
    )


def strip_tags(value: str | None) -> str | None:
    if value is None:
        return None
    return nh3.clean(value, tags=set()).strip()


def round_rupees(value: Decimal) -> int:
    """Round to whole rupees, half-up (the convention on Indian tax invoices)."""
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def utcnow() -> datetime:
    return datetime.now(UTC)


def today_ist() -> date:
    return datetime.now(IST).date()
