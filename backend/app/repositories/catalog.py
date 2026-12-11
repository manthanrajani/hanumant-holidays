"""Read queries for the public catalogue. No business logic, no HTTP."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import date

from sqlalchemy import ColumnElement, Select, case, exists, func, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager, joinedload, load_only, selectinload

from app.models import (
    Banner,
    BlogPost,
    Departure,
    Destination,
    Faq,
    Package,
    SiteSettings,
    Testimonial,
    Theme,
    package_destinations,
    package_themes,
)
from app.models.enums import DepartureStatus, MealPlan, Region, TourType
from app.utils.text import today_ist, utcnow

BOOKABLE = (DepartureStatus.open, DepartureStatus.filling_fast)
DURATION_BUCKETS = {"1-5": (1, 5), "6-8": (6, 8), "9-12": (9, 12), "13+": (13, 99)}

CARD_COLUMNS = (
    Package.id,
    Package.slug,
    Package.code,
    Package.title,
    Package.region,
    Package.tour_type,
    Package.duration_days,
    Package.duration_nights,
    Package.route,
    Package.includes_flights,
    Package.includes_hotel,
    Package.includes_meals,
    Package.includes_transfers,
    Package.includes_sightseeing,
    Package.base_price,
    Package.original_price,
    Package.price_unit,
    Package.rating_avg,
    Package.rating_count,
    Package.is_bestseller,
    Package.is_featured_of_month,
    Package.meal_plan,
    Package.cover_image,
    Package.sort_order,
)

popularity = Package.rating_count * Package.rating_avg + case((Package.is_bestseller, 400), else_=0)


def escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def published_packages() -> Select[Package]:
    return select(Package).where(Package.is_published.is_(True), Package.deleted_at.is_(None))


def as_cards(stmt: Select[Package]) -> Select[Package]:
    return stmt.options(load_only(*CARD_COLUMNS), selectinload(Package.themes).load_only(Theme.slug, Theme.sort_order))


@dataclass
class PackageQuery:
    q: str | None = None
    destination: str | None = None
    region: Region | None = None
    theme: str | None = None
    tour_type: TourType | None = None
    duration: str | None = None
    min_days: int | None = None
    max_days: int | None = None
    min_price: int | None = None
    max_price: int | None = None
    month: str | None = None
    meal_plan: MealPlan | None = None
    sort: str = "recommended"
    page: int = 1
    page_size: int = 12


def _month_bounds(month: str) -> tuple[date, date]:
    year, mon = int(month[:4]), int(month[5:7])
    start = date(year, mon, 1)
    end = date(year + (mon == 12), 1 if mon == 12 else mon + 1, 1)
    return start, end


def _apply_filters(stmt: Select[Package], f: PackageQuery) -> Select[Package]:
    if f.q:
        term = f.q.strip()[:80]
        like = f"%{escape_like(term)}%"
        stmt = stmt.where(
            or_(
                Package.search_vector.op("@@")(func.websearch_to_tsquery("simple", term)),
                Package.title.ilike(like, escape="\\"),
                func.array_to_string(Package.route, " ").ilike(like, escape="\\"),
                func.word_similarity(term, Package.title) > 0.5,
                Package.destinations.any(func.word_similarity(term, Destination.name) > 0.5),
                Package.destinations.any(
                    or_(Destination.name.ilike(like, escape="\\"), Destination.slug == term.lower())
                ),
            )
        )
    if f.destination:
        stmt = stmt.where(Package.destinations.any(Destination.slug == f.destination))
    if f.region:
        stmt = stmt.where(Package.region == f.region)
    if f.theme:
        stmt = stmt.where(Package.themes.any(Theme.slug == f.theme))
    if f.tour_type:
        stmt = stmt.where(Package.tour_type == f.tour_type)
    if f.meal_plan:
        stmt = stmt.where(Package.meal_plan == f.meal_plan)
    min_days, max_days = f.min_days, f.max_days
    if f.duration in DURATION_BUCKETS:
        min_days, max_days = DURATION_BUCKETS[f.duration]
    if min_days:
        stmt = stmt.where(Package.duration_days >= min_days)
    if max_days:
        stmt = stmt.where(Package.duration_days <= max_days)
    if f.min_price:
        stmt = stmt.where(Package.base_price >= f.min_price)
    if f.max_price:
        stmt = stmt.where(Package.base_price <= f.max_price)
    if f.month:
        start, end = _month_bounds(f.month)
        stmt = stmt.where(
            exists().where(
                Departure.package_id == Package.id,
                Departure.start_date >= max(start, today_ist()),
                Departure.start_date < end,
                Departure.status.in_(BOOKABLE),
            )
        )
    return stmt


def _apply_sort(stmt: Select[Package], sort: str) -> Select[Package]:
    match sort:
        case "price_asc":
            return stmt.order_by(Package.base_price.asc(), Package.slug)
        case "price_desc":
            return stmt.order_by(Package.base_price.desc(), Package.slug)
        case "duration":
            return stmt.order_by(Package.duration_days.asc(), Package.base_price.asc())
        case "rating":
            return stmt.order_by(Package.rating_avg.desc(), Package.rating_count.desc())
        case "newest":
            return stmt.order_by(Package.created_at.desc())
        case "popular":
            return stmt.order_by(popularity.desc(), Package.sort_order, Package.slug)
        case _:  # recommended: the order set in the admin (sort_order), then popularity
            return stmt.order_by(Package.sort_order, popularity.desc(), Package.slug)


async def list_packages(db: AsyncSession, f: PackageQuery) -> tuple[list[Package], int]:
    base = _apply_filters(published_packages(), f)
    total = await db.scalar(select(func.count()).select_from(base.with_only_columns(Package.id).subquery()))
    stmt = as_cards(_apply_sort(base, f.sort)).limit(f.page_size).offset((f.page - 1) * f.page_size)
    items = list((await db.scalars(stmt)).all())
    return items, int(total or 0)


async def top_packages(
    db: AsyncSession, *, limit: int, where: list[ColumnElement[bool]] | None = None
) -> list[Package]:
    stmt = as_cards(published_packages().where(*(where or [])).order_by(popularity.desc(), Package.slug)).limit(limit)
    return list((await db.scalars(stmt)).all())


async def next_departures(db: AsyncSession, package_ids: list[uuid.UUID]) -> dict[uuid.UUID, Departure]:
    if not package_ids:
        return {}
    stmt = (
        select(Departure)
        .where(
            Departure.package_id.in_(package_ids),
            Departure.start_date >= today_ist(),
            Departure.status.in_(BOOKABLE),
        )
        .ext(distinct_on(Departure.package_id))
        .order_by(Departure.package_id, Departure.start_date)
    )
    return {d.package_id: d for d in (await db.scalars(stmt)).all()}


async def get_package_detail(db: AsyncSession, slug: str) -> Package | None:
    stmt = (
        published_packages()
        .where(Package.slug == slug)
        .options(
            selectinload(Package.destinations).load_only(Destination.slug, Destination.name),
            selectinload(Package.themes),
            selectinload(Package.images),
            selectinload(Package.itinerary),
            selectinload(Package.inclusions),
            selectinload(Package.hotels),
            selectinload(Package.faqs),
            joinedload(Package.cancellation_policy),
        )
    )
    return (await db.scalars(stmt)).first()


async def get_package_light(db: AsyncSession, slug: str) -> Package | None:
    stmt = (
        published_packages()
        .where(Package.slug == slug)
        .options(
            selectinload(Package.destinations).load_only(Destination.id, Destination.slug),
            selectinload(Package.themes).load_only(Theme.id, Theme.slug),
        )
    )
    return (await db.scalars(stmt)).first()


async def upcoming_departures(db: AsyncSession, package_id: uuid.UUID) -> list[Departure]:
    stmt = (
        select(Departure)
        .where(
            Departure.package_id == package_id,
            Departure.start_date >= today_ist(),
            Departure.status != DepartureStatus.closed,
        )
        .order_by(Departure.start_date)
    )
    return list((await db.scalars(stmt)).all())


async def similar_candidates(db: AsyncSession, package: Package) -> list[Package]:
    stmt = as_cards(published_packages().where(Package.id != package.id)).options(
        selectinload(Package.destinations).load_only(Destination.id, Destination.slug)
    )
    return list((await db.scalars(stmt)).all())


async def all_published_slugs(db: AsyncSession) -> list[str]:
    return list((await db.scalars(published_packages().with_only_columns(Package.slug).order_by(Package.slug))).all())


# ---------- destinations ----------


def _published_destinations() -> Select[Destination]:
    return select(Destination).where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))


def _destination_stats() -> Select[tuple[uuid.UUID, int, int | None]]:
    return (
        select(
            package_destinations.c.destination_id,
            func.count(Package.id).label("package_count"),
            func.min(Package.base_price).label("from_price"),
        )
        .join(Package, Package.id == package_destinations.c.package_id)
        .where(Package.is_published.is_(True), Package.deleted_at.is_(None))
        .group_by(package_destinations.c.destination_id)
    )


async def list_destinations(
    db: AsyncSession, region: Region | None, featured: bool | None
) -> list[tuple[Destination, int, int | None]]:
    stats = _destination_stats().subquery()
    stmt = (
        select(Destination, func.coalesce(stats.c.package_count, 0), stats.c.from_price)
        .outerjoin(stats, stats.c.destination_id == Destination.id)
        .where(Destination.is_published.is_(True), Destination.deleted_at.is_(None))
        .order_by(Destination.sort_order, Destination.name)
    )
    if region:
        stmt = stmt.where(Destination.region == region)
    if featured is not None:
        stmt = stmt.where(Destination.is_featured.is_(featured))
    rows = (await db.execute(stmt)).all()
    return [(d, int(c), p) for d, c, p in rows]


async def get_destination(db: AsyncSession, slug: str) -> Destination | None:
    return (await db.scalars(_published_destinations().where(Destination.slug == slug))).first()


async def packages_for_destination(db: AsyncSession, destination_id: uuid.UUID) -> list[Package]:
    stmt = as_cards(
        published_packages()
        .where(Package.destinations.any(Destination.id == destination_id))
        .order_by(popularity.desc(), Package.slug)
    )
    return list((await db.scalars(stmt)).all())


# ---------- themes, group departures, search ----------


async def list_themes(db: AsyncSession) -> list[tuple[Theme, int]]:
    counts = (
        select(package_themes.c.theme_id, func.count().label("n"))
        .join(Package, Package.id == package_themes.c.package_id)
        .where(Package.is_published.is_(True), Package.deleted_at.is_(None))
        .group_by(package_themes.c.theme_id)
        .subquery()
    )
    stmt = (
        select(Theme, func.coalesce(counts.c.n, 0))
        .outerjoin(counts, counts.c.theme_id == Theme.id)
        .where(Theme.is_published.is_(True))
        .order_by(Theme.sort_order, Theme.name)
    )
    return [(t, int(n)) for t, n in (await db.execute(stmt)).all()]


async def group_departures(
    db: AsyncSession, month: str | None, region: Region | None, tag: str | None
) -> list[Departure]:
    stmt = (
        select(Departure)
        .join(Departure.package)
        .where(
            Package.is_published.is_(True),
            Package.deleted_at.is_(None),
            Package.tour_type == TourType.group,
            Departure.start_date >= today_ist(),
            Departure.status != DepartureStatus.closed,
        )
        .options(
            contains_eager(Departure.package).load_only(*CARD_COLUMNS),
            contains_eager(Departure.package).selectinload(Package.themes).load_only(Theme.slug, Theme.sort_order),
        )
        .order_by(Departure.start_date, Package.title)
    )
    if month:
        start, end = _month_bounds(month)
        stmt = stmt.where(Departure.start_date >= start, Departure.start_date < end)
    if region:
        stmt = stmt.where(Package.region == region)
    if tag:
        stmt = stmt.where(Departure.tags.contains([tag]))
    return list((await db.scalars(stmt)).unique().all())


async def suggest(db: AsyncSession, q: str, limit: int = 8) -> tuple[list[Destination], list[Package]]:
    like = f"%{escape_like(q)}%"
    prefix = f"{escape_like(q)}%"
    dest_stmt = (
        _published_destinations()
        .where(
            or_(
                Destination.name.ilike(like, escape="\\"),
                Destination.area.ilike(like, escape="\\"),
                func.word_similarity(q, Destination.name) > 0.4,
            )
        )
        .order_by(
            Destination.name.ilike(prefix, escape="\\").desc(),
            func.word_similarity(q, Destination.name).desc(),
            Destination.name,
        )
        .limit(4)
    )
    pkg_stmt = (
        published_packages()
        .where(
            or_(
                Package.title.ilike(like, escape="\\"),
                func.array_to_string(Package.route, " ").ilike(like, escape="\\"),
                func.word_similarity(q, Package.title) > 0.4,
            )
        )
        .options(load_only(*CARD_COLUMNS))
        .order_by(func.word_similarity(q, Package.title).desc(), popularity.desc())
        .limit(limit)
    )
    destinations = list((await db.scalars(dest_stmt)).all())
    packages = list((await db.scalars(pkg_stmt)).all())
    return destinations, packages


# ---------- other content ----------


async def list_testimonials(
    db: AsyncSession, package_slug: str | None, min_rating: int | None, featured: bool | None, page: int, size: int
) -> tuple[list[Testimonial], int]:
    stmt = select(Testimonial).where(Testimonial.is_published.is_(True))
    if package_slug:
        stmt = stmt.join(Testimonial.package).where(Package.slug == package_slug)
    if min_rating:
        stmt = stmt.where(Testimonial.rating >= min_rating)
    if featured is not None:
        stmt = stmt.where(Testimonial.is_featured.is_(featured))
    total = await db.scalar(select(func.count()).select_from(stmt.with_only_columns(Testimonial.id).subquery()))
    stmt = (
        stmt.options(joinedload(Testimonial.package).load_only(Package.slug))
        .order_by(Testimonial.is_featured.desc(), Testimonial.sort_order, Testimonial.created_at.desc())
        .limit(size)
        .offset((page - 1) * size)
    )
    return list((await db.scalars(stmt)).all()), int(total or 0)


async def list_faqs(db: AsyncSession, scope: str) -> list[Faq]:
    stmt = select(Faq).where(Faq.is_published.is_(True), Faq.scope == scope).order_by(Faq.sort_order, Faq.created_at)
    return list((await db.scalars(stmt)).all())


def _published_posts() -> Select[BlogPost]:
    return select(BlogPost).where(
        BlogPost.is_published.is_(True),
        BlogPost.deleted_at.is_(None),
        BlogPost.published_at.is_not(None),
        BlogPost.published_at <= utcnow(),
    )


async def list_posts(
    db: AsyncSession, category: str | None, tag: str | None, page: int, size: int
) -> tuple[list[BlogPost], int]:
    stmt = _published_posts()
    if category:
        stmt = stmt.where(BlogPost.category == category)
    if tag:
        stmt = stmt.where(BlogPost.tags.contains([tag]))
    total = await db.scalar(select(func.count()).select_from(stmt.with_only_columns(BlogPost.id).subquery()))
    stmt = (
        stmt.options(
            load_only(
                BlogPost.slug,
                BlogPost.title,
                BlogPost.excerpt,
                BlogPost.cover_image,
                BlogPost.category,
                BlogPost.tags,
                BlogPost.author_name,
                BlogPost.reading_minutes,
                BlogPost.published_at,
            )
        )
        .order_by(BlogPost.published_at.desc())
        .limit(size)
        .offset((page - 1) * size)
    )
    return list((await db.scalars(stmt)).all()), int(total or 0)


async def get_post(db: AsyncSession, slug: str) -> BlogPost | None:
    return (await db.scalars(_published_posts().where(BlogPost.slug == slug))).first()


async def cards_by_slugs(db: AsyncSession, slugs: list[str]) -> list[Package]:
    if not slugs:
        return []
    stmt = as_cards(published_packages().where(Package.slug.in_(slugs)))
    by_slug = {p.slug: p for p in (await db.scalars(stmt)).all()}
    return [by_slug[s] for s in slugs if s in by_slug]


async def active_banners(db: AsyncSession) -> list[Banner]:
    now = utcnow()
    stmt = (
        select(Banner)
        .where(
            Banner.is_published.is_(True),
            or_(Banner.starts_at.is_(None), Banner.starts_at <= now),
            or_(Banner.ends_at.is_(None), Banner.ends_at > now),
        )
        .order_by(Banner.placement, Banner.sort_order)
    )
    return list((await db.scalars(stmt)).all())


async def site_settings(db: AsyncSession) -> SiteSettings | None:
    return await db.get(SiteSettings, 1)


async def sitemap_rows(db: AsyncSession) -> dict[str, list[tuple[str, object]]]:
    pk = await db.execute(published_packages().with_only_columns(Package.slug, Package.updated_at))
    ds = await db.execute(_published_destinations().with_only_columns(Destination.slug, Destination.updated_at))
    bl = await db.execute(_published_posts().with_only_columns(BlogPost.slug, BlogPost.updated_at))
    return {
        "packages": [(s, u) for s, u in pk.all()],
        "destinations": [(s, u) for s, u in ds.all()],
        "blog": [(s, u) for s, u in bl.all()],
    }
