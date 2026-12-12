"""Admin CRM (enquiries) and booking management."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.exceptions import AppError, NotFound, ValidationFailed
from app.core.security import decrypt_field
from app.models import Booking, Departure, Enquiry, EnquiryNote, Package, User
from app.models.base import model_to_dict
from app.models.enums import BookingStatus, EnquiryStatus, EnquiryType
from app.repositories.catalog import escape_like
from app.schemas.admin import (
    BookingDetail,
    BookingRow,
    BookingUpdate,
    EnquiryDetail,
    EnquiryNoteOut,
    EnquiryRow,
    EnquiryUpdate,
    PaymentAdminOut,
    TravellerAdminOut,
)
from app.schemas.common import Page
from app.services import bookings as booking_service
from app.services.admin_packages import csv_bytes
from app.services.audit import diff, record
from app.services.inventory import package_tags
from app.services.pricing import cancellation_refund
from app.utils.text import IST, today_ist, utcnow

# ---------- enquiries ----------


@dataclass
class EnquiryFilters:
    status: EnquiryStatus | None = None
    type: EnquiryType | None = None
    assigned_to: uuid.UUID | None = None
    unassigned: bool = False
    date_from: date | None = None
    date_to: date | None = None
    package_id: uuid.UUID | None = None
    q: str | None = None
    follow_up_due: bool = False
    sort: str = "newest"
    exclude_type: EnquiryType | None = None


def ist_start(d: date) -> datetime:
    return datetime.combine(d, time.min, tzinfo=IST)


def _enquiry_query(f: EnquiryFilters) -> Select[Enquiry]:
    stmt = select(Enquiry)
    stmt = stmt.where(Enquiry.status == f.status) if f.status else stmt.where(Enquiry.status != EnquiryStatus.spam)
    if f.type:
        stmt = stmt.where(Enquiry.type == f.type)
    if f.exclude_type:
        stmt = stmt.where(Enquiry.type != f.exclude_type)
    if f.assigned_to:
        stmt = stmt.where(Enquiry.assigned_to_id == f.assigned_to)
    if f.unassigned:
        stmt = stmt.where(Enquiry.assigned_to_id.is_(None))
    if f.date_from:
        stmt = stmt.where(Enquiry.created_at >= ist_start(f.date_from))
    if f.date_to:
        stmt = stmt.where(Enquiry.created_at < ist_start(f.date_to + timedelta(days=1)))
    if f.package_id:
        stmt = stmt.where(Enquiry.package_id == f.package_id)
    if f.follow_up_due:
        stmt = stmt.where(
            Enquiry.follow_up_at <= utcnow(),
            Enquiry.status.not_in((EnquiryStatus.won, EnquiryStatus.lost, EnquiryStatus.spam)),
        )
    if f.q:
        term = f.q.strip()
        like = f"%{escape_like(term)}%"
        digits = "".join(c for c in term if c.isdigit())
        conds: list[ColumnElement[bool]] = [
            Enquiry.name.ilike(like, escape="\\"),
            Enquiry.email.ilike(like, escape="\\"),
            Enquiry.reference_id.ilike(like, escape="\\"),
        ]
        if len(digits) >= 4:
            conds.append(Enquiry.phone.contains(digits[-10:]))
        stmt = stmt.where(or_(*conds))
    order = {
        "oldest": (Enquiry.created_at.asc(),),
        "follow_up": (Enquiry.follow_up_at.asc().nulls_last(), Enquiry.created_at.desc()),
    }.get(f.sort, (Enquiry.created_at.desc(),))
    return stmt.order_by(*order)


def _row(e: Enquiry) -> dict[str, Any]:
    return {
        "id": e.id,
        "reference_id": e.reference_id,
        "type": e.type,
        "status": e.status,
        "name": e.name,
        "phone": e.phone,
        "email": e.email,
        "package_title": e.package.title if e.package else None,
        "destination": e.destination or (", ".join(e.destinations) if e.destinations else None),
        "travel_month": e.travel_month,
        "travellers": e.travellers,
        "assigned_to_name": None,
        "follow_up_at": e.follow_up_at,
        "source_page": e.source_page,
        "utm_source": e.utm_source,
        "created_at": e.created_at,
    }


async def _user_names(db: AsyncSession, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    clean = {i for i in ids if i}
    if not clean:
        return {}
    return dict((await db.execute(select(User.id, User.name).where(User.id.in_(clean)))).all())


async def list_enquiries(db: AsyncSession, f: EnquiryFilters, page: int, size: int) -> Page[EnquiryRow]:
    stmt = _enquiry_query(f)
    total = await db.scalar(
        select(func.count()).select_from(stmt.with_only_columns(Enquiry.id).order_by(None).subquery())
    )
    rows = (
        await db.scalars(
            stmt.options(joinedload(Enquiry.package).load_only(Package.title, Package.slug))
            .limit(size)
            .offset((page - 1) * size)
        )
    ).all()
    names = await _user_names(db, {r.assigned_to_id for r in rows})
    items = [EnquiryRow(**{**_row(r), "assigned_to_name": names.get(r.assigned_to_id)}) for r in rows]  # type: ignore[arg-type]
    return Page[EnquiryRow].build(items, int(total or 0), page, size)


async def enquiry_detail(db: AsyncSession, enquiry_id: uuid.UUID) -> EnquiryDetail:
    stmt = (
        select(Enquiry)
        .where(Enquiry.id == enquiry_id)
        .options(joinedload(Enquiry.package).load_only(Package.title, Package.slug), selectinload(Enquiry.notes))
    )
    e = (await db.scalars(stmt)).first()
    if e is None:
        raise NotFound("Enquiry not found")
    names = await _user_names(db, {e.assigned_to_id, *(n.author_id for n in e.notes)})
    return EnquiryDetail(
        **{**_row(e), "assigned_to_name": names.get(e.assigned_to_id) if e.assigned_to_id else None},
        city=e.city,
        package_id=e.package_id,
        package_slug=e.package.slug if e.package else None,
        destinations=list(e.destinations or []),
        travel_date_from=e.travel_date_from,
        travel_date_to=e.travel_date_to,
        adults=e.adults,
        children=e.children,
        child_ages=list(e.child_ages or []),
        infants=e.infants,
        budget_per_person=e.budget_per_person,
        hotel_category=e.hotel_category,
        meal_preference=e.meal_preference,
        interests=list(e.interests or []),
        occasion=e.occasion,
        message=e.message,
        preferred_contact_time=e.preferred_contact_time,
        extra=dict(e.extra or {}),
        utm_medium=e.utm_medium,
        utm_campaign=e.utm_campaign,
        assigned_to_id=e.assigned_to_id,
        lost_reason=e.lost_reason,
        notes=[
            EnquiryNoteOut(
                id=n.id,
                body=n.body,
                author_name=names.get(n.author_id) if n.author_id else None,
                created_at=n.created_at,
            )
            for n in e.notes
        ],
        updated_at=e.updated_at,
    )


async def update_enquiry(
    db: AsyncSession, enquiry_id: uuid.UUID, data: EnquiryUpdate, user: User, ip: str | None
) -> EnquiryDetail:
    e = await db.get(Enquiry, enquiry_id)
    if e is None:
        raise NotFound("Enquiry not found")
    before = model_to_dict(e)
    values = data.model_dump(exclude_unset=True)
    if values.get("assigned_to_id"):
        assignee = await db.get(User, values["assigned_to_id"])
        if assignee is None or not assignee.is_active:
            raise ValidationFailed("Pick an active team member", fields={"assigned_to_id": "Unknown user"})
    if values.get("status") == EnquiryStatus.lost and not (values.get("lost_reason") or e.lost_reason):
        raise ValidationFailed("Add a reason when marking an enquiry lost", fields={"lost_reason": "Required"})
    for key, value in values.items():
        setattr(e, key, value)
    changes = diff(before, model_to_dict(e))
    if changes:
        await record(
            db,
            user=user,
            action="update",
            entity="enquiry",
            entity_id=e.id,
            summary=e.reference_id,
            changes=changes,
            ip=ip,
        )
        if "status" in changes:
            db.add(
                EnquiryNote(
                    enquiry_id=e.id,
                    author_id=user.id,
                    body=f"Status changed: {changes['status']['from']} → {changes['status']['to']}",
                )
            )
    await db.commit()
    db.expire_all()
    return await enquiry_detail(db, enquiry_id)


async def add_note(db: AsyncSession, enquiry_id: uuid.UUID, body: str, user: User) -> EnquiryNoteOut:
    if await db.get(Enquiry, enquiry_id) is None:
        raise NotFound("Enquiry not found")
    note = EnquiryNote(enquiry_id=enquiry_id, author_id=user.id, body=body.strip())
    db.add(note)
    await db.commit()
    await db.refresh(note)
    return EnquiryNoteOut(id=note.id, body=note.body, author_name=user.name, created_at=note.created_at)


async def export_enquiries(db: AsyncSession, f: EnquiryFilters) -> bytes:
    rows = (
        await db.scalars(_enquiry_query(f).options(joinedload(Enquiry.package).load_only(Package.title)).limit(20_000))
    ).all()
    names = await _user_names(db, {r.assigned_to_id for r in rows})
    header = [
        "Reference",
        "Created (IST)",
        "Type",
        "Status",
        "Name",
        "Phone",
        "Email",
        "City",
        "Tour",
        "Destination",
        "Month",
        "Travellers",
        "Message",
        "Assigned to",
        "Follow-up",
        "Source page",
        "UTM source",
        "UTM medium",
        "UTM campaign",
    ]
    data: list[list[object]] = [
        [
            r.reference_id,
            r.created_at.astimezone(IST).strftime("%Y-%m-%d %H:%M"),
            r.type.value,
            r.status.value,
            r.name,
            r.phone,
            r.email,
            r.city,
            r.package.title if r.package else "",
            r.destination or ", ".join(r.destinations or []),
            r.travel_month,
            r.travellers or "",
            r.message,
            names.get(r.assigned_to_id, "") if r.assigned_to_id else "",
            r.follow_up_at.astimezone(IST).strftime("%Y-%m-%d %H:%M") if r.follow_up_at else "",
            r.source_page,
            r.utm_source,
            r.utm_medium,
            r.utm_campaign,
        ]
        for r in rows
    ]
    return csv_bytes(header, data)


# ---------- bookings ----------


@dataclass
class BookingFilters:
    status: BookingStatus | None = None
    package_id: uuid.UUID | None = None
    departure_id: uuid.UUID | None = None
    needs_attention: bool | None = None
    date_from: date | None = None
    date_to: date | None = None
    q: str | None = None


def _booking_query(f: BookingFilters) -> Select[Booking]:
    stmt = select(Booking).join(Booking.departure)
    if f.status:
        stmt = stmt.where(Booking.status == f.status)
    if f.package_id:
        stmt = stmt.where(Booking.package_id == f.package_id)
    if f.departure_id:
        stmt = stmt.where(Booking.departure_id == f.departure_id)
    if f.needs_attention is not None:
        stmt = stmt.where(Booking.needs_attention.is_(f.needs_attention))
    if f.date_from:
        stmt = stmt.where(Booking.created_at >= ist_start(f.date_from))
    if f.date_to:
        stmt = stmt.where(Booking.created_at < ist_start(f.date_to + timedelta(days=1)))
    if f.q:
        like = f"%{escape_like(f.q.strip())}%"
        stmt = stmt.where(
            or_(
                Booking.booking_ref.ilike(like, escape="\\"),
                Booking.contact_name.ilike(like, escape="\\"),
                Booking.contact_email.ilike(like, escape="\\"),
                Booking.contact_phone.ilike(like, escape="\\"),
            )
        )
    return stmt


def _booking_row(b: Booking) -> dict[str, Any]:
    return {
        "id": b.id,
        "booking_ref": b.booking_ref,
        "status": b.status,
        "package_title": b.package.title,
        "start_date": b.departure.start_date,
        "contact_name": b.contact_name,
        "contact_phone": b.contact_phone,
        "travellers_count": b.seats_held + b.infants,
        "amount_total": b.amount_total,
        "amount_paid": b.amount_paid,
        "amount_due": b.amount_due,
        "needs_attention": b.needs_attention,
        "created_at": b.created_at,
    }


async def list_bookings(db: AsyncSession, f: BookingFilters, page: int, size: int) -> Page[BookingRow]:
    stmt = _booking_query(f)
    total = await db.scalar(select(func.count()).select_from(stmt.with_only_columns(Booking.id).subquery()))
    rows = (
        (
            await db.scalars(
                stmt.options(joinedload(Booking.package).load_only(Package.title), joinedload(Booking.departure))
                .order_by(Booking.created_at.desc())
                .limit(size)
                .offset((page - 1) * size)
            )
        )
        .unique()
        .all()
    )
    return Page[BookingRow].build([BookingRow(**_booking_row(b)) for b in rows], int(total or 0), page, size)


def _mask(value: str | None) -> str | None:
    if not value:
        return None
    return "•" * max(0, len(value) - 4) + value[-4:]


async def _load_booking(db: AsyncSession, booking_id: uuid.UUID) -> Booking:
    stmt = (
        select(Booking)
        .where(Booking.id == booking_id)
        .options(
            selectinload(Booking.package).selectinload(Package.cancellation_policy),
            selectinload(Booking.departure),
            selectinload(Booking.travellers),
            selectinload(Booking.payments),
            selectinload(Booking.coupon),
        )
    )
    b = (await db.scalars(stmt)).first()
    if b is None:
        raise NotFound("Booking not found")
    return b


async def booking_detail(db: AsyncSession, booking_id: uuid.UUID) -> BookingDetail:
    b = await _load_booking(db, booking_id)
    policy = b.package.cancellation_policy
    suggested = None
    if policy and b.amount_paid and b.status in booking_service.HOLDING:
        days = (b.departure.start_date - today_ist()).days
        suggested = cancellation_refund(policy.slabs, b.amount_paid - b.amount_refunded, days)
    return BookingDetail(
        **_booking_row(b),
        package_id=b.package_id,
        package_slug=b.package.slug,
        departure_id=b.departure_id,
        end_date=b.departure.end_date,
        contact_email=b.contact_email,
        room_sharing=b.room_sharing,
        adults=b.adults,
        children_with_bed=b.children_with_bed,
        children_no_bed=b.children_no_bed,
        infants=b.infants,
        price_breakup=b.price_breakup,
        amount_refunded=b.amount_refunded,
        payment_mode=b.payment_mode.value,
        hold_expires_at=b.hold_expires_at,
        coupon_code=b.coupon.code if b.coupon else None,
        notes=b.notes,
        travellers=[
            TravellerAdminOut(
                id=t.id,
                full_name=t.full_name,
                gender=t.gender,
                age=t.age,
                dob=t.dob,
                id_type=t.id_type,
                id_number_masked=_mask(decrypt_field(t.id_number_encrypted)),
                meal_preference=t.meal_preference,
            )
            for t in b.travellers
        ],
        payments=[PaymentAdminOut.model_validate(p) for p in b.payments],
        suggested_refund=suggested,
        updated_at=b.updated_at,
    )


ALLOWED_TRANSITIONS: dict[BookingStatus, set[str]] = {
    BookingStatus.pending_payment: {"cancelled"},
    BookingStatus.partially_paid: {"confirmed", "cancelled", "completed"},
    BookingStatus.confirmed: {"cancelled", "completed"},
    BookingStatus.completed: set(),
    BookingStatus.cancelled: set(),
    BookingStatus.refunded: set(),
}


async def update_booking(
    db: AsyncSession, booking_id: uuid.UUID, data: BookingUpdate, user: User, ip: str | None
) -> BookingDetail:
    b = await _load_booking(db, booking_id)
    await db.refresh(b, with_for_update=True)
    before = model_to_dict(b)
    if data.status and data.status != b.status.value:
        if data.status not in ALLOWED_TRANSITIONS[b.status]:
            raise AppError(
                f"A {b.status.value.replace('_', ' ')} booking cannot be marked {data.status}.",
                code="INVALID_TRANSITION",
            )
        if data.status == "cancelled":
            await booking_service.cancel_booking(db, b, data.cancel_reason)
        elif data.status == "confirmed":
            # Manual confirmation (e.g. balance received by bank transfer). Recorded in the audit log.
            b.status = BookingStatus.confirmed
        else:
            b.status = BookingStatus.completed
    if data.notes is not None:
        b.notes = data.notes
    if data.needs_attention is not None:
        b.needs_attention = data.needs_attention
    await record(
        db,
        user=user,
        action="update",
        entity="booking",
        entity_id=b.id,
        summary=b.booking_ref,
        changes=diff(before, model_to_dict(b)),
        ip=ip,
    )
    await db.commit()
    from app.services.content_events import content_changed

    await content_changed(package_tags(b.package.slug))
    db.expire_all()
    return await booking_detail(db, booking_id)


async def refund(
    db: AsyncSession, booking_id: uuid.UUID, amount: int, reason: str, user: User, ip: str | None
) -> BookingDetail:
    b = await _load_booking(db, booking_id)
    await db.refresh(b, with_for_update=True)
    payment = await booking_service.refund_booking(db, b, amount, reason)
    await record(
        db,
        user=user,
        action="refund",
        entity="booking",
        entity_id=b.id,
        summary=f"{b.booking_ref} ₹{amount:,}",
        changes={"amount": amount, "reason": reason, "refund_id": payment.refund_id},
        ip=ip,
    )
    await db.commit()
    from app.services.content_events import content_changed

    await content_changed(package_tags(b.package.slug))
    db.expire_all()
    return await booking_detail(db, booking_id)


async def departure_exists(db: AsyncSession, departure_id: uuid.UUID) -> bool:
    return await db.get(Departure, departure_id) is not None
