"""Seat inventory: departure status and expiry of unpaid seat holds."""

from __future__ import annotations

import math

import structlog
from sqlalchemy import select

from app.core.cache import invalidate
from app.core.config import settings
from app.core.database import SessionFactory
from app.models import Booking, Departure, Package
from app.models.enums import BookingStatus, DepartureStatus
from app.utils.text import utcnow

log = structlog.get_logger(__name__)


def refresh_status(dep: Departure) -> None:
    """open → filling_fast (≤ 20% left) → sold_out (0 left). `closed` is set by staff and kept."""
    if dep.status == DepartureStatus.closed:
        return
    dep.booked_seats = dep.booked_seats or 0  # unset until flush on new rows
    left = dep.total_seats - dep.booked_seats
    threshold = max(1, math.ceil(dep.total_seats * settings.filling_fast_ratio))
    if left <= 0:
        dep.status = DepartureStatus.sold_out
    elif left <= threshold:
        dep.status = DepartureStatus.filling_fast
    else:
        dep.status = DepartureStatus.open


def release_seats(dep: Departure, seats: int) -> None:
    dep.booked_seats = max(0, dep.booked_seats - seats)
    refresh_status(dep)


def package_tags(slug: str) -> list[str]:
    return ["packages", f"package:{slug}", "group-departures"]


async def release_expired_holds(batch: int = 100) -> int:
    """Cancel unpaid bookings whose 15-minute hold has expired and return their seats."""
    released = 0
    slugs: set[str] = set()
    async with SessionFactory() as db:
        stmt = (
            select(Booking)
            .where(Booking.status == BookingStatus.pending_payment, Booking.hold_expires_at < utcnow())
            .order_by(Booking.hold_expires_at)
            .limit(batch)
            .with_for_update(skip_locked=True)
        )
        for booking in (await db.scalars(stmt)).all():
            dep = await db.get(Departure, booking.departure_id, with_for_update=True, populate_existing=True)
            if dep is not None:
                release_seats(dep, booking.seats_held)
            booking.status = BookingStatus.cancelled
            booking.hold_expires_at = None
            booking.notes = ((booking.notes or "") + "\nSeat hold expired without payment.").strip()
            slug = await db.scalar(select(Package.slug).where(Package.id == booking.package_id))
            if slug:
                slugs.add(slug)
            released += 1
        await db.commit()
    if released:
        log.info("holds_released", count=released)
        await invalidate([t for s in slugs for t in package_tags(s)])
    return released
