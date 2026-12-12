import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import limiter
from app.models import Enquiry, NewsletterSubscriber
from tests.factories import make_package

BASE = {"name": "Priya Mehta", "phone": "98765 43210", "email": "priya@example.com"}


async def count(db: AsyncSession) -> int:
    return int(await db.scalar(select(func.count()).select_from(Enquiry)) or 0)


async def test_frontend_quick_enquiry_payload(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # Exactly what src/lib/enquiry.ts sends.
    payload = {
        **BASE,
        "destination": "Kashmir",
        "travel_month": "2027-04",
        "travellers": 2,
        "message": "Hi",
        "type": "quick",
        "source_page": "/",
    }
    res = await client.post("/enquiries", json=payload)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "new"
    assert body["reference_id"].startswith("HH-ENQ-")
    assert body["reference_id"].endswith("000001")
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert e.phone == "+919876543210"
    assert e.adults == 2
    assert e.ip_hash
    assert "127.0.0.1" not in e.ip_hash


async def test_package_enquiry_links_package_and_dedupes(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await make_package(db, slug="kashmir-paradise")
    await db.commit()
    payload = {**BASE, "type": "package", "package_slug": "kashmir-paradise"}
    first = (await client.post("/enquiries", json=payload)).json()
    second = (await client.post("/enquiries", json={**payload, "phone": "+919876543210"})).json()
    assert first["reference_id"] == second["reference_id"]
    assert await count(db) == 1
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert e.package_id is not None
    # A different tour is a new lead.
    other = (await client.post("/enquiries", json={**BASE, "type": "contact"})).json()
    assert other["reference_id"] != first["reference_id"]


async def test_trip_planner_fields_are_lifted(client: httpx.AsyncClient, db: AsyncSession) -> None:
    plan = {
        "destinations": ["kashmir", "ladakh"],
        "month": "2027-05",
        "nights": 6,
        "adults": 3,
        "children": 1,
        "occasion": "Honeymoon",
        "budget": "₹25k – ₹50k",
        "hotel": "4★",
        "meal": "Pure veg",
        "interests": ["Snow", "Food"],
    }
    res = await client.post("/enquiries", json={**BASE, "type": "custom", "extra": {"plan": plan}})
    assert res.status_code == 201
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert e.destinations == ["kashmir", "ladakh"]
    assert (e.adults, e.children, e.travel_month) == (3, 1, "2027-05")
    assert (e.occasion, e.hotel_category, e.meal_preference) == ("Honeymoon", "4★", "Pure veg")
    assert e.extra["plan"]["budget"] == "₹25k – ₹50k"


async def test_honeypot_is_silently_dropped(client: httpx.AsyncClient, db: AsyncSession) -> None:
    res = await client.post("/enquiries", json={**BASE, "website": "http://spam"})
    assert res.status_code == 201
    assert res.json()["reference_id"].startswith("HH-ENQ-")
    assert await count(db) == 0


@pytest.mark.parametrize(
    ("patch", "field"),
    [
        ({"phone": "12345"}, "phone"),
        ({"name": "A"}, "name"),
        ({"email": "not-an-email"}, "email"),
        ({"travel_month": "May 2027"}, "travel_month"),
        ({"travellers": 0}, "travellers"),
        ({"type": "spam"}, "type"),
    ],
)
async def test_validation_errors(client: httpx.AsyncClient, patch: dict[str, object], field: str) -> None:
    res = await client.post("/enquiries", json={**BASE, **patch})
    assert res.status_code == 422
    assert field in res.json()["fields"]


async def test_html_is_stripped_from_text(client: httpx.AsyncClient, db: AsyncSession) -> None:
    await client.post("/enquiries", json={**BASE, "name": "<b>Priya</b>", "message": "<script>x</script>Hello"})
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert e.name == "Priya"
    assert e.message == "Hello"


async def test_status_lookup_requires_phone(client: httpx.AsyncClient) -> None:
    ref = (await client.post("/enquiries", json=BASE)).json()["reference_id"]
    ok = await client.get(f"/enquiries/{ref}/status", params={"phone_last4": "3210"})
    assert ok.status_code == 200
    assert ok.json()["status"] == "new"
    wrong = await client.get(f"/enquiries/{ref}/status", params={"phone_last4": "0000"})
    assert wrong.status_code == 404


async def test_enquiry_rate_limit(client: httpx.AsyncClient) -> None:
    limiter.enabled = True
    limiter.reset()
    try:
        codes = [
            (await client.post("/enquiries", json={**BASE, "phone": f"98765432{i:02d}"})).status_code for i in range(7)
        ]
    finally:
        limiter.enabled = False
    assert codes[:5] == [201] * 5
    assert codes[5] == 429


async def test_newsletter_double_opt_in(client: httpx.AsyncClient, db: AsyncSession) -> None:
    res = await client.post("/newsletter", json={"email": "Fan@Example.com"})
    assert res.status_code == 202
    sub = await db.scalar(select(NewsletterSubscriber))
    assert sub is not None
    assert sub.email == "fan@example.com"
    assert not sub.is_confirmed
    page = await client.get("/newsletter/confirm", params={"token": sub.token})
    assert "subscribed" in page.text
    await db.refresh(sub)
    assert sub.is_confirmed
    assert "expired" in (await client.get("/newsletter/confirm", params={"token": "bad"})).text
    await client.get("/newsletter/unsubscribe", params={"token": sub.token})
    await db.refresh(sub)
    assert sub.unsubscribed_at is not None


async def test_customized_tour_form_payload(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # Exactly what CustomTourForm.tsx sends.
    payload = {
        **BASE,
        "type": "custom",
        "destination": "Kashmir",
        "destinations": ["kashmir"],
        "travel_date_from": "2027-04-12",
        "adults": 4,
        "children": 2,
        "hotel_category": "Boutique / Homestay",
        "message": "Special requirements: Jain food\n\nTrip description: Houseboat and snow",
        "extra": {
            "form": "customized-tour",
            "vehicle": "Tempo Traveller",
            "plan": {"nights": 6, "budget": "₹50,000 – ₹75,000"},
        },
        "source_page": "/customised-tour",
    }
    res = await client.post("/enquiries", json=payload)
    assert res.status_code == 201, res.text
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert (e.type, e.destinations, e.adults, e.children) == ("custom", ["kashmir"], 4, 2)
    assert str(e.travel_date_from) == "2027-04-12"
    assert e.hotel_category == "Boutique / Homestay"
    assert e.extra["vehicle"] == "Tempo Traveller"
    assert e.extra["plan"]["nights"] == 6


async def test_customizing_a_listed_tour_links_it(client: httpx.AsyncClient, db: AsyncSession) -> None:
    pkg = await make_package(db, slug="kashmir-paradise")
    await db.commit()
    payload = {
        **BASE,
        "type": "custom",
        "package_slug": "kashmir-paradise",
        "destination": pkg.title,
        "travel_date_from": "2027-04-12",
        "adults": 2,
        "hotel_category": "4-star",
        "message": f"Customize our tour: {pkg.title}",
        "extra": {
            "form": "customized-tour",
            "base_tour": pkg.title,
            "plan": {"nights": 5, "budget": "₹25,000 – ₹50,000"},
        },
    }
    res = await client.post("/enquiries", json=payload)
    assert res.status_code == 201, res.text
    e = await db.scalar(select(Enquiry))
    assert e is not None
    assert (e.type, e.package_id) == ("custom", pkg.id)
    # A plain enquiry about the same tour is a separate lead.
    other = await client.post("/enquiries", json={**BASE, "type": "package", "package_slug": "kashmir-paradise"})
    assert other.json()["reference_id"] != res.json()["reference_id"]
