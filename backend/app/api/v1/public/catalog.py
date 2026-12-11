"""Public catalogue: packages, destinations, themes, group departures, search."""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request, Response

from app.api.deps import DB, Paging
from app.core.cache import cached_json
from app.core.rate_limit import SUGGEST_LIMIT, limiter
from app.models.enums import MealPlan, Region, TourType
from app.repositories.catalog import PackageQuery
from app.schemas.common import ERROR_RESPONSES, Page
from app.schemas.public import (
    DepartureOut,
    DestinationDetailOut,
    DestinationOut,
    FeaturedOut,
    GroupDepartureOut,
    PackageCardOut,
    PackageDetailOut,
    SuggestionOut,
    ThemeOut,
)
from app.services import catalog
from app.services.pdf import itinerary_pdf

router = APIRouter()

Slug = Annotated[str, Path(min_length=1, max_length=120, pattern=r"^[a-z0-9-]+$")]
Month = Annotated[str | None, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", examples=["2027-01"])]
SortKey = Literal["recommended", "popular", "price_asc", "price_desc", "duration", "rating", "newest"]


@router.get(
    "/packages",
    response_model=Page[PackageCardOut],
    summary="List tour packages",
    description="Filter, sort and paginate published packages. Card fields only, with the next open departure.",
    tags=["packages"],
)
async def list_packages(
    request: Request,
    db: DB,
    paging: Paging,
    q: Annotated[str | None, Query(max_length=80, description="Free text: title, place, route")] = None,
    destination: Annotated[str | None, Query(max_length=80, description="Destination slug")] = None,
    region: Region | None = None,
    theme: Annotated[str | None, Query(max_length=60)] = None,
    tour_type: TourType | None = None,
    duration: Annotated[Literal["1-5", "6-8", "9-12", "13+"] | None, Query()] = None,
    min_days: Annotated[int | None, Query(ge=1, le=60)] = None,
    max_days: Annotated[int | None, Query(ge=1, le=60)] = None,
    min_price: Annotated[int | None, Query(ge=0)] = None,
    max_price: Annotated[int | None, Query(ge=0)] = None,
    month: Month = None,
    meal_plan: MealPlan | None = None,
    sort: SortKey = "recommended",
) -> Response:
    query = PackageQuery(
        q=q,
        destination=destination,
        region=region,
        theme=theme,
        tour_type=tour_type,
        duration=duration,
        min_days=min_days,
        max_days=max_days,
        min_price=min_price,
        max_price=max_price,
        month=month,
        meal_plan=meal_plan,
        sort=sort,
        page=paging.page,
        page_size=paging.page_size,
    )
    return await cached_json(request, lambda: catalog.list_packages(db, query), tags=["packages"])


@router.get(
    "/packages/featured",
    response_model=FeaturedOut,
    summary="Home page package rails",
    tags=["packages"],
)
async def featured_packages(request: Request, db: DB) -> Response:
    return await cached_json(request, lambda: catalog.featured(db), tags=["packages"])


@router.get(
    "/packages/{slug}",
    response_model=PackageDetailOut,
    responses=ERROR_RESPONSES,
    summary="Package detail",
    description="Everything for the tour page: gallery, itinerary, hotels, inclusions, departures, FAQs and SEO.",
    tags=["packages"],
)
async def package_detail(request: Request, db: DB, slug: Slug) -> Response:
    return await cached_json(request, lambda: catalog.package_detail(db, slug), tags=["packages", f"package:{slug}"])


@router.get(
    "/packages/{slug}/departures",
    response_model=list[DepartureOut],
    responses=ERROR_RESPONSES,
    summary="Upcoming departures with seats left and prices",
    tags=["packages"],
)
async def package_departures(request: Request, db: DB, slug: Slug) -> Response:
    return await cached_json(
        request, lambda: catalog.package_departures(db, slug), tags=["packages", f"package:{slug}"], ttl=60
    )


@router.get(
    "/packages/{slug}/similar",
    response_model=list[PackageCardOut],
    responses=ERROR_RESPONSES,
    summary="Six similar packages",
    tags=["packages"],
)
async def similar_packages(request: Request, db: DB, slug: Slug) -> Response:
    return await cached_json(request, lambda: catalog.similar(db, slug), tags=["packages"])


@router.get(
    "/packages/{slug}/itinerary.pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "Printable itinerary"}, **ERROR_RESPONSES},
    summary="Download the itinerary as PDF",
    tags=["packages"],
)
async def package_pdf(db: DB, slug: Slug) -> Response:
    from app.core.cache import cache

    key = f"pdf:itinerary:{slug}"
    pdf = await cache.get(key)
    if pdf is None:
        pdf = itinerary_pdf(await catalog.package_detail(db, slug))
        await cache.set(key, pdf, 3600, ["packages", f"package:{slug}"])
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="hanumant-holidays-{slug}.pdf"',
            "Cache-Control": "public, max-age=3600",
        },
    )


@router.get(
    "/destinations",
    response_model=list[DestinationOut],
    summary="List destinations",
    description="With `package_count` and the lowest `from_price` among published packages.",
    tags=["destinations"],
)
async def list_destinations(
    request: Request, db: DB, region: Region | None = None, featured: bool | None = None
) -> Response:
    return await cached_json(
        request, lambda: catalog.list_destinations(db, region, featured), tags=["destinations", "packages"]
    )


@router.get(
    "/destinations/{slug}",
    response_model=DestinationDetailOut,
    responses=ERROR_RESPONSES,
    summary="Destination detail with its packages",
    tags=["destinations"],
)
async def destination_detail(request: Request, db: DB, slug: Slug) -> Response:
    return await cached_json(
        request,
        lambda: catalog.destination_detail(db, slug),
        tags=["destinations", f"destination:{slug}", "packages"],
    )


@router.get("/themes", response_model=list[ThemeOut], summary="Travel themes", tags=["content"])
async def list_themes(request: Request, db: DB) -> Response:
    return await cached_json(request, lambda: catalog.themes(db), tags=["themes", "packages"])


@router.get(
    "/group-departures",
    response_model=list[GroupDepartureOut],
    summary="Fixed group departures",
    description="Upcoming departures of group tours, sorted by date (one row per departure).",
    tags=["packages"],
)
async def group_departures(
    request: Request,
    db: DB,
    month: Month = None,
    region: Region | None = None,
    tag: Annotated[str | None, Query(max_length=40, examples=["senior_special"])] = None,
) -> Response:
    return await cached_json(
        request, lambda: catalog.group_departures(db, month, region, tag), tags=["packages", "group-departures"], ttl=60
    )


@router.get(
    "/search/suggest",
    response_model=list[SuggestionOut],
    summary="Typeahead suggestions",
    description="Up to 8 destinations and packages. Fuzzy (trigram) matching, typo tolerant.",
    tags=["search"],
)
@limiter.limit(SUGGEST_LIMIT)
async def suggest(request: Request, db: DB, q: Annotated[str, Query(min_length=1, max_length=60)]) -> Response:
    return await cached_json(request, lambda: catalog.suggest(db, q), tags=["packages", "destinations"])
