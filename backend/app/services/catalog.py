"""Public catalogue: assembles response schemas from repository results."""

from __future__ import annotations

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFound
from app.models import Departure, Destination, Package, Testimonial
from app.models.enums import InclusionKind, Region
from app.repositories import catalog as repo
from app.schemas.common import Page
from app.schemas.public import (
    BlogCardOut,
    BlogPostOut,
    CancellationPolicyOut,
    DepartureOut,
    DestinationDetailOut,
    DestinationOut,
    DestinationRef,
    FaqItemOut,
    FaqOut,
    FeaturedOut,
    GroupDepartureOut,
    HotelOut,
    ImageOut,
    Includes,
    ItineraryDayOut,
    OfferOut,
    PackageCardOut,
    PackageDetailOut,
    PublicSettingsOut,
    SeoOut,
    SitemapEntry,
    SitemapOut,
    SuggestionOut,
    TestimonialOut,
    ThemeOut,
)

# ---------- mappers ----------


def includes(p: Package) -> Includes:
    return Includes(
        flights=p.includes_flights,
        hotel=p.includes_hotel,
        meals=p.includes_meals,
        transfers=p.includes_transfers,
        sightseeing=p.includes_sightseeing,
    )


def card(p: Package, next_dep: Departure | None = None) -> PackageCardOut:
    return PackageCardOut(
        slug=p.slug,
        code=p.code,
        title=p.title,
        region=p.region,
        tour_type=p.tour_type,
        themes=[t.slug for t in p.themes],
        duration_days=p.duration_days,
        duration_nights=p.duration_nights,
        route=list(p.route or []),
        includes=includes(p),
        base_price=p.base_price,
        original_price=p.original_price,
        price_unit=p.price_unit,
        emi_from=p.emi_from,
        rating=round(p.rating_avg, 1),
        rating_count=p.rating_count,
        is_bestseller=p.is_bestseller,
        meal_plan=p.meal_plan,
        image=p.cover_image,
        next_departure=next_dep.start_date if next_dep else None,
        seats_left=next_dep.seats_left if next_dep else None,
    )


def departure_out(d: Departure) -> DepartureOut:
    return DepartureOut(
        id=str(d.id),
        start_date=d.start_date,
        end_date=d.end_date,
        price_twin=d.price_twin,
        price_triple=d.price_triple,
        price_single=d.price_single,
        price_child=d.price_child_with_bed,
        price_child_no_bed=d.price_child_no_bed,
        price_infant=d.price_infant,
        total_seats=d.total_seats,
        seats_left=d.seats_left,
        status=d.status,
        tags=list(d.tags or []),
    )


def seo_for(title: str, description: str, seo_title: str | None, seo_desc: str | None, og: str | None) -> SeoOut:
    return SeoOut(
        title=seo_title or f"{title} | Hanumant Holidays",
        description=(seo_desc or description)[:300],
        og_image=og,
    )


async def cards(db: AsyncSession, packages: list[Package]) -> list[PackageCardOut]:
    nexts = await repo.next_departures(db, [p.id for p in packages])
    return [card(p, nexts.get(p.id)) for p in packages]


# ---------- packages ----------


async def list_packages(db: AsyncSession, query: repo.PackageQuery) -> Page[PackageCardOut]:
    items, total = await repo.list_packages(db, query)
    return Page[PackageCardOut].build(await cards(db, items), total, query.page, query.page_size)


async def featured(db: AsyncSession) -> FeaturedOut:
    from app.models import Theme

    trending = await repo.top_packages(db, limit=8)
    bestsellers = await repo.top_packages(db, limit=8, where=[Package.is_bestseller.is_(True)])
    of_month = await repo.top_packages(db, limit=1, where=[Package.is_featured_of_month.is_(True)])
    international = await repo.top_packages(db, limit=6, where=[Package.region == Region.international])
    yatra = await repo.top_packages(db, limit=3, where=[Package.themes.any(Theme.slug == "pilgrimage")])

    every = {p.id: p for group in (trending, bestsellers, of_month, international, yatra) for p in group}
    nexts = await repo.next_departures(db, list(every))

    def to_cards(group: list[Package]) -> list[PackageCardOut]:
        return [card(p, nexts.get(p.id)) for p in group]

    month_pick = of_month[0] if of_month else (trending[0] if trending else None)
    return FeaturedOut(
        trending=to_cards(trending),
        featured_of_month=card(month_pick, nexts.get(month_pick.id)) if month_pick else None,
        bestsellers=to_cards(bestsellers),
        international=to_cards(international),
        yatra=to_cards(yatra),
    )


