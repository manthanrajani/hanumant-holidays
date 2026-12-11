from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog
from app.models.enums import UserRole
from app.services.bill_pdf import amount_in_words
from tests.factories import admin_headers, make_package

# The paper slip this feature replaces: 6 adults at 24,200 and 1 child at 19,200, 35,000 paid online.
SLIP: dict[str, Any] = {
    "tour_name": "Kashmir Tour",
    "customer_name": "  Patel   Hemlata ",
    "mobile": "95743 27969",
    "booking_date": "2026-03-28",
    "tour_date": "2026-05-10",
    "adults": 6,
    "children": 1,
    "adult_price": 24200,
    "child_price": 19200,
    "payments": [{"amount": 35000, "mode": "online", "paid_on": "2026-03-28"}],
    "notes": "3 AC included. Houseboat included.",
}


async def test_create_numbers_from_800_and_totals(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db, UserRole.staff)
    assert (await client.get("/admin/booking-slips/next-number", headers=h)).json() == {"next_slip_no": 800}

    res = await client.post("/admin/booking-slips", headers=h, json=SLIP)
    assert res.status_code == 201, res.text
    slip = res.json()
    assert slip["slip_no"] == 800
    assert slip["customer_name"] == "Patel Hemlata"
    assert slip["mobile"] == "+919574327969"
    assert (slip["amount_total"], slip["amount_paid"], slip["amount_due"]) == (164400, 35000, 129400)
    assert slip["bill_url"].endswith(".pdf")
    assert slip["created_by_name"]

    second = await client.post("/admin/booking-slips", headers=h, json={**SLIP, "children": 0, "payments": []})
    assert second.json()["slip_no"] == 801
    assert second.json()["amount_total"] == 145200
    assert (await client.get("/admin/booking-slips/next-number", headers=h)).json() == {"next_slip_no": 802}

    listing = (await client.get("/admin/booking-slips", headers=h)).json()
    assert [r["slip_no"] for r in listing["items"]] == [801, 800]
    for q, expected in (("800", [800]), ("hemlata", [801, 800]), ("27969", [801, 800]), ("goa", [])):
        found = (await client.get("/admin/booking-slips", headers=h, params={"q": q})).json()["items"]
        assert [r["slip_no"] for r in found] == expected, q

    logged = await db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.entity == "booking_slip"))
    assert logged == 2


