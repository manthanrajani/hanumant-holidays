"""Background notification jobs. Each opens its own DB session and is safe to retry."""

from __future__ import annotations

import uuid

import structlog
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.database import SessionFactory
from app.integrations import whatsapp
from app.integrations.email import Attachment, Email, render, send_email
from app.models import Booking, Enquiry, NewsletterSubscriber, Package
from app.models.enums import BookingStatus
from app.services.pdf import voucher_pdf

log = structlog.get_logger(__name__)


async def notify_enquiry(enquiry_id: uuid.UUID) -> None:
    async with SessionFactory() as db:
        e = await db.get(Enquiry, enquiry_id)
        if e is None:
            return
        package_title = (
            await db.scalar(select(Package.title).where(Package.id == e.package_id)) if e.package_id else None
        )

    errors: list[Exception] = []

    async def attempt(coro: object) -> None:
        try:
            await coro  # type: ignore[misc]
        except Exception as exc:  # one channel failing must not block the others
            log.warning("notification_channel_failed", enquiry=e.reference_id, error=str(exc))
            errors.append(exc)

    if e.email:
        html = render(
            "enquiry_customer",
            subject="We received your enquiry",
            name=e.name.split()[0],
            reference_id=e.reference_id,
            package_title=package_title,
        )
        await attempt(
            send_email(Email(to=[e.email], subject=f"Your enquiry {e.reference_id} | Hanumant Holidays", html=html))
        )

    await attempt(
        whatsapp.send_template(e.phone, settings.whatsapp_template_enquiry, [e.name.split()[0], e.reference_id])
    )

    if settings.sales_notify_email:
        rows = [
            ("Name", e.name),
            ("Phone", e.phone),
            ("Email", e.email),
            ("Tour", package_title),
            ("Destination", e.destination or ", ".join(e.destinations)),
            ("Month", e.travel_month),
            ("Travellers", str(e.travellers) if e.travellers else None),
            ("Message", e.message),
            ("Page", e.source_page),
        ]
        html = render(
            "enquiry_sales",
            subject="New enquiry",
            type=e.type.value,
            reference_id=e.reference_id,
            rows=rows,
            admin_url=f"{settings.admin_url.rstrip('/')}/enquiries/{e.id}",
        )
        await attempt(
            send_email(
                Email(
                    to=[settings.sales_notify_email],
                    subject=f"New enquiry {e.reference_id}: {e.name}"
                    + (f" · {package_title}" if package_title else ""),
                    html=html,
                    reply_to=e.email,
                )
            )
        )
    if settings.sales_whatsapp_number:
        await attempt(
            whatsapp.send_template(
                settings.sales_whatsapp_number,
                "new_enquiry_alert",
                [e.reference_id, e.name, package_title or "General"],
            )
        )
    if errors and len(errors) >= 2:
        # Retry the whole job only when most channels failed (avoids duplicate customer messages).
        raise errors[0]


async def notify_booking_confirmed(booking_id: uuid.UUID) -> None:
    async with SessionFactory() as db:
        stmt = (
            select(Booking)
            .where(Booking.id == booking_id)
            .options(selectinload(Booking.package), selectinload(Booking.departure), selectinload(Booking.travellers))
        )
        b = (await db.scalars(stmt)).first()
        if b is None or b.status not in (BookingStatus.confirmed, BookingStatus.partially_paid):
            return
        pdf = voucher_pdf(b)
        html = render(
            "booking_confirmed",
            subject="Booking confirmed",
            name=b.contact_name.split()[0],
            package_title=b.package.title,
            booking_ref=b.booking_ref,
            start_date=b.departure.start_date.strftime("%d %b %Y"),
            end_date=b.departure.end_date.strftime("%d %b %Y"),
            travellers=b.seats_held + b.infants,
            total=b.amount_total,
            paid=b.amount_paid,
            due=b.amount_due,
            due_by=b.price_breakup.get("balance_due_by"),
            fully_paid=b.amount_due == 0,
        )
        message = Email(
            to=[b.contact_email],
            subject=f"Booking confirmed: {b.booking_ref} | {b.package.title}",
            html=html,
            attachments=[Attachment(f"{b.booking_ref}.pdf", pdf)],
        )
        ref, phone, first = b.booking_ref, b.contact_phone, b.contact_name.split()[0]

    await send_email(message)
    try:
        await whatsapp.send_template(phone, settings.whatsapp_template_booking, [first, ref])
    except Exception as exc:
        log.warning("booking_whatsapp_failed", booking=ref, error=str(exc))
    if settings.sales_notify_email:
        await send_email(
            Email(
                to=[settings.sales_notify_email],
                subject=f"New booking {ref}",
                html=f"<p>Booking <strong>{ref}</strong> was paid. Open the admin panel for details.</p>",
            )
        )


async def send_newsletter_confirmation(subscriber_id: uuid.UUID) -> None:
    async with SessionFactory() as db:
        sub = await db.get(NewsletterSubscriber, subscriber_id)
        if sub is None or sub.is_confirmed:
            return
        url = f"{settings.public_base_url.rstrip('/')}{settings.api_v1_prefix}/newsletter/confirm?token={sub.token}"
        html = render("newsletter_confirm", subject="Confirm your subscription", confirm_url=url)
        email = sub.email
    await send_email(Email(to=[email], subject="Please confirm your subscription | Hanumant Holidays", html=html))
