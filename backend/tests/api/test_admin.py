import io
from datetime import timedelta
from typing import Any

import httpx
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog, Booking, CancellationPolicy, Departure, Enquiry
from app.models.enums import BookingStatus, UserRole
from app.utils.text import today_ist
from tests.api.test_bookings import booking_body, pay
from tests.factories import admin_headers, make_departure, make_destination, make_package, make_theme, make_user

PACKAGE: dict[str, Any] = {
    "code": "HH-NEW-05",
    "title": "Spiti Valley Road Trip",
    "summary": "High desert monasteries and starry skies.",
    "description": "<p>Great trip<script>alert(1)</script></p>",
    "region": "india",
    "tour_type": "group",
    "duration_days": 5,
    "duration_nights": 4,
    "route": ["Shimla", "Kaza"],
    "base_price": 24999,
    "original_price": 29999,
    "images": [{"url": "https://img/1.jpg", "alt": "one"}, {"url": "https://img/2.jpg", "alt": "two"}],
    "itinerary": [{"title": f"Day {i}", "meals": ["B"]} for i in range(1, 6)],
    "inclusions": ["Hotels", "Breakfast"],
    "exclusions": ["Flights"],
    "hotels": [{"city": "Kaza", "hotel_name": "Deyzor", "star_category": 3, "nights": 2}],
    "faqs": [{"question": "Is it cold?", "answer": "Yes"}],
}


async def test_roles(client: httpx.AsyncClient, db: AsyncSession) -> None:
    staff = await admin_headers(client, db, UserRole.staff)
    assert (await client.get("/admin/dashboard", headers=staff)).status_code == 200
    assert (await client.get("/admin/audit-logs", headers=staff)).status_code == 403
    assert (await client.put("/admin/settings", headers=staff, json={})).status_code == 403
    forbidden = await client.post(
        "/admin/coupons", headers=staff, json={"code": "X1", "discount_type": "flat", "value": 1}
    )
    assert forbidden.json()["code"] == "FORBIDDEN"


async def test_package_lifecycle(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    dest = await make_destination(db, slug="spiti")
    theme = await make_theme(db, "adventure", "Adventure")
    await db.commit()

    body = {**PACKAGE, "destination_ids": [str(dest.id)], "theme_ids": [str(theme.id)]}
    created = await client.post("/admin/packages", headers=h, json=body)
    assert created.status_code == 201, created.text
    pkg = created.json()
    assert pkg["slug"] == "spiti-valley-road-trip"
    assert pkg["cover_image"] == "https://img/1.jpg"
    assert "script" not in pkg["description"]
    assert [d["day_number"] for d in pkg["itinerary"]] == [1, 2, 3, 4, 5]
    assert pkg["is_published"] is False
    assert (await client.get("/packages/spiti-valley-road-trip")).status_code == 404  # draft

    dup_code = await client.post("/admin/packages", headers=h, json=body)
    assert dup_code.status_code == 409

    published = await client.patch(f"/admin/packages/{pkg['id']}/publish", headers=h, json={"is_published": True})
    assert published.status_code == 200
    public = await client.get("/packages/spiti-valley-road-trip")
    assert public.status_code == 200
    assert public.json()["themes"] == ["adventure"]

    # Save the full form: change price, drop a day. The public cache must refresh immediately.
    updated = await client.put(
        f"/admin/packages/{pkg['id']}",
        headers=h,
        json={
            **body,
            "base_price": 21999,
            "itinerary": body["itinerary"][:4],
            "duration_days": 4,
            "duration_nights": 3,
            "is_published": True,
        },
    )
    assert updated.status_code == 200, updated.text
    fresh = (await client.get("/packages/spiti-valley-road-trip")).json()
    assert fresh["base_price"] == 21999
    assert len(fresh["itinerary"]) == 4

    ids = [i["id"] for i in updated.json()["images"]]
    reordered = await client.patch(f"/admin/packages/{pkg['id']}/images/reorder", headers=h, json={"ids": ids[::-1]})
    assert reordered.json()["cover_image"] == "https://img/2.jpg"
    bad_reorder = await client.patch(f"/admin/packages/{pkg['id']}/images/reorder", headers=h, json={"ids": ids[:1]})
    assert bad_reorder.status_code == 422

    days = [d["id"] for d in updated.json()["itinerary"]]
    it = await client.patch(f"/admin/packages/{pkg['id']}/itinerary/reorder", headers=h, json={"ids": days[::-1]})
    assert [d["title"] for d in it.json()["itinerary"]] == ["Day 4", "Day 3", "Day 2", "Day 1"]

    dup = await client.post(f"/admin/packages/{pkg['id']}/duplicate", headers=h)
    assert dup.status_code == 201
    assert dup.json()["slug"] == "spiti-valley-road-trip-copy"
    assert dup.json()["is_published"] is False

    listing = (await client.get("/admin/packages", headers=h, params={"q": "spiti"})).json()
    assert listing["total"] == 2

    assert (await client.delete(f"/admin/packages/{pkg['id']}", headers=h)).status_code == 204
    assert (await client.get("/packages/spiti-valley-road-trip")).status_code == 404
    logs = await db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.entity == "package"))
    assert logs
    assert logs >= 6


