"""Booking slips: office and phone bookings, numbered from 800, with a PDF bill to print or send on WhatsApp."""

from __future__ import annotations

import secrets
import uuid
from typing import Any, Literal

from sqlalchemy import ColumnElement, Select, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.config import settings
from app.core.exceptions import NotFound, ValidationFailed
from app.models import BookingSlip, Package, User
from app.models.base import model_to_dict
from app.repositories.catalog import escape_like, site_settings
from app.schemas.admin import BookingSlipIn, BookingSlipOut, BookingSlipRow, SlipPassenger, SlipPayment
from app.schemas.common import Page
from app.services.audit import diff, record
from app.services.bill_pdf import Company, bill_pdf, booking_form_pdf

SlipDocument = Literal["bill", "booking-form"]


def bill_url(slip: BookingSlip, kind: SlipDocument = "bill") -> str:
    """Public link for the customer. The booking form shares the bill's unguessable token."""
    folder = "bills" if kind == "bill" else "booking-forms"
    return f"{settings.public_base_url.rstrip('/')}/api/v1/{folder}/{slip.share_token}.pdf"


def bill_filename(slip: BookingSlip, kind: SlipDocument = "bill") -> str:
    name = "".join(c if c.isalnum() else "-" for c in slip.customer_name).strip("-").lower() or "customer"
    return f"hanumant-holidays-{kind}-{slip.slip_no}-{name}.pdf"


def _row(s: BookingSlip) -> dict[str, Any]:
    return {
        "id": s.id,
        "slip_no": s.slip_no,
        "customer_name": s.customer_name,
        "mobile": s.mobile,
        "tour_name": s.tour_name,
        "booking_date": s.booking_date,
        "tour_date": s.tour_date,
        "adults": s.adults,
        "children": s.children,
        "amount_total": s.amount_total,
        "amount_paid": s.amount_paid,
        "amount_due": s.amount_due,
        "created_at": s.created_at,
    }


def _query(q: str | None) -> Select[BookingSlip]:
    stmt = select(BookingSlip)
    if q and q.strip():
        term = q.strip()
        like = f"%{escape_like(term)}%"
        digits = "".join(c for c in term if c.isdigit())
        conds: list[ColumnElement[bool]] = [
            BookingSlip.customer_name.ilike(like, escape="\\"),
            BookingSlip.tour_name.ilike(like, escape="\\"),
        ]
        if digits and len(digits) <= 6:
            conds.append(BookingSlip.slip_no == int(digits))
        if len(digits) >= 4:
            conds.append(BookingSlip.mobile.contains(digits[-10:]))
        stmt = stmt.where(or_(*conds))
    return stmt.order_by(BookingSlip.slip_no.desc())


async def list_slips(db: AsyncSession, q: str | None, page: int, size: int) -> Page[BookingSlipRow]:
    stmt = _query(q)
    total = await db.scalar(
        select(func.count()).select_from(stmt.with_only_columns(BookingSlip.id).order_by(None).subquery())
    )
    rows = (await db.scalars(stmt.limit(size).offset((page - 1) * size))).all()
    return Page[BookingSlipRow].build([BookingSlipRow(**_row(r)) for r in rows], int(total or 0), page, size)


async def next_slip_no(db: AsyncSession) -> int:
    """The number the next slip will get (without using it up)."""
    last, called = (await db.execute(text("SELECT last_value, is_called FROM booking_slip_no_seq"))).one()
    return int(last) + 1 if called else int(last)


async def _load(db: AsyncSession, slip_id: uuid.UUID) -> BookingSlip:
    slip = (
        await db.scalars(
            select(BookingSlip)
            .where(BookingSlip.id == slip_id)
            .options(joinedload(BookingSlip.package).load_only(Package.title))
        )
    ).first()
    if slip is None:
        raise NotFound("Booking slip not found")
    return slip


async def slip_detail(db: AsyncSession, slip_id: uuid.UUID) -> BookingSlipOut:
    s = await _load(db, slip_id)
    author = await db.scalar(select(User.name).where(User.id == s.created_by_id)) if s.created_by_id else None
    return BookingSlipOut(
        **_row(s),
        package_id=s.package_id,
        package_title=s.package.title if s.package else None,
        adult_price=s.adult_price,
        child_price=s.child_price,
        payments=[SlipPayment.model_validate(p) for p in s.payments or []],
        notes=s.notes,
        alt_mobile=s.alt_mobile,
        train_class=s.train_class,
        room_type=s.room_type,
        room_share_min=s.room_share_min,
        room_share_max=s.room_share_max,
        passengers=[SlipPassenger.model_validate(p) for p in s.passengers or []],
        bill_url=bill_url(s),
        booking_form_url=bill_url(s, "booking-form"),
        created_by_name=author,
        updated_at=s.updated_at,
    )


