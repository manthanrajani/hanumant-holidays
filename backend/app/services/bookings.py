"""Quotes, bookings, seat holds and Razorpay payments.

Flow: quote → create booking (locks the departure row, holds seats for 15 min, creates a Razorpay
order) → customer pays in Razorpay Checkout → `/verify-payment` (signature check) and/or the
`payment.captured` webhook confirm it. Both paths are idempotent on `payment_id`.
"""

from __future__ import annotations

import uuid
from datetime import timedelta
from typing import Any

import structlog
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.exceptions import AppError, NotFound, PaymentVerificationFailed, SeatsUnavailable, ValidationFailed
from app.core.security import constant_time_equals, encrypt_field, hash_ip, hmac_sha256_hex
from app.integrations import razorpay
from app.integrations.turnstile import verify_turnstile
from app.models import Booking, Coupon, Departure, Package, Payment, Traveller
from app.models.enums import BookingStatus, DepartureStatus, PaymentKind, PaymentMode, PaymentStatus
from app.schemas.booking import (
    BookingCreate,
    BookingCreated,
    BookingSummaryOut,
    CouponValidateIn,
    CouponValidateOut,
    PriceBreakup,
    QuoteRequest,
    RazorpayPrefill,
)
from app.services import notifications, pricing
from app.services.inventory import package_tags, refresh_status, release_seats
from app.services.references import next_reference
from app.utils.text import normalize_phone, today_ist, utcnow
from app.workers.jobs import jobs

log = structlog.get_logger(__name__)

HOLDING = (BookingStatus.pending_payment, BookingStatus.partially_paid, BookingStatus.confirmed)


def party_of(req: QuoteRequest) -> pricing.Party:
    return pricing.Party(
        room_sharing=req.room_sharing,
        adults=req.adults,
        children_with_bed=req.children_with_bed,
        children_no_bed=req.children_no_bed,
        infants=req.infants,
    )


async def _bookable_departure(db: AsyncSession, departure_id: uuid.UUID, *, lock: bool = False) -> Departure:
    stmt = (
        select(Departure)
        .join(Departure.package)
        .where(Departure.id == departure_id, Package.is_published.is_(True), Package.deleted_at.is_(None))
        .options(selectinload(Departure.package))
    )
    if lock:
        stmt = stmt.with_for_update(of=Departure)
    dep = (await db.scalars(stmt)).first()
    if dep is None:
        raise NotFound("This departure is not available")
    if dep.start_date <= today_ist():
        raise AppError("This departure has already left. Please pick another date.", code="DEPARTURE_CLOSED")
    if dep.status == DepartureStatus.closed:
        raise AppError("Bookings for this date are closed.", code="DEPARTURE_CLOSED")
    return dep


async def _coupon(db: AsyncSession, code: str | None) -> Coupon | None:
    if not code:
        return None
    return await db.scalar(select(Coupon).where(Coupon.code == code.upper()))


async def _price(db: AsyncSession, dep: Departure, req: QuoteRequest) -> tuple[PriceBreakup, Coupon | None, str]:
    party = party_of(req)
    base = pricing.compute(dep, region=dep.package.region, party=party, today=today_ist())
    coupon = await _coupon(db, req.coupon_code)
    if not req.coupon_code:
        return base, None, ""
    result = pricing.evaluate_coupon(coupon, package_id=str(dep.package_id), subtotal=base.subtotal, now=utcnow())
    if not result.valid:
        return base, None, result.message
    priced = pricing.compute(
        dep,
        region=dep.package.region,
        party=party,
        today=today_ist(),
        discount=result.discount,
        coupon_code=req.coupon_code,
    )
    return priced, coupon, result.message


async def quote(db: AsyncSession, req: QuoteRequest) -> PriceBreakup:
    dep = await _bookable_departure(db, req.departure_id)
    breakup, _, message = await _price(db, dep, req)
    if req.coupon_code and not breakup.discount:
        raise ValidationFailed(message, fields={"coupon_code": message})
    return breakup


async def validate_coupon(db: AsyncSession, req: CouponValidateIn) -> CouponValidateOut:
    dep = await _bookable_departure(db, req.departure_id)
    breakup, coupon, message = await _price(db, dep, req)
    return CouponValidateOut(
        valid=coupon is not None,
        code=req.coupon_code,
        discount=breakup.discount,
        message=message,
        breakup=breakup if coupon else None,
    )


def payable_now(breakup: PriceBreakup, mode: PaymentMode) -> int:
    return breakup.deposit_amount if mode == PaymentMode.deposit else breakup.total