async def package_detail(db: AsyncSession, slug: str) -> PackageDetailOut:
    p = await repo.get_package_detail(db, slug)
    if p is None:
        raise NotFound("Tour not found")
    deps = await repo.upcoming_departures(db, p.id)
    next_dep = next((d for d in deps if d.status in repo.BOOKABLE), None)
    base = card(p, next_dep)
    policy = p.cancellation_policy
    return PackageDetailOut(
        **base.model_dump(),
        summary=p.summary,
        description=p.description,
        destinations=[d.slug for d in p.destinations],
        destination_details=[DestinationRef(slug=d.slug, name=d.name) for d in p.destinations],
        start_city=p.start_city,
        end_city=p.end_city,
        highlights=list(p.highlights or []),
        is_featured_of_month=p.is_featured_of_month,
        images=[i.url for i in p.images],
        gallery=[
            ImageOut(url=i.url, alt=i.alt or p.title, width=i.width, height=i.height, blur_data_url=i.blur_data_url)
            for i in p.images
        ],
        itinerary=[
            ItineraryDayOut(
                day=d.day_number,
                title=d.title,
                description=d.description,
                meals=[m for m in d.meals if m in ("B", "L", "D")],
                overnight=d.overnight_city,
                hotel_name=d.hotel_name,
                activities=list(d.activities or []),
                optional_activities=list(d.optional_activities or []),
            )
            for d in p.itinerary
        ],
        inclusions=[i.text for i in p.inclusions if i.kind == InclusionKind.inclusion],
        exclusions=[i.text for i in p.inclusions if i.kind == InclusionKind.exclusion],
        hotels=[
            HotelOut(city=h.city, name=h.hotel_name, stars=h.star_category, nights=h.nights, note=h.note)
            for h in p.hotels
        ],
        departures=[departure_out(d) for d in deps],
        faqs=[FaqOut(question=f.question, answer=f.answer) for f in p.faqs],
        cancellation_policy=CancellationPolicyOut.model_validate(
            {"name": policy.name, "slabs": policy.slabs, "terms": policy.terms}
        )
        if policy
        else None,
        seo=seo_for(p.title, p.summary, p.seo_title, p.seo_description, p.og_image_url or p.cover_image),
        updated_at=p.updated_at,
    )


async def package_departures(db: AsyncSession, slug: str) -> list[DepartureOut]:
    p = await repo.get_package_light(db, slug)
    if p is None:
        raise NotFound("Tour not found")
    return [departure_out(d) for d in await repo.upcoming_departures(db, p.id)]


async def similar(db: AsyncSession, slug: str, limit: int = 6) -> list[PackageCardOut]:
    p = await repo.get_package_light(db, slug)
    if p is None:
        raise NotFound("Tour not found")
    dests = {d.id for d in p.destinations}
    themes = {t.slug for t in p.themes}

    def score(x: Package) -> float:
        return (
            len(dests & {d.id for d in x.destinations}) * 5
            + len(themes & {t.slug for t in x.themes}) * 2
            + (2 if x.region == p.region else 0)
            - abs(x.base_price - p.base_price) / 20000
        )

    ranked = sorted(await repo.similar_candidates(db, p), key=score, reverse=True)[:limit]
    return await cards(db, ranked)


# ---------- destinations ----------


def destination_out(d: Destination, count: int, from_price: int | None) -> DestinationOut:
    return DestinationOut(
        slug=d.slug,
        name=d.name,
        region=d.region,
        area=d.area,
        country=d.country,
        tagline=d.tagline,
        description=d.description,
        image=d.image,
        gallery=list(d.gallery or []),
        best_time=d.best_time,
        ideal_duration=d.ideal_duration,
        nearest_airport=d.nearest_airport,
        highlights=list(d.highlights or []),
        is_featured=d.is_featured,
        package_count=count,
        from_price=from_price,
    )


async def list_destinations(db: AsyncSession, region: Region | None, featured: bool | None) -> list[DestinationOut]:
    return [destination_out(d, c, p) for d, c, p in await repo.list_destinations(db, region, featured)]


async def destination_detail(db: AsyncSession, slug: str) -> DestinationDetailOut:
    d = await repo.get_destination(db, slug)
    if d is None:
        raise NotFound("Destination not found")
    pkgs = await cards(db, await repo.packages_for_destination(db, d.id))
    base = destination_out(d, len(pkgs), min((c.base_price for c in pkgs), default=None))
    return DestinationDetailOut(
        **base.model_dump(),
        things_to_do=list(d.things_to_do or []),
        lat=d.lat,
        lng=d.lng,
        packages=pkgs,
        seo=seo_for(
            f"{d.name} Tour Packages", d.description, d.seo_title, d.seo_description, d.og_image_url or d.image
        ),
    )


