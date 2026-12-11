"""Enquiry intake (public) with de-duplication, spam handling and notifications."""

from __future__ import annotations

import random
import re
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFound
from app.core.security import hash_ip
from app.integrations.turnstile import verify_turnstile
from app.models import Enquiry, NewsletterSubscriber, Package
from app.models.enums import EnquiryStatus
from app.schemas.enquiry import EnquiryCreate, EnquiryCreated, EnquiryStatusOut, NewsletterIn
from app.services import notifications
from app.services.references import format_reference, next_reference
from app.utils.text import today_ist, utcnow
from app.workers.jobs import jobs

log = structlog.get_logger(__name__)

DEDUPE_WINDOW = timedelta(minutes=10)
_MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _lift_plan(data: EnquiryCreate) -> dict[str, Any]:
    """The trip planner sends its answers in `extra.plan`: map them onto real columns."""
    plan = data.extra.get("plan")
    if not isinstance(plan, dict):
        return {}
    out: dict[str, Any] = {}

    def as_int(v: Any, lo: int, hi: int) -> int | None:
        try:
            n = int(v)
        except (TypeError, ValueError):
            return None
        return n if lo <= n <= hi else None

    if isinstance(plan.get("destinations"), list) and not data.destinations:
        out["destinations"] = [str(x)[:80] for x in plan["destinations"][:20]]
    if isinstance(plan.get("interests"), list) and not data.interests:
        out["interests"] = [str(x)[:80] for x in plan["interests"][:20]]
    if (adults := as_int(plan.get("adults"), 1, 60)) and not data.adults:
        out["adults"] = adults
    if (children := as_int(plan.get("children"), 0, 30)) is not None and not data.children:
        out["children"] = children
    if isinstance(plan.get("month"), str) and _MONTH.match(plan["month"]) and not data.travel_month:
        out["travel_month"] = plan["month"]
    for src, dst, limit in (
        ("occasion", "occasion", 60),
        ("hotel", "hotel_category", 20),
        ("meal", "meal_preference", 20),
    ):
        if isinstance(plan.get(src), str) and not getattr(data, dst):
            out[dst] = plan[src][:limit]
    return out


async def create_enquiry(
    db: AsyncSession, data: EnquiryCreate, *, ip: str | None, user_agent: str | None
) -> EnquiryCreated:
    if data.website:
        # Honeypot filled: answer like a success so bots learn nothing, store nothing.
        log.info("enquiry_honeypot", ip_hash=hash_ip(ip))
        fake = format_reference("ENQ", today_ist().year, random.randint(100000, 999999))  # noqa: S311
        return EnquiryCreated(reference_id=fake)

    await verify_turnstile(data.turnstile_token, ip)

    package_id = None
    if data.package_slug:
        package_id = await db.scalar(
            select(Package.id).where(Package.slug == data.package_slug, Package.deleted_at.is_(None))
        )

    # De-duplicate double submits: same phone (+ same tour) within 10 minutes.
    dupe_stmt = select(Enquiry).where(Enquiry.phone == data.phone, Enquiry.created_at > utcnow() - DEDUPE_WINDOW)
    dupe_stmt = dupe_stmt.where(
        Enquiry.package_id == package_id if package_id else Enquiry.package_id.is_(None),
        Enquiry.type == data.type,
    )
    existing = (await db.scalars(dupe_stmt.order_by(Enquiry.created_at.desc()).limit(1))).first()
    if existing:
        log.info("enquiry_deduplicated", reference_id=existing.reference_id)
        return EnquiryCreated(reference_id=existing.reference_id, status=existing.status)

    fields = data.model_dump(
        exclude={"package_slug", "travellers", "turnstile_token", "website"},
        exclude_none=True,
    )
    fields.update(_lift_plan(data))
    if not fields.get("adults") and data.travellers:
        fields["adults"] = data.travellers

    enquiry = Enquiry(
        **fields,
        reference_id=await next_reference(db, "ENQ"),
        package_id=package_id,
        ip_hash=hash_ip(ip),
        user_agent=(user_agent or "")[:300] or None,
    )
    db.add(enquiry)
    await db.commit()
    log.info("enquiry_created", reference_id=enquiry.reference_id, type=enquiry.type.value)
    await jobs.enqueue(notifications.notify_enquiry, enquiry.id)
    return EnquiryCreated(reference_id=enquiry.reference_id, status=enquiry.status)


async def enquiry_status(db: AsyncSession, reference_id: str, phone_last4: str) -> EnquiryStatusOut:
    e = await db.scalar(select(Enquiry).where(Enquiry.reference_id == reference_id.upper()))
    # Same error whether the reference or the phone is wrong: no enumeration.
    if e is None or not phone_last4.isdigit() or not e.phone.endswith(phone_last4):
        raise NotFound("No enquiry matches these details")
    status = EnquiryStatus.contacted if e.status == EnquiryStatus.spam else e.status
    return EnquiryStatusOut(reference_id=e.reference_id, status=status, created_at=e.created_at)


# ---------- newsletter (double opt-in) ----------


async def subscribe(db: AsyncSession, data: NewsletterIn, ip: str | None) -> None:
    if data.website:
        return
    await verify_turnstile(data.turnstile_token, ip)
    from app.core.security import new_url_token

    email = data.email.lower()
    sub = await db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.email == email))
    if sub is None:
        sub = NewsletterSubscriber(email=email, token=new_url_token(), source_page=data.source_page)
        db.add(sub)
    elif sub.unsubscribed_at is not None:
        sub.unsubscribed_at = None
        sub.is_confirmed = False
        sub.token = new_url_token()
    elif sub.is_confirmed:
        return  # already subscribed: same response, no email, no enumeration
    await db.commit()
    await jobs.enqueue(notifications.send_newsletter_confirmation, sub.id)


async def confirm_subscription(db: AsyncSession, token: str) -> bool:
    sub = await db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.token == token))
    if sub is None:
        return False
    if not sub.is_confirmed:
        sub.is_confirmed = True
        sub.confirmed_at = utcnow()
        await db.commit()
    return True


async def unsubscribe(db: AsyncSession, token: str) -> bool:
    sub = await db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.token == token))
    if sub is None:
        return False
    sub.unsubscribed_at = utcnow()
    await db.commit()
    return True