async def create_booking(db: AsyncSession, data: BookingCreate, *, ip: str | None) -> BookingCreated:
    if data.website:
        raise ValidationFailed("We could not process this booking.")
    await verify_turnstile(data.turnstile_token, ip)
    if (
        data.travellers
        and len(data.travellers) > data.adults + data.children_with_bed + data.children_no_bed + data.infants
    ):
        raise ValidationFailed("More traveller details than travellers", fields={"travellers": "Too many travellers"})

    # 1) Lock the departure row, hold seats and create the booking in one transaction.
    dep = await _bookable_departure(db, data.departure_id, lock=True)
    breakup, coupon, coupon_message = await _price(db, dep, data)
    if data.coupon_code and coupon is None:
        raise ValidationFailed(coupon_message, fields={"coupon_code": coupon_message})
    seats = breakup.seats_required
    if dep.seats_left < seats:
        raise SeatsUnavailable(
            f"Only {dep.seats_left} seat{'s' if dep.seats_left != 1 else ''} left on this date."
            if dep.seats_left
            else "This date is sold out. Please choose another departure."
        )
    dep.booked_seats += seats
    refresh_status(dep)

    booking = Booking(
        booking_ref=await next_reference(db, "BK"),
        package_id=dep.package_id,
        departure_id=dep.id,
        contact_name=data.contact_name,
        contact_phone=data.contact_phone,
        contact_email=data.contact_email.lower(),
        room_sharing=data.room_sharing,
        adults=data.adults,
        children_with_bed=data.children_with_bed,
        children_no_bed=data.children_no_bed,
        infants=data.infants,
        seats_held=seats,
        price_breakup=breakup.model_dump(mode="json"),
        amount_total=breakup.total,
        payment_mode=data.payment_mode,
        status=BookingStatus.pending_payment,
        hold_expires_at=utcnow() + timedelta(minutes=settings.seat_hold_minutes),
        coupon_id=coupon.id if coupon else None,
        notes=data.notes,
        ip_hash=hash_ip(ip),
        travellers=[
            Traveller(
                full_name=t.full_name,
                gender=t.gender,
                age=t.age,
                dob=t.dob,
                id_type=t.id_type,
                id_number_encrypted=encrypt_field(t.id_number),
                meal_preference=t.meal_preference,
                sort_order=i,
            )
            for i, t in enumerate(data.travellers)
        ],
    )
    db.add(booking)
    await db.commit()  # releases the row lock before the network call below

    # 2) Create the Razorpay order outside the lock. On failure, give the seats back.
    amount = payable_now(breakup, data.payment_mode)
    try:
        order = await razorpay.create_order(
            amount, booking.booking_ref, {"booking_ref": booking.booking_ref, "package": dep.package.code}
        )
    except Exception:
        await _cancel_hold(db, booking.id, "Payment order could not be created.")
        raise
    db.add(Payment(booking_id=booking.id, order_id=order["id"], amount=amount, raw_payload={"order": order}))
    await db.commit()
    await _content_changed_for(dep.package.slug)
    log.info("booking_created", booking_ref=booking.booking_ref, seats=seats, amount=amount)

    assert booking.hold_expires_at is not None
    return BookingCreated(
        booking_id=booking.id,
        booking_ref=booking.booking_ref,
        razorpay_order_id=order["id"],
        amount=amount * 100,
        amount_rupees=amount,
        key_id=settings.razorpay_key_id,
        hold_expires_at=booking.hold_expires_at,
        prefill=RazorpayPrefill(name=booking.contact_name, email=booking.contact_email, contact=booking.contact_phone),
        breakup=breakup,
    )


async def _cancel_hold(db: AsyncSession, booking_id: uuid.UUID, reason: str) -> None:
    booking = await db.get(Booking, booking_id, with_for_update=True, populate_existing=True)
    if booking is None or booking.status != BookingStatus.pending_payment:
        return
    dep = await db.get(Departure, booking.departure_id, with_for_update=True, populate_existing=True)
    if dep:
        release_seats(dep, booking.seats_held)
    booking.status = BookingStatus.cancelled
    booking.hold_expires_at = None
    booking.notes = ((booking.notes or "") + f"\n{reason}").strip()
    await db.commit()


async def _content_changed_for(slug: str) -> None:
    from app.services.content_events import content_changed

    await content_changed(package_tags(slug))


