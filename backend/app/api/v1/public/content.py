"""Public content: testimonials, FAQs, blog, offers, settings, sitemap data."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response

from app.api.deps import DB, Paging
from app.core.cache import cached_json
from app.schemas.common import ERROR_RESPONSES, Page
from app.schemas.public import (
    BlogCardOut,
    BlogPostOut,
    FaqItemOut,
    OfferOut,
    PublicSettingsOut,
    SitemapOut,
    TestimonialOut,
)
from app.services import catalog

router = APIRouter()


@router.get(
    "/testimonials",
    response_model=Page[TestimonialOut],
    summary="Customer reviews",
    tags=["content"],
)
async def testimonials(
    request: Request,
    db: DB,
    paging: Paging,
    package: Annotated[str | None, Query(max_length=120, description="Package slug")] = None,
    rating: Annotated[int | None, Query(ge=1, le=5, description="Minimum rating")] = None,
    featured: bool | None = None,
) -> Response:
    return await cached_json(
        request,
        lambda: catalog.testimonials(db, package, rating, featured, paging.page, paging.page_size),
        tags=["testimonials"],
    )


@router.get("/faqs", response_model=list[FaqItemOut], summary="FAQs by scope", tags=["content"])
async def faqs(
    request: Request,
    db: DB,
    scope: Annotated[str, Query(max_length=40, pattern=r"^[a-z0-9_-]+$", examples=["home", "yatra"])] = "home",
) -> Response:
    return await cached_json(request, lambda: catalog.faqs(db, scope), tags=["faqs"])


@router.get("/blog", response_model=Page[BlogCardOut], summary="Blog articles", tags=["content"])
async def blog(
    request: Request,
    db: DB,
    paging: Paging,
    category: Annotated[str | None, Query(max_length=60)] = None,
    tag: Annotated[str | None, Query(max_length=60)] = None,
) -> Response:
    return await cached_json(
        request, lambda: catalog.blog_list(db, category, tag, paging.page, paging.page_size), tags=["blog"]
    )


@router.get(
    "/blog/{slug}", response_model=BlogPostOut, responses=ERROR_RESPONSES, summary="Blog article", tags=["content"]
)
async def blog_post(
    request: Request, db: DB, slug: Annotated[str, Path(max_length=140, pattern=r"^[a-z0-9-]+$")]
) -> Response:
    return await cached_json(request, lambda: catalog.blog_post(db, slug), tags=["blog", f"blog:{slug}"])


@router.get("/offers/active", response_model=list[OfferOut], summary="Live banners and offers", tags=["content"])
async def offers(request: Request, db: DB) -> Response:
    return await cached_json(request, lambda: catalog.offers(db), tags=["offers"], ttl=60)


@router.get(
    "/settings/public",
    response_model=PublicSettingsOut,
    summary="Contact details, stats, socials, accreditations",
    tags=["content"],
)
async def public_settings(request: Request, db: DB) -> Response:
    return await cached_json(request, lambda: catalog.public_settings(db), tags=["settings"])


@router.get(
    "/sitemap-data",
    response_model=SitemapOut,
    summary="Slugs and last-modified times for the Next.js sitemap",
    tags=["content"],
)
async def sitemap_data(request: Request, db: DB) -> Response:
    return await cached_json(request, lambda: catalog.sitemap(db), tags=["packages", "destinations", "blog"])