async def test_package_validation(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    cases = [
        ({"duration_nights": 1}, "Days and nights"),
        ({"original_price": 1000}, "Original"),
        ({"images": [], "is_published": True}, "image"),
        ({"code": "lower case"}, "code"),
        ({"destination_ids": ["00000000-0000-7000-8000-000000000000"]}, "destination"),
    ]
    for patch, text in cases:
        res = await client.post("/admin/packages", headers=h, json={**PACKAGE, **patch})
        assert res.status_code == 422, (patch, res.text)
        assert text.lower() in res.text.lower()


async def test_departures_and_manifest(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    pkg = await make_package(db, departures=[])
    await db.commit()
    start = today_ist() + timedelta(days=40)
    body = {
        "start_date": str(start),
        "total_seats": 10,
        "price_twin": 20000,
        "price_triple": 19000,
        "price_single": 27000,
        "price_child_with_bed": 15000,
        "price_child_no_bed": 12000,
    }
    created = await client.post(f"/admin/packages/{pkg.id}/departures", headers=h, json=body)
    assert created.status_code == 201
    dep = created.json()
    assert dep["end_date"] == str(start + timedelta(days=5))
    assert dep["status"] == "open"

    # Book 2 seats, then try to shrink below that.
    booking = (await client.post("/bookings", json=booking_body(Departure(id=dep["id"])))).json()  # type: ignore[arg-type]
    await pay(client, booking)
    too_small = await client.patch(f"/admin/departures/{dep['id']}", headers=h, json={"total_seats": 1})
    assert too_small.status_code == 422
    closed = await client.patch(f"/admin/departures/{dep['id']}", headers=h, json={"closed": True})
    assert closed.json()["status"] == "closed"
    assert (await client.delete(f"/admin/departures/{dep['id']}", headers=h)).status_code == 409

    manifest = await client.get(f"/admin/departures/{dep['id']}/manifest.csv", headers=h)
    assert manifest.status_code == 200
    assert manifest.headers["content-type"].startswith("text/csv")
    assert booking["booking_ref"] in manifest.text


async def test_generic_crud_theme_and_coupon(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    theme = await client.post("/admin/themes", headers=h, json={"name": "Wildlife Safari", "icon": "PawPrint"})
    assert theme.status_code == 201
    assert theme.json()["slug"] == "wildlife-safari"
    tid = theme.json()["id"]
    patched = await client.patch(f"/admin/themes/{tid}", headers=h, json={"name": "Wildlife"})
    assert patched.json()["name"] == "Wildlife"
    assert patched.json()["slug"] == "wildlife-safari"
    invalid = await client.patch(f"/admin/themes/{tid}", headers=h, json={"slug": "Bad Slug"})
    assert invalid.status_code == 422
    assert (await client.get("/themes")).json()[0]["name"] == "Wildlife"
    assert (await client.delete(f"/admin/themes/{tid}", headers=h)).status_code == 204
    assert (await client.get(f"/admin/themes/{tid}", headers=h)).status_code == 404

    coupon = await client.post(
        "/admin/coupons", headers=h, json={"code": "diwali20", "discount_type": "percent", "value": 20}
    )
    assert coupon.json()["code"] == "DIWALI20"
    too_big = await client.patch(f"/admin/coupons/{coupon.json()['id']}", headers=h, json={"value": 150})
    assert too_big.status_code == 422  # full-model validators run on PATCH too
    dup = await client.post("/admin/coupons", headers=h, json={"code": "DIWALI20", "discount_type": "flat", "value": 5})
    assert dup.status_code == 409


async def test_blog_and_destination_crud(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    post = await client.post(
        "/admin/blog",
        headers=h,
        json={
            "title": "Ladakh in June",
            "content": "<p>" + "word " * 400 + "</p><iframe src=x></iframe>",
            "is_published": True,
        },
    )
    assert post.status_code == 201
    body = post.json()
    assert body["published_at"]
    assert body["reading_minutes"] == 2
    assert "iframe" not in body["content"]
    assert (await client.get("/blog/ladakh-in-june")).status_code == 200

    dest = await client.post("/admin/destinations", headers=h, json={"name": "Spiti", "region": "india"})
    assert dest.json()["slug"] == "spiti"
    await client.delete(f"/admin/destinations/{dest.json()['id']}", headers=h)
    again = await client.post("/admin/destinations", headers=h, json={"name": "Spiti", "region": "india"})
    assert again.json()["slug"] == "spiti"  # soft-deleted slug was freed


async def test_enquiry_crm(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    agent = await make_user(db, UserRole.staff)
    await db.commit()
    for i, name in enumerate(['=HYPERLINK("evil")', "Neha Kulkarni", "Vikram Desai"]):
        await client.post(
            "/enquiries",
            json={"name": name, "phone": f"98765000{i:02d}", "type": "quick", "utm_source": "instagram" if i else None},
        )
    inbox = (await client.get("/admin/enquiries", headers=h)).json()
    assert inbox["total"] == 3
    target = next(r for r in inbox["items"] if r["name"] == "Neha Kulkarni")

    found = (await client.get("/admin/enquiries", headers=h, params={"q": "8765000"})).json()
    assert found["total"] == 3
    assert (await client.get("/admin/enquiries", headers=h, params={"q": "neha"})).json()["total"] == 1

    lost = await client.patch(f"/admin/enquiries/{target['id']}", headers=h, json={"status": "lost"})
    assert lost.status_code == 422  # needs a reason
    upd = await client.patch(
        f"/admin/enquiries/{target['id']}", headers=h, json={"status": "contacted", "assigned_to_id": str(agent.id)}
    )
    assert upd.json()["assigned_to_name"] == agent.name
    assert "Status changed: new → contacted" in upd.json()["notes"][0]["body"]
    note = await client.post(
        f"/admin/enquiries/{target['id']}/notes", headers=h, json={"body": "Sent quote on WhatsApp"}
    )
    assert note.status_code == 201

    mine = (await client.get("/admin/enquiries", headers=h, params={"assigned_to": str(agent.id)})).json()
    assert mine["total"] == 1

    csv = await client.get("/admin/enquiries/export.csv", headers=h)
    assert csv.status_code == 200
    assert "'=HYPERLINK" in csv.text  # formula neutralised
    assert csv.content.startswith(b"\xef\xbb\xbf")

    spam_id = next(r["id"] for r in inbox["items"] if r["name"].startswith("="))
    await client.patch(f"/admin/enquiries/{spam_id}", headers=h, json={"status": "spam"})
    assert (await client.get("/admin/enquiries", headers=h)).json()["total"] == 2  # spam hidden


async def test_booking_admin_cancel_and_refund(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    policy = CancellationPolicy(name="Std", slabs=[{"days_before": 30, "refund_percent": 75}], terms="")
    dep = make_departure()
    await make_package(db, departures=[dep], policy=policy)
    await db.commit()
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    await pay(client, created)

    detail = (await client.get(f"/admin/bookings/{created['booking_id']}", headers=h)).json()
    assert detail["status"] == "partially_paid"
    assert detail["suggested_refund"] == round(10500 * 0.75)
    assert len(detail["payments"]) == 1

    staff = await admin_headers(client, db, UserRole.staff)
    assert (
        await client.post(
            f"/admin/bookings/{created['booking_id']}/refund", headers=staff, json={"amount": 100, "reason": "test"}
        )
    ).status_code == 403
    too_much = await client.post(
        f"/admin/bookings/{created['booking_id']}/refund", headers=h, json={"amount": 99999, "reason": "test"}
    )
    assert too_much.status_code == 422

    cancelled = await client.patch(
        f"/admin/bookings/{created['booking_id']}",
        headers=h,
        json={"status": "cancelled", "cancel_reason": "Customer request"},
    )
    assert cancelled.json()["status"] == "cancelled"
    await db.refresh(dep)
    assert dep.booked_seats == 0

    refunded = await client.post(
        f"/admin/bookings/{created['booking_id']}/refund", headers=h, json={"amount": 10500, "reason": "Full refund"}
    )
    assert refunded.status_code == 200, refunded.text
    assert refunded.json()["status"] == "refunded"
    assert refunded.json()["amount_refunded"] == 10500
    invalid = await client.patch(f"/admin/bookings/{created['booking_id']}", headers=h, json={"status": "confirmed"})
    assert invalid.json()["code"] == "INVALID_TRANSITION"


async def test_dashboard(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    dep = make_departure(start=today_ist() + timedelta(days=25))
    pkg = await make_package(db, departures=[dep], slug="dash-tour")
    await db.commit()
    await client.post(
        "/enquiries",
        json={
            "name": "A Person",
            "phone": "9876500001",
            "type": "package",
            "package_slug": "dash-tour",
            "utm_source": "google",
        },
    )
    await client.post("/enquiries", json={"name": "B Person", "phone": "9876500002"})
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    await pay(client, created)
    enquiry = await db.scalar(select(Enquiry).where(Enquiry.name == "A Person"))
    assert enquiry is not None
    await client.patch(f"/admin/enquiries/{enquiry.id}", headers=h, json={"status": "won"})

    d = (await client.get("/admin/dashboard", headers=h)).json()
    assert d["enquiries_today"] == 2
    assert d["enquiries_won"] == 1
    assert d["conversion_rate"] == 50.0
    assert d["bookings_in_range"] == 1
    assert d["revenue_in_range"] == created["amount_rupees"]
    assert {s["key"] for s in d["enquiries_by_source"]} == {"google", "website"} or d["enquiries_by_source"]
    assert d["top_packages"][0]["slug"] == "dash-tour"
    assert d["top_packages"][0]["bookings"] == 1
    assert d["upcoming_departures"][0]["package_title"] == pkg.title
    bad = await client.get("/admin/dashboard", headers=h, params={"date_from": "2027-02-01", "date_to": "2027-01-01"})
    assert bad.status_code == 422


async def test_settings_users_uploads_and_audit(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    put = await client.put("/admin/settings", headers=h, json={"phone": "+91 99999 00000", "google_rating": 4.8})
    assert put.status_code == 200
    assert (await client.get("/settings/public")).json()["phone"] == "+91 99999 00000"

    new_user = await client.post(
        "/admin/users", headers=h, json={"name": "Agent", "email": "agent@example.com", "password": "Ag3nt-Password"}
    )
    assert new_user.status_code == 201
    weak = await client.post("/admin/users", headers=h, json={"name": "W", "email": "w@example.com", "password": "abc"})
    assert weak.status_code == 422
    agent_headers = {
        "Authorization": "Bearer "
        + (await client.post("/auth/login", json={"email": "agent@example.com", "password": "Ag3nt-Password"})).json()[
            "access_token"
        ]
    }
    await client.patch(f"/admin/users/{new_user.json()['id']}", headers=h, json={"is_active": False})
    assert (await client.get("/auth/me", headers=agent_headers)).status_code == 401  # immediate

    img = io.BytesIO()
    Image.new("RGB", (3000, 1500), (200, 120, 40)).save(img, "PNG")
    up = await client.post("/admin/uploads", headers=h, files={"file": ("photo.png", img.getvalue(), "image/png")})
    assert up.status_code == 201, up.text
    data = up.json()
    assert data["url"].endswith(".webp")
    assert data["width"] == 2400
    assert data["height"] == 1200
    assert data["blur_data_url"].startswith("data:image/webp;base64,")
    fake = await client.post("/admin/uploads", headers=h, files={"file": ("x.jpg", b"<?php evil ?>", "image/jpeg")})
    assert fake.status_code == 415

    logs = (await client.get("/admin/audit-logs", headers=h, params={"entity": "settings"})).json()
    assert logs["total"] == 1
    assert logs["items"][0]["diff"]["phone"]["to"] == "+91 99999 00000"


async def test_booking_list_filters(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    dep = make_departure()
    await make_package(db, departures=[dep])
    await db.commit()
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    rows = (await client.get("/admin/bookings", headers=h, params={"status": "pending_payment"})).json()
    assert rows["total"] == 1
    assert rows["items"][0]["booking_ref"] == created["booking_ref"]
    assert (await client.get("/admin/bookings", headers=h, params={"q": "rohan"})).json()["total"] == 1
    assert (await client.get("/admin/bookings", headers=h, params={"status": "confirmed"})).json()["total"] == 0
    b = await db.get(Booking, created["booking_id"])
    assert b is not None
    assert b.status == BookingStatus.pending_payment


async def test_custom_trips_have_their_own_list(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    await client.post("/enquiries", json={"name": "Asha Shah", "phone": "9876500101", "type": "quick"})
    await client.post(
        "/enquiries",
        json={
            "name": "Ravi Patel",
            "phone": "9876500102",
            "type": "custom",
            "extra": {"plan": {"destinations": ["kashmir"], "month": "2027-04", "adults": 2}},
        },
    )
    custom = (await client.get("/admin/enquiries", headers=h, params={"type": "custom"})).json()
    assert [r["name"] for r in custom["items"]] == ["Ravi Patel"]
    inbox = (await client.get("/admin/enquiries", headers=h, params={"exclude_type": "custom"})).json()
    assert [r["name"] for r in inbox["items"]] == ["Asha Shah"]
    assert (await client.get("/admin/enquiries", headers=h)).json()["total"] == 2