async def _apply(db: AsyncSession, slip: BookingSlip, data: BookingSlipIn) -> None:
    if data.package_id and await db.get(Package, data.package_id) is None:
        raise ValidationFailed("That package no longer exists", fields={"package_id": "Choose another package"})
    slip.package_id = data.package_id
    slip.tour_name = data.tour_name
    slip.customer_name = data.customer_name
    slip.mobile = data.mobile
    slip.booking_date = data.booking_date
    slip.tour_date = data.tour_date
    slip.adults = data.adults
    slip.children = data.children
    slip.adult_price = data.adult_price
    slip.child_price = data.child_price if data.children else 0
    slip.payments = [p.model_dump(mode="json") for p in data.payments]
    slip.amount_total = data.amount_total
    slip.amount_paid = data.amount_paid
    slip.notes = data.notes
    slip.alt_mobile = data.alt_mobile
    slip.train_class = data.train_class
    slip.room_type = data.room_type
    slip.room_share_min = data.room_share_min
    slip.room_share_max = data.room_share_max
    slip.passengers = [p.model_dump(mode="json") for p in data.passengers]


async def create_slip(db: AsyncSession, data: BookingSlipIn, user: User, ip: str | None) -> BookingSlipOut:
    slip = BookingSlip(share_token=secrets.token_urlsafe(24), created_by_id=user.id)
    await _apply(db, slip, data)
    db.add(slip)
    await db.flush()
    await db.refresh(slip, ["slip_no"])
    await record(
        db,
        user=user,
        action="create",
        entity="booking_slip",
        entity_id=slip.id,
        summary=f"Slip {slip.slip_no}: {slip.customer_name}, {slip.tour_name}",
        ip=ip,
    )
    await db.commit()
    return await slip_detail(db, slip.id)


async def update_slip(
    db: AsyncSession, slip_id: uuid.UUID, data: BookingSlipIn, user: User, ip: str | None
) -> BookingSlipOut:
    slip = await _load(db, slip_id)
    before = model_to_dict(slip, exclude={"share_token"})
    await _apply(db, slip, data)
    changes = diff(before, model_to_dict(slip, exclude={"share_token"}))
    if changes:
        await record(
            db,
            user=user,
            action="update",
            entity="booking_slip",
            entity_id=slip.id,
            summary=f"Slip {slip.slip_no}: {slip.customer_name}",
            changes=changes,
            ip=ip,
        )
    await db.commit()
    db.expire_all()
    return await slip_detail(db, slip_id)


async def delete_slip(db: AsyncSession, slip_id: uuid.UUID, user: User, ip: str | None) -> None:
    slip = await _load(db, slip_id)
    await record(
        db,
        user=user,
        action="delete",
        entity="booking_slip",
        entity_id=slip.id,
        summary=f"Slip {slip.slip_no}: {slip.customer_name}, {slip.tour_name}",
        ip=ip,
    )
    await db.delete(slip)
    await db.commit()


async def _company(db: AsyncSession) -> Company:
    row = await site_settings(db)
    return Company.from_settings(row.data if row else None, website=settings.frontend_url)


async def _render(db: AsyncSession, slip: BookingSlip, kind: SlipDocument) -> tuple[bytes, str]:
    render = bill_pdf if kind == "bill" else booking_form_pdf
    return render(slip, await _company(db)), bill_filename(slip, kind)


async def render_bill(db: AsyncSession, slip_id: uuid.UUID, kind: SlipDocument = "bill") -> tuple[bytes, str]:
    return await _render(db, await _load(db, slip_id), kind)


async def render_shared_bill(db: AsyncSession, token: str, kind: SlipDocument = "bill") -> tuple[bytes, str]:
    slip = (await db.scalars(select(BookingSlip).where(BookingSlip.share_token == token))).first()
    if slip is None:
        raise NotFound("This link is not valid")
    return await _render(db, slip, kind)
