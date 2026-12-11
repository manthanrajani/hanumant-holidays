"""Admin package management: nested save, duplicate, publish, reorder, departures, manifest."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import Conflict, NotFound, ValidationFailed
from app.core.security import decrypt_field
from app.models import (
    Booking,
    CancellationPolicy,
    Departure,
    Destination,
    ItineraryDay,
    Package,
    PackageFaq,
    PackageHotel,
    PackageImage,
    PackageInclusion,
    Theme,
    User,
)
from app.models.base import model_to_dict
from app.models.enums import BookingStatus, DepartureStatus, InclusionKind
from app.repositories.catalog import BOOKABLE, escape_like
from app.schemas.admin import (
    DepartureAdminOut,
    DepartureIn,
    DepartureUpdate,
    FaqIn,
    HotelIn,
    ImageAdminOut,
    ItineraryDayAdminOut,
    PackageAdminOut,
    PackageAdminRow,
    PackageIn,
)
from app.schemas.common import Page
from app.services.audit import diff, record
from app.services.content_events import content_changed
from app.services.inventory import package_tags, refresh_status
from app.utils.text import sanitize_html, slugify, today_ist, utcnow

SCALARS = [
    "code",
    "title",
    "summary",
    "description",
    "region",
    "tour_type",
    "duration_days",
    "duration_nights",
    "route",
    "start_city",
    "end_city",
    "highlights",
    "includes_flights",
    "includes_hotel",
    "includes_meals",
    "includes_transfers",
    "includes_sightseeing",
    "meal_plan",
    "base_price",
    "original_price",
    "price_unit",
    "rating_avg",
    "rating_count",
    "is_featured",
    "is_bestseller",
    "is_featured_of_month",
    "is_published",
    "sort_order",
    "cancellation_policy_id",
    "seo_title",
    "seo_description",
    "og_image_url",
]

HOLDING = (BookingStatus.pending_payment, BookingStatus.partially_paid, BookingStatus.confirmed)


def _full_query() -> Any:
    return (
        select(Package)
        .where(Package.deleted_at.is_(None))
        .options(
            selectinload(Package.destinations).load_only(Destination.id),
            selectinload(Package.themes).load_only(Theme.id),
            selectinload(Package.images),
            selectinload(Package.itinerary),
            selectinload(Package.inclusions),
            selectinload(Package.hotels),
            selectinload(Package.faqs),
        )
    )


async def load_full(db: AsyncSession, package_id: uuid.UUID) -> Package:
    pkg = (await db.scalars(_full_query().where(Package.id == package_id))).first()
    if pkg is None:
        raise NotFound("Package not found")
    found: Package = pkg
    return found


def to_admin_out(p: Package) -> PackageAdminOut:
    data: dict[str, Any] = {k: getattr(p, k) for k in SCALARS}
    return PackageAdminOut(
        **data,
        id=p.id,
        slug=p.slug,
        cover_image=p.cover_image,
        created_at=p.created_at,
        updated_at=p.updated_at,
        destination_ids=[d.id for d in p.destinations],
        theme_ids=[t.id for t in p.themes],
        images=[ImageAdminOut.model_validate(i) for i in p.images],
        itinerary=[ItineraryDayAdminOut.model_validate(d) for d in p.itinerary],
        inclusions=[i.text for i in p.inclusions if i.kind == InclusionKind.inclusion],
        exclusions=[i.text for i in p.inclusions if i.kind == InclusionKind.exclusion],
        hotels=[HotelIn.model_validate(h) for h in p.hotels],
        faqs=[FaqIn.model_validate(f) for f in p.faqs],
    )


def _snapshot(p: Package) -> dict[str, Any]:
    snap = model_to_dict(p, exclude={"search_vector", "created_at", "updated_at"})
    snap["destination_ids"] = sorted(str(d.id) for d in p.destinations)
    snap["theme_ids"] = sorted(str(t.id) for t in p.themes)
    snap["images"] = [i.url for i in p.images]
    snap["itinerary_days"] = len(p.itinerary)
    snap["inclusions"] = [i.text for i in p.inclusions]
    snap["hotels"] = [f"{h.city}:{h.hotel_name}" for h in p.hotels]
    snap["faqs"] = [f.question for f in p.faqs]
    return snap


async def _resolve(db: AsyncSession, model: type[Any], ids: list[uuid.UUID], label: str) -> list[Any]:
    if not ids:
        return []
    rows = {r.id: r for r in (await db.scalars(select(model).where(model.id.in_(ids)))).all()}
    missing = [str(i) for i in ids if i not in rows]
    if missing:
        raise ValidationFailed(f"Unknown {label}: {', '.join(missing)}", fields={f"{label}_ids": "Unknown id"})
    return [rows[i] for i in ids]


async def _apply(db: AsyncSession, pkg: Package, data: PackageIn) -> None:
    for key in SCALARS:
        setattr(pkg, key, getattr(data, key))
    pkg.description = sanitize_html(data.description) or ""
    if data.cancellation_policy_id and await db.get(CancellationPolicy, data.cancellation_policy_id) is None:
        raise ValidationFailed("Unknown cancellation policy", fields={"cancellation_policy_id": "Unknown id"})
    pkg.destinations = await _resolve(db, Destination, data.destination_ids, "destination")
    pkg.themes = await _resolve(db, Theme, data.theme_ids, "theme")
    pkg.images = [PackageImage(**i.model_dump(), sort_order=n) for n, i in enumerate(data.images)]
    pkg.cover_image = data.images[0].url if data.images else ""
    pkg.itinerary = [ItineraryDay(**d.model_dump(), day_number=n + 1) for n, d in enumerate(data.itinerary)]
    pkg.inclusions = [
        PackageInclusion(kind=InclusionKind.inclusion, text=t, sort_order=n) for n, t in enumerate(data.inclusions)
    ] + [PackageInclusion(kind=InclusionKind.exclusion, text=t, sort_order=n) for n, t in enumerate(data.exclusions)]
    pkg.hotels = [PackageHotel(**h.model_dump(), sort_order=n) for n, h in enumerate(data.hotels)]
    pkg.faqs = [PackageFaq(**f.model_dump(), sort_order=n) for n, f in enumerate(data.faqs)]


async def _unique_slug(db: AsyncSession, base: str, exclude: uuid.UUID | None = None) -> str:
    slug, n = base, 2
    while True:
        stmt = select(Package.id).where(Package.slug == slug)
        if exclude:
            stmt = stmt.where(Package.id != exclude)
        if await db.scalar(stmt) is None:
            return slug
        slug, n = f"{base}-{n}", n + 1


async def _commit(db: AsyncSession, flush_only: bool = False) -> None:
    try:
        await (db.flush() if flush_only else db.commit())
    except IntegrityError as exc:
        await db.rollback()
        msg = (
            "A package with this code already exists."
            if "(code)" in str(exc.orig)
            else "This package conflicts with existing data."
        )
        raise Conflict(msg) from exc


async def list_packages(
    db: AsyncSession, *, q: str | None, region: str | None, published: bool | None, page: int, size: int
) -> Page[PackageAdminRow]:
    stmt = select(Package).where(Package.deleted_at.is_(None))
    if q:
        like = f"%{escape_like(q.strip())}%"
        stmt = stmt.where(
            or_(
                Package.title.ilike(like, escape="\\"),
                Package.code.ilike(like, escape="\\"),
                Package.slug.ilike(like, escape="\\"),
            )
        )
    if region:
        stmt = stmt.where(Package.region == region)
    if published is not None:
        stmt = stmt.where(Package.is_published.is_(published))
    total = await db.scalar(select(func.count()).select_from(stmt.with_only_columns(Package.id).subquery()))
    pkgs = (await db.scalars(stmt.order_by(Package.updated_at.desc()).limit(size).offset((page - 1) * size))).all()

    ids = [p.id for p in pkgs]
    stats = {}
    if ids:
        rows = await db.execute(
            select(Departure.package_id, func.count(), func.min(Departure.start_date))
            .where(Departure.package_id.in_(ids), Departure.start_date >= today_ist(), Departure.status.in_(BOOKABLE))
            .group_by(Departure.package_id)
        )
        stats = {pid: (n, first) for pid, n, first in rows.all()}
    items = [
        PackageAdminRow(
            id=p.id,
            slug=p.slug,
            code=p.code,
            title=p.title,
            region=p.region,
            tour_type=p.tour_type,
            duration_days=p.duration_days,
            base_price=p.base_price,
            cover_image=p.cover_image,
            is_published=p.is_published,
            is_bestseller=p.is_bestseller,
            upcoming_departures=stats.get(p.id, (0, None))[0],
            next_departure=stats.get(p.id, (0, None))[1],
            updated_at=p.updated_at,
        )
        for p in pkgs
    ]
    return Page[PackageAdminRow].build(items, int(total or 0), page, size)


async def create_package(db: AsyncSession, data: PackageIn, user: User, ip: str | None) -> PackageAdminOut:
    pkg = Package(slug=await _unique_slug(db, data.slug or slugify(data.title)))
    await _apply(db, pkg, data)
    db.add(pkg)
    await _commit(db, flush_only=True)
    await record(db, user=user, action="create", entity="package", entity_id=pkg.id, summary=pkg.title, ip=ip)
    await _commit(db)
    await content_changed([*package_tags(pkg.slug), "destinations"])
    return to_admin_out(await load_full(db, pkg.id))


async def update_package(
    db: AsyncSession, package_id: uuid.UUID, data: PackageIn, user: User, ip: str | None
) -> PackageAdminOut:
    pkg = await load_full(db, package_id)
    before = _snapshot(pkg)
    old_slug = pkg.slug
    if data.slug and data.slug != pkg.slug:
        pkg.slug = await _unique_slug(db, data.slug, exclude=pkg.id)
    await _apply(db, pkg, data)
    await _commit(db, flush_only=True)
    changes = diff(before, _snapshot(pkg))
    if changes:
        await record(
            db,
            user=user,
            action="update",
            entity="package",
            entity_id=pkg.id,
            summary=pkg.title,
            changes=changes,
            ip=ip,
        )
    await _commit(db)
    await content_changed(package_tags(old_slug) + package_tags(pkg.slug) + ["destinations"])
    package_id = pkg.id
    db.expire_all()
    return to_admin_out(await load_full(db, package_id))


async def delete_package(db: AsyncSession, package_id: uuid.UUID, user: User, ip: str | None) -> None:
    pkg = await load_full(db, package_id)
    active = await db.scalar(
        select(func.count()).select_from(Booking).where(Booking.package_id == pkg.id, Booking.status.in_(HOLDING))
    )
    if active:
        raise Conflict(f"This package has {active} active booking(s). Unpublish it instead.")
    old_slug = pkg.slug
    pkg.deleted_at = utcnow()
    pkg.is_published = False
    pkg.slug = f"{pkg.slug}--deleted-{uuid.uuid4().hex[:6]}"[:120]
    pkg.code = f"{pkg.code}-DEL{uuid.uuid4().hex[:3].upper()}"[:24]
    await record(db, user=user, action="delete", entity="package", entity_id=pkg.id, summary=pkg.title, ip=ip)
    await db.commit()
    await content_changed([*package_tags(old_slug), "destinations"])


async def set_published(
    db: AsyncSession, package_id: uuid.UUID, published: bool, user: User, ip: str | None
) -> PackageAdminOut:
    pkg = await load_full(db, package_id)
    if published and not pkg.images:
        raise ValidationFailed("Add at least one image before publishing", fields={"images": "Required"})
    pkg.is_published = published
    await record(
        db,
        user=user,
        action="publish" if published else "unpublish",
        entity="package",
        entity_id=pkg.id,
        summary=pkg.title,
        ip=ip,
    )
    await db.commit()
    await content_changed([*package_tags(pkg.slug), "destinations"])
    package_id = pkg.id
    db.expire_all()
    return to_admin_out(await load_full(db, package_id))


async def duplicate_package(db: AsyncSession, package_id: uuid.UUID, user: User, ip: str | None) -> PackageAdminOut:
    src = await load_full(db, package_id)
    out = to_admin_out(src)
    data = PackageIn.model_validate(
        {
            **out.model_dump(exclude={"id", "slug", "cover_image", "created_at", "updated_at"}),
            "title": f"{src.title} (copy)",
            "is_published": False,
            "is_featured_of_month": False,
            "code": f"{src.code}-C{uuid.uuid4().hex[:3].upper()}"[:24],
        }
    )
    return await create_package(db, data, user, ip)


async def reorder(
    db: AsyncSession, package_id: uuid.UUID, ids: list[uuid.UUID], what: str, user: User, ip: str | None
) -> PackageAdminOut:
    pkg = await load_full(db, package_id)
    items: list[Any] = list(pkg.images if what == "images" else pkg.itinerary)
    by_id = {i.id: i for i in items}
    if set(ids) != set(by_id) or len(ids) != len(items):
        raise ValidationFailed(f"Send every {what} id exactly once", fields={"ids": "Must match existing items"})
    if what == "itinerary":
        # Two passes avoid transient duplicates if a unique index is ever added on day_number.
        for n, item_id in enumerate(ids):
            by_id[item_id].day_number = 1000 + n
        await db.flush()
        for n, item_id in enumerate(ids):
            by_id[item_id].day_number = n + 1
    else:
        for n, item_id in enumerate(ids):
            by_id[item_id].sort_order = n
        pkg.cover_image = by_id[ids[0]].url
    await record(db, user=user, action=f"reorder_{what}", entity="package", entity_id=pkg.id, ip=ip)
    await db.commit()
    await content_changed(package_tags(pkg.slug))
    package_id = pkg.id
    db.expire_all()
    return to_admin_out(await load_full(db, package_id))


# ---------- departures ----------


def departure_admin_out(d: Departure) -> DepartureAdminOut:
    return DepartureAdminOut.model_validate({**model_to_dict(d), "seats_left": d.seats_left})


async def list_departures(db: AsyncSession, package_id: uuid.UUID, include_past: bool) -> list[DepartureAdminOut]:
    stmt = select(Departure).where(Departure.package_id == package_id)
    if not include_past:
        stmt = stmt.where(Departure.start_date >= today_ist())
    return [departure_admin_out(d) for d in (await db.scalars(stmt.order_by(Departure.start_date))).all()]


async def create_departure(
    db: AsyncSession, package_id: uuid.UUID, data: DepartureIn, user: User, ip: str | None
) -> DepartureAdminOut:
    pkg = await db.get(Package, package_id)
    if pkg is None or pkg.deleted_at is not None:
        raise NotFound("Package not found")
    end = data.end_date or data.start_date + timedelta(days=pkg.duration_days - 1)
    if end < data.start_date:
        raise ValidationFailed("End date must be on or after the start date", fields={"end_date": "Invalid"})
    dep = Departure(
        package_id=pkg.id,
        end_date=end,
        status=DepartureStatus.closed if data.closed else DepartureStatus.open,
        **data.model_dump(exclude={"end_date", "closed"}),
    )
    refresh_status(dep)
    db.add(dep)
    await db.flush()
    await record(
        db,
        user=user,
        action="create",
        entity="departure",
        entity_id=dep.id,
        summary=f"{pkg.code} {dep.start_date}",
        ip=ip,
    )
    await db.commit()
    await db.refresh(dep)
    await content_changed(package_tags(pkg.slug))
    return departure_admin_out(dep)


async def update_departure(
    db: AsyncSession, departure_id: uuid.UUID, data: DepartureUpdate, user: User, ip: str | None
) -> DepartureAdminOut:
    dep = await db.get(Departure, departure_id, with_for_update=True, populate_existing=True)
    if dep is None:
        raise NotFound("Departure not found")
    before = model_to_dict(dep)
    values = data.model_dump(exclude_unset=True)
    closed = values.pop("closed", None)
    if "total_seats" in values and values["total_seats"] < dep.booked_seats:
        raise ValidationFailed(
            f"{dep.booked_seats} seats are already booked or held", fields={"total_seats": "Below booked seats"}
        )
    for key, value in values.items():
        setattr(dep, key, value)
    if dep.end_date < dep.start_date:
        raise ValidationFailed("End date must be on or after the start date", fields={"end_date": "Invalid"})
    if closed is True:
        dep.status = DepartureStatus.closed
    elif closed is False and dep.status == DepartureStatus.closed:
        dep.status = DepartureStatus.open
    refresh_status(dep)
    await record(
        db,
        user=user,
        action="update",
        entity="departure",
        entity_id=dep.id,
        changes=diff(before, model_to_dict(dep)),
        ip=ip,
    )
    await db.commit()
    await db.refresh(dep)
    slug = await db.scalar(select(Package.slug).where(Package.id == dep.package_id))
    await content_changed(package_tags(slug or ""))
    return departure_admin_out(dep)


async def delete_departure(db: AsyncSession, departure_id: uuid.UUID, user: User, ip: str | None) -> None:
    dep = await db.get(Departure, departure_id)
    if dep is None:
        raise NotFound("Departure not found")
    bookings = await db.scalar(select(func.count()).select_from(Booking).where(Booking.departure_id == dep.id))
    if bookings:
        raise Conflict("This departure has bookings. Close it instead of deleting it.")
    slug = await db.scalar(select(Package.slug).where(Package.id == dep.package_id))
    await db.delete(dep)
    await record(db, user=user, action="delete", entity="departure", entity_id=departure_id, ip=ip)
    await db.commit()
    await content_changed(package_tags(slug or ""))


def _csv_safe(value: object) -> str:
    """Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell)."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def csv_bytes(header: list[str], rows: list[list[object]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    for row in rows:
        writer.writerow([_csv_safe(v) for v in row])
    return ("﻿" + buf.getvalue()).encode()  # BOM so Excel opens UTF-8 correctly


