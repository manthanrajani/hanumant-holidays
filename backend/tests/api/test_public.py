from datetime import timedelta

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import BlogPost, Faq, SiteSettings, Testimonial
from app.models.enums import DepartureStatus, Region, TourType
from app.utils.text import today_ist, utcnow
from tests.conftest import count_queries
from tests.factories import make_departure, make_destination, make_package, make_theme

FRONTEND_CARD_KEYS = {
    "slug",
    "title",
    "region",
    "tour_type",
    "themes",
    "duration_days",
    "duration_nights",
    "route",
    "includes",
    "base_price",
    "original_price",
    "price_unit",
    "rating",
    "rating_count",
    "is_bestseller",
    "meal_plan",
    "image",
    "next_departure",
    "seats_left",
}
FRONTEND_DETAIL_KEYS = FRONTEND_CARD_KEYS | {
    "code",
    "summary",
    "destinations",
    "start_city",
    "highlights",
    "images",
    "itinerary",
    "inclusions",
    "exclusions",
    "hotels",
    "departures",
    "faqs",
}


async def seed_catalog(db: AsyncSession) -> dict[str, object]:
    kashmir = await make_destination(db, slug="kashmir", name="Kashmir", area="Jammu & Kashmir", is_featured=True)
    dubai = await make_destination(db, slug="dubai", name="Dubai", region=Region.international, area="UAE")
    family = await make_theme(db, "family", "Family")
    pilgrimage = await make_theme(db, "pilgrimage", "Pilgrimage")
    k = await make_package(
        db,
        slug="kashmir-paradise",
        title="Kashmir Paradise",
        destinations=[kashmir],
        themes=[family],
        base_price=19999,
        route=["Srinagar", "Gulmarg"],
        rating_count=300,
    )
    d = await make_package(
        db,
        slug="dubai-delight",
        title="Dubai Delight",
        destinations=[dubai],
        region=Region.international,
        base_price=54999,
        route=["Dubai", "Abu Dhabi"],
    )
    y = await make_package(
        db,
        slug="char-dham",
        title="Char Dham Yatra",
        themes=[pilgrimage],
        base_price=34999,
        duration_days=11,
        tour_type=TourType.group,
        departures=[make_departure(days=11, seats=10, booked=9, tags=["senior_special"])],
    )
    hidden = await make_package(
        db, slug="draft-tour", title="Kashmir Draft", destinations=[kashmir], is_published=False
    )
    await db.commit()
    return {"kashmir": k, "dubai": d, "yatra": y, "hidden": hidden}