# ---------- misc ----------


async def themes(db: AsyncSession) -> list[ThemeOut]:
    return [ThemeOut(slug=t.slug, name=t.name, icon=t.icon, package_count=n) for t, n in await repo.list_themes(db)]


async def group_departures(
    db: AsyncSession, month: str | None, region: Region | None, tag: str | None
) -> list[GroupDepartureOut]:
    out = []
    for d in await repo.group_departures(db, month, region, tag):
        p = d.package
        out.append(
            GroupDepartureOut(
                **departure_out(d).model_dump(),
                package_slug=p.slug,
                package_title=p.title,
                image=p.cover_image,
                region=p.region,
                duration_days=p.duration_days,
                duration_nights=p.duration_nights,
                themes=[t.slug for t in p.themes],
            )
        )
    return out


async def suggest(db: AsyncSession, q: str) -> list[SuggestionOut]:
    q = q.strip()[:60]
    if not q:
        return []
    dests, pkgs = await repo.suggest(db, q)
    out = [SuggestionOut(type="destination", title=d.name, subtitle=d.area, slug=d.slug, image=d.image) for d in dests]
    for p in pkgs:
        if len(out) >= 8:
            break
        out.append(
            SuggestionOut(
                type="package",
                title=p.title,
                subtitle=f"{p.duration_days}D / {p.duration_nights}N · {', '.join((p.route or [])[:3])}",
                slug=p.slug,
                image=p.cover_image,
            )
        )
    return out


def testimonial_out(t: Testimonial) -> TestimonialOut:
    return TestimonialOut(
        name=t.customer_name,
        city=t.city,
        tour=t.tour_name,
        package_slug=t.package.slug if t.package else None,
        rating=t.rating,
        title=t.title,
        quote=t.body,
        photo=t.photo_url,
        month=t.travel_month,
        source=t.source.value,
    )


async def testimonials(
    db: AsyncSession, package: str | None, rating: int | None, featured: bool | None, page: int, size: int
) -> Page[TestimonialOut]:
    rows, total = await repo.list_testimonials(db, package, rating, featured, page, size)
    return Page[TestimonialOut].build([testimonial_out(t) for t in rows], total, page, size)


async def faqs(db: AsyncSession, scope: str) -> list[FaqItemOut]:
    return [FaqItemOut(question=f.question, answer=f.answer) for f in await repo.list_faqs(db, scope)]


async def blog_list(db: AsyncSession, category: str | None, tag: str | None, page: int, size: int) -> Page[BlogCardOut]:
    rows, total = await repo.list_posts(db, category, tag, page, size)
    return Page[BlogCardOut].build([BlogCardOut.model_validate(r) for r in rows], total, page, size)


async def blog_post(db: AsyncSession, slug: str) -> BlogPostOut:
    post = await repo.get_post(db, slug)
    if post is None:
        raise NotFound("Article not found")
    related = await cards(db, await repo.cards_by_slugs(db, list(post.related_package_slugs or [])))
    return BlogPostOut(
        **BlogCardOut.model_validate(post).model_dump(),
        content=post.content,
        related_packages=related,
        seo=seo_for(
            post.title, post.excerpt, post.seo_title, post.seo_description, post.og_image_url or post.cover_image
        ),
    )


async def offers(db: AsyncSession) -> list[OfferOut]:
    return [
        OfferOut(
            title=b.title,
            subtitle=b.subtitle,
            image=b.image,
            cta_text=b.cta_text,
            cta_url=b.cta_url,
            placement=b.placement.value,
            ends_at=b.ends_at,
        )
        for b in await repo.active_banners(db)
    ]


def public_settings_from(data: dict[str, Any]) -> PublicSettingsOut:
    return PublicSettingsOut.model_validate({k: v for k, v in data.items() if k in PublicSettingsOut.model_fields})


async def public_settings(db: AsyncSession) -> PublicSettingsOut:
    row = await repo.site_settings(db)
    return public_settings_from(row.data if row else {})


async def sitemap(db: AsyncSession) -> SitemapOut:
    rows = await repo.sitemap_rows(db)
    return SitemapOut.model_validate(
        {k: [SitemapEntry.model_validate({"slug": s, "updated_at": u}) for s, u in v] for k, v in rows.items()}
    )