async def apply_captured_payment(
    db: AsyncSession,
    payment: Payment,
    *,
    payment_id: str,
    signature: str | None,
    amount_paise: int | None,
    method: str | None,
    raw: dict[str, Any],
) -> Booking:
    """Mark a payment captured and update the booking. Idempotent and safe under concurrency."""
    booking = await db.get(Booking, payment.booking_id, with_for_update=True, populate_existing=True)
    await db.refresh(payment, with_for_update=True)
    assert booking is not None
    if payment.status == PaymentStatus.captured:
        return booking  # already processed (verify + webhook race, or webhook retry)

    payment.status = PaymentStatus.captured
    payment.payment_id = payment_id
    payment.signature = signature
    payment.method = method
    payment.paid_at = utcnow()
    payment.raw_payload = {**(payment.raw_payload or {}), "capture": raw}
    if amount_paise is not None and amount_paise != payment.amount * 100:
        booking.needs_attention = True
        booking.notes = (
            (booking.notes or "") + f"\nAmount mismatch on {payment_id}: got {amount_paise} paise."
        ).strip()

    if booking.status == BookingStatus.cancelled:
        # The hold expired before payment arrived: try to re-reserve seats.
        dep = await db.get(Departure, booking.departure_id, with_for_update=True, populate_existing=True)
        if dep and dep.status != DepartureStatus.closed and dep.seats_left >= booking.seats_held:
            dep.booked_seats += booking.seats_held
            refresh_status(dep)
        else:
            booking.needs_attention = True
            booking.amount_paid += payment.amount
            booking.notes = (
                (booking.notes or "") + "\nPaid after hold expired and seats are gone: refund needed."
            ).strip()
            await db.commit()
            return booking

    first_payment = booking.amount_paid == 0
    booking.amount_paid += payment.amount
    booking.hold_expires_at = None
    booking.status = (
        BookingStatus.confirmed if booking.amount_paid >= booking.amount_total else BookingStatus.partially_paid
    )
    if first_payment and booking.coupon_id:
        coupon = await db.get(Coupon, booking.coupon_id, with_for_update=True, populate_existing=True)
        if coupon:
            coupon.used_count += 1
    try:
        await db.commit()
    except IntegrityError:
        # Same payment_id already recorded by a concurrent request.
        await db.rollback()
        refreshed = await db.get(Booking, payment.booking_id)
        assert refreshed is not None
        return refreshed
    log.info("payment_captured", booking_ref=booking.booking_ref, amount=payment.amount, status=booking.status.value)
    await jobs.enqueue(notifications.notify_booking_confirmed, booking.id)
    slug = await db.scalar(select(Package.slug).where(Package.id == booking.package_id))
    if slug:
        await _content_changed_for(slug)
    return booking


async def verify_payment(
    db: AsyncSession, booking_id: uuid.UUID, order_id: str, payment_id: str, signature: str
) -> BookingSummaryOut:
    payment = await db.scalar(select(Payment).where(Payment.booking_id == booking_id, Payment.order_id == order_id))
    if payment is None or not razorpay.verify_payment_signature(order_id, payment_id, signature):
        log.warning("payment_verification_failed", booking_id=str(booking_id), order_id=order_id)
        raise PaymentVerificationFailed()
    booking = await apply_captured_payment(
        db,
        payment,
        payment_id=payment_id,
        signature=signature,
        amount_paise=None,
        method=None,
        raw={"source": "checkout"},
    )
    return await summary_for(db, booking.booking_ref)


async def handle_webhook(db: AsyncSession, event: dict[str, Any]) -> str:
    kind = event.get("event", "")
    entity = (event.get("payload", {}).get("payment") or {}).get("entity") or {}
    if kind in ("payment.captured", "order.paid") and entity:
        payment = await db.scalar(select(Payment).where(Payment.order_id == entity.get("order_id")))
        if payment is None:
            return "ignored: unknown order"
        await apply_captured_payment(
            db,
            payment,
            payment_id=str(entity["id"]),
            signature=None,
            amount_paise=int(entity.get("amount", 0)),
            method=entity.get("method"),
            raw={"source": "webhook", "event": kind},
        )
        return "processed"
    if kind == "payment.failed" and entity:
        payment = await db.scalar(select(Payment).where(Payment.order_id == entity.get("order_id")))
        if payment and payment.status == PaymentStatus.created:
            payment.status = PaymentStatus.failed
            payment.raw_payload = {**(payment.raw_payload or {}), "failure": entity.get("error_description")}
            await db.commit()
        return "processed"
    return "ignored"


# ---------- lookups for customers ----------


def voucher_token(booking_ref: str) -> str:
    return hmac_sha256_hex(settings.jwt_secret.get_secret_value(), f"voucher:{booking_ref}")[:32]


def check_voucher_token(booking_ref: str, token: str) -> bool:
    return constant_time_equals(voucher_token(booking_ref), token)


async def load_booking(db: AsyncSession, booking_ref: str) -> Booking | None:
    stmt = (
        select(Booking)
        .where(Booking.booking_ref == booking_ref.upper())
        .options(selectinload(Booking.package), selectinload(Booking.departure), selectinload(Booking.travellers))
    )
    return (await db.scalars(stmt)).first()


def _matches_contact(b: Booking, email_or_phone: str) -> bool:
    value = email_or_phone.strip().lower()
    if "@" in value:
        return constant_time_equals(value, b.contact_email.lower())
    try:
        return constant_time_equals(normalize_phone(value), b.contact_phone)
    except ValueError:
        return False