async def test_validation(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    bad = [
        {"mobile": "12345"},
        {"adults": 0},
        {"child_price": 0},  # children need a price
        {"payments": [{"amount": 200000}]},  # more than the total
        {"payments": [{"amount": 1000}] * 5},  # four instalments at most
        {"payments": [{"amount": 1000, "mode": "bitcoin"}]},
        {"alt_mobile": "123"},
        {"train_class": "sleeper"},
        {"room_share_min": 4, "room_share_max": 2},
        {"passengers": [{"name": "A"}]},  # name too short
        {"passengers": [{"name": "Asha", "gender": "X"}]},
        {"passengers": [{"name": "Asha", "age": 130}]},
        {"passengers": [{"name": "Asha", "aadhaar": "2341 2341 2345"}]},  # wrong check digit
        {"passengers": [{"name": "Asha", "aadhaar": "1341 2341 2346"}]},  # can't start with 1
        {"passengers": [{"name": "Asha", "aadhaar": "2341 2341"}]},
        {"passengers": [{"name": "Asha"}] * 201},
    ]
    for patch in bad:
        res = await client.post("/admin/booking-slips", headers=h, json={**SLIP, **patch})
        assert res.status_code == 422, (patch, res.text)


async def test_update_package_link_and_delete(client: httpx.AsyncClient, db: AsyncSession) -> None:
    pkg = await make_package(db, slug="kashmir-paradise", title="Kashmir Paradise")
    await db.commit()
    staff = await admin_headers(client, db, UserRole.staff)
    slip = (await client.post("/admin/booking-slips", headers=staff, json={**SLIP, "package_id": str(pkg.id)})).json()
    assert slip["package_title"] == "Kashmir Paradise"

    paid_in_four = [{"amount": 35000, "mode": m} for m in ("online", "cash", "upi", "bank_transfer")]
    res = await client.put(f"/admin/booking-slips/{slip['id']}", headers=staff, json={**SLIP, "payments": paid_in_four})
    assert res.status_code == 200, res.text
    updated = res.json()
    assert (updated["slip_no"], updated["amount_paid"], updated["amount_due"]) == (800, 140000, 24400)
    assert updated["bill_url"] == slip["bill_url"]  # the link sent to the customer keeps working

    assert (await client.delete(f"/admin/booking-slips/{slip['id']}", headers=staff)).status_code == 403
    admin = await admin_headers(client, db)
    assert (await client.delete(f"/admin/booking-slips/{slip['id']}", headers=admin)).status_code == 204
    assert (await client.get(f"/admin/booking-slips/{slip['id']}", headers=admin)).status_code == 404


async def test_bill_pdf_admin_and_shared_link(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    slip = (await client.post("/admin/booking-slips", headers=h, json=SLIP)).json()

    inline = await client.get(f"/admin/booking-slips/{slip['id']}/bill.pdf", headers=h)
    assert inline.status_code == 200
    assert inline.headers["content-type"] == "application/pdf"
    assert inline.content.startswith(b"%PDF")
    assert inline.headers["content-disposition"].startswith("inline")
    assert "hanumant-holidays-bill-800-patel-hemlata.pdf" in inline.headers["content-disposition"]
    assert b"/Count 1" in inline.content  # the bill on its own

    form = await client.get(f"/admin/booking-slips/{slip['id']}/booking-form.pdf", headers=h, params={"download": True})
    assert form.status_code == 200
    assert form.headers["content-disposition"].startswith("attachment")
    assert "hanumant-holidays-booking-form-800-patel-hemlata.pdf" in form.headers["content-disposition"]
    assert (await client.get(f"/admin/booking-slips/{slip['id']}/booking-form.pdf")).status_code == 401
    download = await client.get(f"/admin/booking-slips/{slip['id']}/bill.pdf", headers=h, params={"download": True})
    assert download.headers["content-disposition"].startswith("attachment")
    assert (await client.get(f"/admin/booking-slips/{slip['id']}/bill.pdf")).status_code == 401

    token = slip["bill_url"].rsplit("/", 1)[-1].removesuffix(".pdf")
    shared = await client.get(f"/bills/{token}.pdf")
    assert shared.status_code == 200
    assert shared.content.startswith(b"%PDF")
    assert shared.headers["x-robots-tag"] == "noindex, nofollow"
    assert (await client.get(f"/bills/{'x' * 32}.pdf")).status_code == 404

    assert slip["booking_form_url"].endswith(f"/booking-forms/{token}.pdf")
    shared_form = await client.get(f"/booking-forms/{token}.pdf")
    assert shared_form.status_code == 200
    assert shared_form.headers["x-robots-tag"] == "noindex, nofollow"
    assert (await client.get(f"/booking-forms/{'x' * 32}.pdf")).status_code == 404


def test_amount_in_words() -> None:
    assert amount_in_words(164400) == "Rupees One Lakh Sixty-Four Thousand Four Hundred only"
    assert amount_in_words(0) == "Rupees Zero only"
    assert amount_in_words(1_20_05_019) == "Rupees One Crore Twenty Lakh Five Thousand Nineteen only"


def test_balance_reminder() -> None:
    from datetime import date

    from app.models import BookingSlip
    from app.services.bill_pdf import balance_reminder

    def slip(tour: date | None, booked: date = date(2026, 3, 28)) -> BookingSlip:
        return BookingSlip(booking_date=booked, tour_date=tour, amount_total=164400, amount_paid=35000)

    assert balance_reminder(slip(date(2026, 5, 10))) == (
        "Please pay the balance of Rs. 1,29,400 by 30 Apr 2026, 10 days before departure."
    )
    assert balance_reminder(slip(None)) == "Please pay the balance of Rs. 1,29,400 at least 10 days before departure."
    # Booked a week before departure: no earlier date to give.
    assert balance_reminder(slip(date(2026, 4, 4))) == "Please pay the balance of Rs. 1,29,400 before departure."


async def test_booking_form_fields(client: httpx.AsyncClient, db: AsyncSession) -> None:
    h = await admin_headers(client, db)
    form = {
        "alt_mobile": "98257 31922",
        "train_class": "non_ac",
        "room_type": "ac",
        "room_share_min": 2,
        "room_share_max": 3,
        "passengers": [
            {"name": "  Hemlata   Patel ", "gender": "F", "age": 45, "aadhaar": "2341 2341 2346"},
            {"name": "Ravi Patel", "gender": "M", "age": 48},
            {"name": "Baby Patel"},
        ],
    }
    res = await client.post("/admin/booking-slips", headers=h, json={**SLIP, **form})
    assert res.status_code == 201, res.text
    slip = res.json()
    assert slip["alt_mobile"] == "+919825731922"
    assert (slip["train_class"], slip["room_type"]) == ("non_ac", "ac")
    assert (slip["room_share_min"], slip["room_share_max"]) == (2, 3)
    assert slip["passengers"][0] == {"name": "Hemlata Patel", "gender": "F", "age": 45, "aadhaar": "234123412346"}
    assert slip["passengers"][2] == {"name": "Baby Patel", "gender": None, "age": None, "aadhaar": None}

    # a whole group can be listed, even when the slip is booked for fewer people
    group = [{"name": f"Traveller {i}", "age": 30} for i in range(1, 38)]
    res = await client.put(f"/admin/booking-slips/{slip['id']}", headers=h, json={**SLIP, **form, "passengers": group})
    assert res.status_code == 200, res.text
    assert len(res.json()["passengers"]) == 37

    # clearing them works too: blank second number, no train, nobody listed
    cleared = {**SLIP, **form, "alt_mobile": "", "train_class": None, "passengers": []}
    res = await client.put(f"/admin/booking-slips/{slip['id']}", headers=h, json=cleared)
    assert res.status_code == 200, res.text
    assert (res.json()["alt_mobile"], res.json()["train_class"], res.json()["passengers"]) == (None, None, [])

    form_pdf = await client.get(f"/admin/booking-slips/{slip['id']}/booking-form.pdf", headers=h)
    assert form_pdf.status_code == 200
    assert form_pdf.content.startswith(b"%PDF")


async def test_cancellation_policy_setting(client: httpx.AsyncClient, db: AsyncSession) -> None:
    from app.schemas.public import DEFAULT_CANCELLATION_POLICY

    h = await admin_headers(client, db)
    assert (await client.get("/admin/settings", headers=h)).json()["cancellation_policy"] == list(
        DEFAULT_CANCELLATION_POLICY
    )
    res = await client.put(
        "/admin/settings", headers=h, json={"cancellation_policy": ["  No refund   after departure. ", "", "  "]}
    )
    assert res.status_code == 200, res.text
    assert res.json()["cancellation_policy"] == ["No refund after departure."]
    too_many = await client.put("/admin/settings", headers=h, json={"cancellation_policy": ["Rule"] * 21})
    assert too_many.status_code == 422


def test_bill_company_policy_and_socials() -> None:
    from app.schemas.public import DEFAULT_CANCELLATION_POLICY
    from app.services.bill_pdf import Company, social_items

    assert Company.from_settings({}).cancellation_policy == list(DEFAULT_CANCELLATION_POLICY)
    assert Company.from_settings({"cancellation_policy": []}).cancellation_policy == []
    company = Company.from_settings(
        {
            "socials": {
                "instagram": "https://www.instagram.com/hanumantholidays/",
                "youtube": "https://youtube.com/@HanumantHolidays",
                "facebook": "https://facebook.com/x",
            }
        },
        website="https://hanumantholidays.com",
    )
    assert [(k, label) for k, label, _ in social_items(company)] == [
        ("web", "hanumantholidays.com"),
        ("instagram", "@hanumantholidays"),
        ("youtube", "@HanumantHolidays"),
    ]
    bare = Company.from_settings({"socials": {"youtube": "https://youtube.com/"}})
    assert [label for _, label, _ in social_items(bare)] == ["YouTube"]
