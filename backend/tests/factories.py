"""Small builders for test data (kept explicit instead of factory-boy: async SQLAlchemy friendly)."""

from __future__ import annotations

import itertools
from datetime import date, timedelta
from typing import Any

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models import (
    CancellationPolicy,
    Coupon,
    Departure,
    Destination,
    ItineraryDay,
    Package,
    PackageImage,
    PackageInclusion,
    Theme,
    User,
)
from app.models.enums import DiscountType, InclusionKind, Region, TourType, UserRole
from app.services.inventory import refresh_status
from app.utils.text import today_ist

_seq = itertools.count(1)
PASSWORD = "Str0ng-Passw0rd!"


async def make_destination(db: AsyncSession, **kw: Any) -> Destination:
    n = next(_seq)
    d = Destination(
        slug=kw.pop("slug", f"dest-{n}"),
        name=kw.pop("name", f"Destination {n}"),
        region=kw.pop("region", Region.india),
        area=kw.pop("area", "Somewhere"),
        image="https://images.unsplash.com/photo-1",
        **kw,
    )
    db.add(d)
    await db.flush()
    return d


async def make_theme(db: AsyncSession, slug: str = "family", name: str = "Family") -> Theme:
    t = Theme(slug=slug, name=name, icon="Users")
    db.add(t)
    await db.flush()
    return t


def make_departure(
    *,
    start: date | None = None,
    days: int = 6,
    seats: int = 20,
    booked: int = 0,
    twin: int = 20000,
    **kw: Any,
) -> Departure:
    start = start or today_ist() + timedelta(days=60)
    dep = Departure(
        start_date=start,
        end_date=start + timedelta(days=days - 1),
        total_seats=seats,
        booked_seats=booked,
        price_twin=twin,
        price_triple=round(twin * 0.94),
        price_single=round(twin * 1.38),
        price_child_with_bed=round(twin * 0.72),
        price_child_no_bed=round(twin * 0.6),
        price_infant=kw.pop("infant", 0),
        tags=kw.pop("tags", []),
        **kw,
    )
    refresh_status(dep)
    return dep


async def make_package(
    db: AsyncSession,
    *,
    destinations: list[Destination] | None = None,
    themes: list[Theme] | None = None,
    departures: list[Departure] | None = None,
    policy: CancellationPolicy | None = None,
    **kw: Any,
) -> Package:
    n = next(_seq)
    days = kw.pop("duration_days", 6)
    p = Package(
        slug=kw.pop("slug", f"tour-{n}"),
        code=kw.pop("code", f"HH-T{n:03d}"),
        title=kw.pop("title", f"Tour {n}"),
        summary=kw.pop("summary", "A lovely tour"),
        region=kw.pop("region", Region.india),
        tour_type=kw.pop("tour_type", TourType.private),
        duration_days=days,
        duration_nights=days - 1,
        route=kw.pop("route", ["Alpha", "Beta"]),
        start_city=kw.pop("start_city", "Alpha"),
        base_price=kw.pop("base_price", 20000),
        rating_avg=kw.pop("rating_avg", 4.5),
        rating_count=kw.pop("rating_count", 10),
        is_published=kw.pop("is_published", True),
        cover_image="https://images.unsplash.com/photo-cover",
        destinations=destinations or [],
        themes=themes or [],
        images=[PackageImage(url="https://images.unsplash.com/photo-cover", alt="cover", sort_order=0)],
        itinerary=[
            ItineraryDay(day_number=i + 1, title=f"Day {i + 1}", description="Sightseeing", meals=["B", "D"])
            for i in range(days)
        ],
        inclusions=[PackageInclusion(kind=InclusionKind.inclusion, text="Hotels", sort_order=0)],
        departures=departures if departures is not None else [make_departure(days=days)],
        cancellation_policy=policy,
        **kw,
    )
    db.add(p)
    await db.flush()
    return p


async def make_coupon(db: AsyncSession, code: str = "SAVE10", **kw: Any) -> Coupon:
    c = Coupon(
        code=code,
        discount_type=kw.pop("discount_type", DiscountType.percent),
        value=kw.pop("value", 10),
        **kw,
    )
    db.add(c)
    await db.flush()
    return c


async def make_user(db: AsyncSession, role: UserRole = UserRole.admin, email: str | None = None) -> User:
    n = next(_seq)
    u = User(
        name=f"{role.value.title()} {n}",
        email=email or f"{role.value}{n}@example.com",
        password_hash=hash_password(PASSWORD),
        role=role,
    )
    db.add(u)
    await db.flush()
    return u


async def login(client: httpx.AsyncClient, email: str, password: str = PASSWORD) -> dict[str, str]:
    res = await client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def admin_headers(client: httpx.AsyncClient, db: AsyncSession, role: UserRole = UserRole.admin) -> dict[str, str]:
    user = await make_user(db, role)
    await db.commit()
    return await login(client, user.email)