def to_summary(b: Booking) -> BookingSummaryOut:
    voucher = None
    if b.status in (BookingStatus.confirmed, BookingStatus.partially_paid, BookingStatus.completed):
        voucher = (
            f"{settings.public_base_url.rstrip('/')}{settings.api_v1_prefix}/bookings/"
            f"{b.booking_ref}/voucher.pdf?token={voucher_token(b.booking_ref)}"
        )
    return BookingSummaryOut(
        booking_ref=b.booking_ref,
        status=b.status,
        package_title=b.package.title,
        package_slug=b.package.slug,
        start_date=b.departure.start_date,
        end_date=b.departure.end_date,
        room_sharing=b.room_sharing,
        travellers_count=b.seats_held + b.infants,
        amount_total=b.amount_total,
        amount_paid=b.amount_paid,
        amount_due=b.amount_due,
        breakup=PriceBreakup.model_validate(b.price_breakup),
        hold_expires_at=b.hold_expires_at,
        voucher_url=voucher,
    )


async def summary_for(db: AsyncSession, booking_ref: str) -> BookingSummaryOut:
    b = await load_booking(db, booking_ref)
    if b is None:
        raise NotFound("Booking not found")
    return to_summary(b)


async def lookup(db: AsyncSession, booking_ref: str, email_or_phone: str) -> BookingSummaryOut:
    b = await load_booking(db, booking_ref)
    if b is None or not _matches_contact(b, email_or_phone):
        raise NotFound("No booking matches these details")
    return to_summary(b)


async def balance_order(db: AsyncSession, booking_ref: str, email_or_phone: str) -> BookingCreated:
    b = await load_booking(db, booking_ref)
    if b is None or not _matches_contact(b, email_or_phone):
        raise NotFound("No booking matches these details")
    if b.status != BookingStatus.partially_paid or b.amount_due <= 0:
        raise AppError("There is no balance to pay on this booking.", code="NOTHING_DUE")
    amount = b.amount_due
    order = await razorpay.create_order(
        amount, f"{b.booking_ref}-BAL", {"booking_ref": b.booking_ref, "type": "balance"}
    )
    db.add(Payment(booking_id=b.id, order_id=order["id"], amount=amount, raw_payload={"order": order}))
    await db.commit()
    return BookingCreated(
        booking_id=b.id,
        booking_ref=b.booking_ref,
        razorpay_order_id=order["id"],
        amount=amount * 100,
        amount_rupees=amount,
        key_id=settings.razorpay_key_id,
        hold_expires_at=utcnow() + timedelta(minutes=settings.seat_hold_minutes),
        prefill=RazorpayPrefill(name=b.contact_name, email=b.contact_email, contact=b.contact_phone),
        breakup=PriceBreakup.model_validate(b.price_breakup),
    )


# ---------- staff actions ----------


async def cancel_booking(db: AsyncSession, booking: Booking, reason: str | None) -> None:
    """Cancel and return seats (if the booking was holding any)."""
    if booking.status in HOLDING:
        dep = await db.get(Departure, booking.departure_id, with_for_update=True, populate_existing=True)
        if dep:
            release_seats(dep, booking.seats_held)
    booking.status = BookingStatus.cancelled
    booking.hold_expires_at = None
    if reason:
        booking.notes = ((booking.notes or "") + f"\nCancelled: {reason}").strip()


async def refund_booking(db: AsyncSession, booking: Booking, amount: int, reason: str) -> Payment:
    refundable = booking.amount_paid - booking.amount_refunded
    if amount <= 0 or amount > refundable:
        raise ValidationFailed(f"You can refund up to ₹{refundable:,}.", fields={"amount": "Invalid amount"})
    captured = [p for p in booking.payments if p.kind == PaymentKind.charge and p.status == PaymentStatus.captured]
    source = next((p for p in reversed(captured) if p.amount >= amount), None)
    if source is None or not source.payment_id:
        raise AppError("No single captured payment covers this amount. Refund in parts.", code="REFUND_SPLIT_REQUIRED")
    result = await razorpay.refund(
        source.payment_id, amount, {"booking_ref": booking.booking_ref, "reason": reason[:200]}
    )
    refund = Payment(
        booking_id=booking.id,
        kind=PaymentKind.refund,
        order_id=source.order_id,
        refund_id=result["id"],
        amount=amount,
        status=PaymentStatus.refunded,
        raw_payload={"refund": result, "reason": reason},
        paid_at=utcnow(),
    )
    db.add(refund)
    booking.amount_refunded += amount
    if booking.amount_refunded >= booking.amount_paid:
        if booking.status in HOLDING:
            await cancel_booking(db, booking, reason)
        booking.status = BookingStatus.refunded
    return refund