async def manifest_csv(db: AsyncSession, departure_id: uuid.UUID, include_ids: bool) -> tuple[str, bytes]:
    dep = await db.get(Departure, departure_id)
    if dep is None:
        raise NotFound("Departure not found")
    pkg = await db.get(Package, dep.package_id)
    stmt = (
        select(Booking)
        .where(
            Booking.departure_id == dep.id, Booking.status.in_((BookingStatus.confirmed, BookingStatus.partially_paid))
        )
        .options(selectinload(Booking.travellers))
        .order_by(Booking.created_at)
    )
    rows: list[list[object]] = []
    for b in (await db.scalars(stmt)).all():
        travellers = b.travellers or []
        if not travellers:
            rows.append(
                [
                    b.booking_ref,
                    b.contact_name,
                    "",
                    "",
                    "",
                    "",
                    "",
                    b.contact_phone,
                    b.room_sharing.value,
                    b.status.value,
                    b.amount_due,
                ]
            )
        for t in travellers:
            id_number = decrypt_field(t.id_number_encrypted) if include_ids else None
            rows.append(
                [
                    b.booking_ref,
                    t.full_name,
                    t.gender,
                    t.age,
                    t.id_type,
                    id_number if include_ids else "(admin only)",
                    t.meal_preference,
                    b.contact_phone,
                    b.room_sharing.value,
                    b.status.value,
                    b.amount_due,
                ]
            )
    header = [
        "Booking",
        "Traveller",
        "Gender",
        "Age",
        "ID type",
        "ID number",
        "Meal",
        "Contact phone",
        "Sharing",
        "Status",
        "Balance due",
    ]
    code = pkg.code if pkg else "departure"
    return f"manifest-{code}-{dep.start_date}.csv", csv_bytes(header, rows)