async def test_list_packages_shape_and_pagination(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    res = await client.get("/packages", params={"page_size": 2})
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 3
    assert body["pages"] == 2
    assert len(body["items"]) == 2
    card = body["items"][0]
    assert card.keys() >= FRONTEND_CARD_KEYS
    assert card["slug"] == "kashmir-paradise"  # most popular first
    assert card["next_departure"] is not None
    assert card["seats_left"] == 20
    assert res.headers["cache-control"].startswith("public")
    assert "draft-tour" not in {i["slug"] for i in body["items"]}


async def test_filters_and_sorting(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)

    async def slugs(**params: object) -> list[str]:
        res = await client.get("/packages", params=params)
        assert res.status_code == 200, res.text
        return [i["slug"] for i in res.json()["items"]]

    assert await slugs(region="international") == ["dubai-delight"]
    assert await slugs(destination="kashmir") == ["kashmir-paradise"]
    assert await slugs(theme="pilgrimage") == ["char-dham"]
    assert await slugs(tour_type="group") == ["char-dham"]
    assert await slugs(duration="9-12") == ["char-dham"]
    assert await slugs(min_price=30000, sort="price_asc") == ["char-dham", "dubai-delight"]
    assert (await slugs(sort="price_desc"))[:1] == ["dubai-delight"]
    assert await slugs(q="gulmarg") == ["kashmir-paradise"]  # route match
    assert await slugs(q="kashmr") == ["kashmir-paradise"]  # typo tolerant
    month = (today_ist() + timedelta(days=60)).strftime("%Y-%m")
    assert len(await slugs(month=month)) == 3


async def test_default_sort_follows_admin_order(client: httpx.AsyncClient, db: AsyncSession) -> None:
    pkgs = await seed_catalog(db)
    for n, key in enumerate(["yatra", "dubai", "kashmir"]):
        pkgs[key].sort_order = n  # type: ignore[attr-defined]
    await db.commit()

    async def slugs(**params: object) -> list[str]:
        return [i["slug"] for i in (await client.get("/packages", params=params)).json()["items"]]

    assert await slugs() == ["char-dham", "dubai-delight", "kashmir-paradise"]
    assert await slugs(sort="recommended") == ["char-dham", "dubai-delight", "kashmir-paradise"]
    assert (await slugs(sort="popular"))[0] == "kashmir-paradise"
    assert await slugs(month="2001-01") == []


async def test_invalid_filter_returns_validation_error(client: httpx.AsyncClient) -> None:
    res = await client.get("/packages", params={"region": "mars", "month": "2027-13"})
    assert res.status_code == 422
    body = res.json()
    assert body["code"] == "VALIDATION_ERROR"
    assert {"region", "month"} <= body["fields"].keys()


async def test_package_detail_matches_frontend_contract(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    res = await client.get("/packages/kashmir-paradise")
    assert res.status_code == 200
    p = res.json()
    assert p.keys() >= FRONTEND_DETAIL_KEYS
    assert p["destinations"] == ["kashmir"]
    assert p["itinerary"][0] == {
        "day": 1,
        "title": "Day 1",
        "description": "Sightseeing",
        "meals": ["B", "D"],
        "overnight": None,
        "hotel_name": None,
        "activities": [],
        "optional_activities": [],
    }
    dep = p["departures"][0]
    assert {"id", "start_date", "end_date", "price_twin", "price_child", "seats_left", "status"} <= dep.keys()
    assert p["seo"]["title"].endswith("| Hanumant Holidays")


async def test_unknown_and_unpublished_packages_404(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    for slug in ("nope", "draft-tour"):
        res = await client.get(f"/packages/{slug}")
        assert res.status_code == 404
        assert res.json() == {"detail": "Tour not found", "code": "NOT_FOUND"}


async def test_departures_similar_and_pdf(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    deps = (await client.get("/packages/char-dham/departures")).json()
    assert deps[0]["seats_left"] == 1
    assert deps[0]["status"] == DepartureStatus.filling_fast
    similar = (await client.get("/packages/kashmir-paradise/similar")).json()
    assert "kashmir-paradise" not in {s["slug"] for s in similar}
    assert len(similar) == 2
    pdf = await client.get("/packages/kashmir-paradise/itinerary.pdf")
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF")


async def test_featured(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    body = (await client.get("/packages/featured")).json()
    assert body["trending"][0]["slug"] == "kashmir-paradise"
    assert [c["slug"] for c in body["international"]] == ["dubai-delight"]
    assert [c["slug"] for c in body["yatra"]] == ["char-dham"]
    assert body["featured_of_month"]["slug"] == "kashmir-paradise"


async def test_destinations(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    rows = {d["slug"]: d for d in (await client.get("/destinations")).json()}
    assert rows["kashmir"]["package_count"] == 1  # the draft is not counted
    assert rows["kashmir"]["from_price"] == 19999
    assert [d["slug"] for d in (await client.get("/destinations", params={"region": "international"})).json()] == [
        "dubai"
    ]
    detail = (await client.get("/destinations/kashmir")).json()
    assert [p["slug"] for p in detail["packages"]] == ["kashmir-paradise"]
    assert (await client.get("/destinations/atlantis")).status_code == 404


async def test_themes_group_departures_and_suggest(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    themes = {t["slug"]: t["package_count"] for t in (await client.get("/themes")).json()}
    assert themes == {"family": 1, "pilgrimage": 1}

    groups = (await client.get("/group-departures")).json()
    assert [g["package_slug"] for g in groups] == ["char-dham"]
    assert groups[0]["themes"] == ["pilgrimage"]
    assert (await client.get("/group-departures", params={"tag": "senior_special"})).json()
    assert (await client.get("/group-departures", params={"region": "international"})).json() == []

    sugg = (await client.get("/search/suggest", params={"q": "kash"})).json()
    assert sugg[0] == {
        "type": "destination",
        "title": "Kashmir",
        "subtitle": "Jammu & Kashmir",
        "slug": "kashmir",
        "image": "https://images.unsplash.com/photo-1",
    }
    assert any(s["type"] == "package" and s["slug"] == "kashmir-paradise" for s in sugg)
    assert all(s["slug"] != "draft-tour" for s in sugg)
    assert (await client.get("/search/suggest", params={"q": "dubaii"})).json()[0]["slug"] == "dubai"


async def test_content_endpoints(client: httpx.AsyncClient, db: AsyncSession) -> None:
    pkgs = await seed_catalog(db)
    db.add_all(
        [
            Testimonial(
                customer_name="Priya",
                city="Surat",
                tour_name="Kashmir Paradise",
                rating=5,
                body="Magical trip",
                package_id=pkgs["kashmir"].id,
                is_featured=True,
            ),  # type: ignore[attr-defined]
            Testimonial(customer_name="Hidden", rating=4, body="Not shown", is_published=False),
            Faq(scope="home", question="How to book?", answer="Call us"),
            Faq(scope="yatra", question="Oxygen?", answer="Yes"),
            BlogPost(
                slug="live",
                title="Live post",
                is_published=True,
                published_at=utcnow() - timedelta(days=1),
                related_package_slugs=["kashmir-paradise"],
                content="<p>Hi</p>",
            ),
            BlogPost(slug="future", title="Scheduled", is_published=True, published_at=utcnow() + timedelta(days=3)),
            SiteSettings(
                id=1,
                data={
                    "phone": "+91 1",
                    "stats": [{"value": 10, "suffix": "+", "label": "Years"}],
                    "unknown_key": "ignored",
                },
            ),
        ]
    )
    await db.commit()

    t = (await client.get("/testimonials")).json()
    assert t["total"] == 1
    assert t["items"][0] | {"photo": ""} == {
        "name": "Priya",
        "city": "Surat",
        "tour": "Kashmir Paradise",
        "package_slug": "kashmir-paradise",
        "rating": 5,
        "title": "",
        "quote": "Magical trip",
        "photo": "",
        "month": "",
        "source": "site",
    }
    assert (await client.get("/faqs")).json() == [{"question": "How to book?", "answer": "Call us"}]
    assert len((await client.get("/faqs", params={"scope": "yatra"})).json()) == 1

    blog = (await client.get("/blog")).json()
    assert [b["slug"] for b in blog["items"]] == ["live"]
    post = (await client.get("/blog/live")).json()
    assert post["related_packages"][0]["slug"] == "kashmir-paradise"
    assert (await client.get("/blog/future")).status_code == 404

    settings = (await client.get("/settings/public")).json()
    assert settings["phone"] == "+91 1"
    assert settings["name"] == "Hanumant Holidays"
    assert "unknown_key" not in settings

    sitemap = (await client.get("/sitemap-data")).json()
    assert {p["slug"] for p in sitemap["packages"]} == {"kashmir-paradise", "dubai-delight", "char-dham"}
    assert [b["slug"] for b in sitemap["blog"]] == ["live"]


async def test_etag_and_cache(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await seed_catalog(db)
    first = await client.get("/packages")
    assert first.headers["x-cache"] == "MISS"
    second = await client.get("/packages")
    assert second.headers["x-cache"] == "HIT"
    etag = second.headers["etag"]
    not_modified = await client.get("/packages", headers={"If-None-Match": etag})
    assert not_modified.status_code == 304
    assert not_modified.content == b""


async def test_no_n_plus_one_queries(client: httpx.AsyncClient, db: AsyncSession) -> None:
    for i in range(12):
        await make_package(db, slug=f"bulk-{i}", departures=[make_departure(), make_departure()])
    await db.commit()
    with count_queries() as listing:
        assert (await client.get("/packages", params={"page_size": 12})).status_code == 200
    with count_queries() as detail:
        assert (await client.get("/packages/bulk-3")).status_code == 200
    # Fixed number of queries regardless of how many packages/departures there are.
    assert listing.count <= 5, listing.statements
    assert detail.count <= 10, detail.statements


async def test_health_and_security_headers(client: httpx.AsyncClient) -> None:
    async with httpx.AsyncClient(transport=client._transport, base_url="http://test") as root:  # type: ignore[attr-defined]
        res = await root.get("/health")
        assert res.json() == {"status": "ok"}
        assert res.headers["x-content-type-options"] == "nosniff"
        assert res.headers["x-frame-options"] == "DENY"
        assert len(res.headers["x-request-id"]) >= 8
        ready = await root.get("/ready")
        assert ready.json()["checks"] == {"database": True, "cache": True}


async def test_cors_allows_frontend_only(client: httpx.AsyncClient) -> None:
    ok = await client.options(
        "/packages", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"}
    )
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    bad = await client.options(
        "/packages", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"}
    )
    assert "access-control-allow-origin" not in bad.headers
