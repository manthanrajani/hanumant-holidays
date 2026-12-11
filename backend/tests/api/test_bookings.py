import asyncio
import json
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import hmac_sha256_hex
from app.integrations.razorpay import payment_signature
from app.models import Booking, Coupon, Departure, Package, Payment
from app.models.enums import BookingStatus, DepartureStatus, Region
from app.services.bookings import voucher_token
from app.services.inventory import release_expired_holds
from app.utils.text import today_ist, utcnow
from tests.factories import make_coupon, make_departure, make_package

CONTACT = {
    "contact_name": "Rohan Shah",
    "contact_phone": "9876543210",
    "contact_email": "rohan@example.com",
    "accept_terms": True,
}


async def setup(db: AsyncSession, seats: int = 20, booked: int = 0, **kw: object) -> tuple[Package, Departure]:
    dep = make_departure(seats=seats, booked=booked)
    pkg = await make_package(db, departures=[dep], **kw)  # type: ignore[arg-type]
    await db.commit()
    return pkg, dep


def booking_body(dep: Departure, **kw: object) -> dict[str, object]:
    return {"departure_id": str(dep.id), "room_sharing": "twin", "adults": 2, **CONTACT, **kw}


async def pay(client: httpx.AsyncClient, created: dict[str, str], payment_id: str = "pay_test1") -> httpx.Response:
    order = created["razorpay_order_id"]
    return await client.post(
        f"/bookings/{created['booking_id']}/verify-payment",
        json={
            "razorpay_order_id": order,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": payment_signature(order, payment_id),
        },
    )


def webhook(body: dict[str, object]) -> tuple[bytes, dict[str, str]]:
    raw = json.dumps(body).encode()
    sig = hmac_sha256_hex(settings.razorpay_webhook_secret.get_secret_value(), raw)
    return raw, {"X-Razorpay-Signature": sig, "Content-Type": "application/json"}


async def test_quote(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    res = await client.post("/pricing/quote", json={"departure_id": str(dep.id), "adults": 2, "children_with_bed": 1})
    assert res.status_code == 200
    b = res.json()
    assert b["subtotal"] == 40000 + 14400
    assert b["gst"] == 2720
    assert b["total"] == 57120
    assert b["deposit_amount"] == 15000  # ₹5,000 × 3 people beats 25%
    assert b["seats_required"] == 3


async def test_quote_validation(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    single_in_twin = await client.post("/pricing/quote", json={"departure_id": str(dep.id), "adults": 1})
    assert single_in_twin.status_code == 422
    triple = await client.post(
        "/pricing/quote", json={"departure_id": str(dep.id), "adults": 2, "room_sharing": "triple"}
    )
    assert triple.status_code == 422
    unknown = await client.post(
        "/pricing/quote", json={"departure_id": "00000000-0000-7000-8000-000000000000", "adults": 2}
    )
    assert unknown.status_code == 404


async def test_coupon_validate(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    await make_coupon(db, "WELCOME5", value=5, max_discount=1500)
    await db.commit()
    ok = (
        await client.post(
            "/coupons/validate", json={"departure_id": str(dep.id), "adults": 2, "coupon_code": "welcome5"}
        )
    ).json()
    assert ok["valid"]
    assert ok["discount"] == 1500
    assert ok["breakup"]["total"] == round((40000 - 1500) * 1.05)
    bad = (
        await client.post("/coupons/validate", json={"departure_id": str(dep.id), "adults": 2, "coupon_code": "NOPE"})
    ).json()
    assert not bad["valid"]
    assert bad["discount"] == 0


async def test_booking_happy_path(client: httpx.AsyncClient, db: AsyncSession) -> None:
    pkg, dep = await setup(db)
    travellers = [
        {"full_name": "Rohan Shah", "age": 34, "id_type": "aadhaar", "id_number": "1234 5678 9012"},
        {"full_name": "Priya Shah", "age": 31},
    ]
    res = await client.post("/bookings", json=booking_body(dep, travellers=travellers))
    assert res.status_code == 201, res.text
    created = res.json()
    assert created["booking_ref"].startswith("HH-BK-")
    assert created["amount"] == created["amount_rupees"] * 100
    assert created["amount_rupees"] == created["breakup"]["deposit_amount"] == 10500
    assert created["razorpay_order_id"].startswith("order_mock")

    await db.refresh(dep)
    assert dep.booked_seats == 2

    paid = await pay(client, created)
    assert paid.status_code == 200, paid.text
    summary = paid.json()
    assert summary["status"] == "partially_paid"
    assert summary["amount_paid"] == 10500
    assert summary["amount_due"] == 31500
    assert summary["voucher_url"]

    booking = await db.scalar(select(Booking).where(Booking.booking_ref == created["booking_ref"]))
    assert booking is not None
    await db.refresh(booking, ["travellers"])
    stored = booking.travellers[0].id_number_encrypted
    assert stored
    assert "1234" not in stored

    # Idempotent: verifying the same payment again changes nothing.
    again = await pay(client, created)
    assert again.json()["amount_paid"] == 10500

    # Customer lookup needs the right contact.
    ok = await client.get(f"/bookings/{created['booking_ref']}", params={"email_or_phone": "+91 98765 43210"})
    assert ok.status_code == 200
    nope = await client.get(f"/bookings/{created['booking_ref']}", params={"email_or_phone": "x@example.com"})
    assert nope.status_code == 404

    voucher = await client.get(
        f"/bookings/{created['booking_ref']}/voucher.pdf", params={"token": voucher_token(created["booking_ref"])}
    )
    assert voucher.status_code == 200
    assert voucher.content.startswith(b"%PDF")
    forged = await client.get(f"/bookings/{created['booking_ref']}/voucher.pdf", params={"token": "0" * 32})
    assert forged.status_code == 404

    balance = await client.post(
        f"/bookings/{created['booking_ref']}/balance-order", json={"email_or_phone": "rohan@example.com"}
    )
    assert balance.status_code == 200
    assert balance.json()["amount_rupees"] == 31500
    final = await pay(client, {**balance.json(), "booking_id": created["booking_id"]}, "pay_test2")
    assert final.json()["status"] == "confirmed"
    assert final.json()["amount_due"] == 0
    _ = pkg


async def test_bad_signature_is_rejected(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    res = await client.post(
        f"/bookings/{created['booking_id']}/verify-payment",
        json={
            "razorpay_order_id": created["razorpay_order_id"],
            "razorpay_payment_id": "pay_x",
            "razorpay_signature": "f" * 64,
        },
    )
    assert res.status_code == 400
    assert res.json()["code"] == "PAYMENT_VERIFICATION_FAILED"
    booking = await db.get(Booking, created["booking_id"])
    assert booking is not None
    assert booking.status == BookingStatus.pending_payment


async def test_full_payment_mode_and_coupon_usage(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    await make_coupon(db, "SAVE10", value=10)
    await db.commit()
    created = (await client.post("/bookings", json=booking_body(dep, payment_mode="full", coupon_code="SAVE10"))).json()
    assert created["amount_rupees"] == created["breakup"]["total"] == round(36000 * 1.05)
    assert (await pay(client, created)).json()["status"] == "confirmed"
    coupon = await db.scalar(select(Coupon).where(Coupon.code == "SAVE10"))
    assert coupon is not None
    await db.refresh(coupon)
    assert coupon.used_count == 1


async def test_sold_out_and_closed(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db, seats=10, booked=9)
    res = await client.post("/bookings", json=booking_body(dep))
    assert res.status_code == 409
    assert res.json() == {"detail": "Only 1 seat left on this date.", "code": "SEATS_UNAVAILABLE"}
    await db.execute(update(Departure).where(Departure.id == dep.id).values(status=DepartureStatus.closed))
    await db.commit()
    closed = await client.post("/bookings", json=booking_body(dep))
    assert closed.json()["code"] == "DEPARTURE_CLOSED"


async def test_terms_and_honeypot(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    assert (await client.post("/bookings", json=booking_body(dep, accept_terms=False))).status_code == 422
    assert (await client.post("/bookings", json=booking_body(dep, website="x"))).status_code == 422


async def test_concurrent_bookings_never_oversell(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db, seats=13, booked=10)  # 3 seats left

    async def attempt(i: int) -> int:
        body = booking_body(dep, adults=1, room_sharing="single", contact_phone=f"98765432{i:02d}")
        return (await client.post("/bookings", json=body)).status_code

    codes = await asyncio.gather(*[attempt(i) for i in range(10)])
    assert sorted(codes) == [201] * 3 + [409] * 7
    await db.refresh(dep)
    assert dep.booked_seats == 13
    assert dep.status == DepartureStatus.sold_out


async def test_expired_holds_are_released(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    await db.execute(
        update(Booking)
        .where(Booking.id == created["booking_id"])
        .values(hold_expires_at=utcnow() - timedelta(minutes=1))
    )
    await db.commit()
    assert await release_expired_holds() == 1
    await db.refresh(dep)
    assert dep.booked_seats == 0
    booking = await db.get(Booking, created["booking_id"], populate_existing=True)
    assert booking is not None
    assert booking.status == BookingStatus.cancelled

    # A late payment re-reserves the seats when they are still free.
    late = await pay(client, created)
    assert late.json()["status"] == "partially_paid"
    await db.refresh(dep)
    assert dep.booked_seats == 2


async def test_webhook_signature_idempotency_and_amount_check(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    event = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_hook1",
                    "order_id": created["razorpay_order_id"],
                    "amount": created["amount"],
                    "method": "upi",
                }
            }
        },
    }
    raw, headers = webhook(event)

    bad = await client.post("/webhooks/razorpay", content=raw, headers={**headers, "X-Razorpay-Signature": "bad"})
    assert bad.status_code == 400

    first = await client.post("/webhooks/razorpay", content=raw, headers=headers)
    second = await client.post("/webhooks/razorpay", content=raw, headers=headers)
    assert first.json() == second.json() == {"status": "processed"}
    booking = await db.get(Booking, created["booking_id"], populate_existing=True)
    assert booking is not None
    assert booking.amount_paid == created["amount_rupees"]
    assert booking.status == BookingStatus.partially_paid
    payments = (await db.scalars(select(Payment).where(Payment.booking_id == booking.id))).all()
    assert len(payments) == 1
    assert payments[0].method == "upi"

    # The Checkout callback arriving after the webhook is also a no-op.
    assert (await pay(client, created, "pay_hook1")).json()["amount_paid"] == created["amount_rupees"]

    # Tampered amount is flagged for staff.
    created2 = (await client.post("/bookings", json=booking_body(dep, contact_phone="9876500000"))).json()
    tampered = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_hook2",
                    "order_id": created2["razorpay_order_id"],
                    "amount": 100,
                    "method": "card",
                }
            }
        },
    }
    raw2, headers2 = webhook(tampered)
    await client.post("/webhooks/razorpay", content=raw2, headers=headers2)
    flagged = await db.get(Booking, created2["booking_id"], populate_existing=True)
    assert flagged is not None
    assert flagged.needs_attention


async def test_international_booking_includes_tcs(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db, region=Region.international)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    assert created["breakup"]["tcs"] == round(42000 * 0.05)


async def test_departed_trip_cannot_be_booked(client: httpx.AsyncClient, db: AsyncSession) -> None:
    dep = make_departure(start=today_ist())
    await make_package(db, departures=[dep])
    await db.commit()
    res = await client.post("/bookings", json=booking_body(dep))
    assert res.json()["code"] == "DEPARTURE_CLOSED"


async def test_failed_payment_and_unknown_events(client: httpx.AsyncClient, db: AsyncSession) -> None:
    _, dep = await setup(db)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    failed = {
        "event": "payment.failed",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_f",
                    "order_id": created["razorpay_order_id"],
                    "error_description": "Card declined",
                }
            }
        },
    }
    raw, headers = webhook(failed)
    assert (await client.post("/webhooks/razorpay", content=raw, headers=headers)).json() == {"status": "processed"}
    payment = await db.scalar(select(Payment).where(Payment.order_id == created["razorpay_order_id"]))
    assert payment is not None
    assert payment.status == "failed"

    raw, headers = webhook({"event": "refund.created", "payload": {}})
    assert (await client.post("/webhooks/razorpay", content=raw, headers=headers)).json() == {"status": "ignored"}
    raw, headers = webhook(
        {"event": "payment.captured", "payload": {"payment": {"entity": {"id": "p", "order_id": "x"}}}}
    )
    assert (
        (await client.post("/webhooks/razorpay", content=raw, headers=headers)).json()["status"].startswith("ignored")
    )


async def test_whatsapp_webhook(client: httpx.AsyncClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from pydantic import SecretStr

    monkeypatch.setattr(settings, "whatsapp_verify_token", SecretStr("verify-me"))
    ok = await client.get(
        "/webhooks/whatsapp",
        params={"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "12345"},
    )
    assert ok.status_code == 200
    assert ok.text == "12345"
    bad = await client.get("/webhooks/whatsapp", params={"hub.mode": "subscribe", "hub.verify_token": "nope"})
    assert bad.status_code == 403
    status = {"entry": [{"changes": [{"value": {"statuses": [{"id": "wamid.1", "status": "delivered"}]}}]}]}
    assert (await client.post("/webhooks/whatsapp", json=status)).json() == {"status": "ok"}


async def test_sales_team_is_notified(
    client: httpx.AsyncClient, db: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.integrations import email as email_module
    from app.services import notifications

    sent: list[email_module.Email] = []

    async def capture(message: email_module.Email) -> None:
        sent.append(message)

    monkeypatch.setattr(settings, "sales_notify_email", "sales@example.com")
    monkeypatch.setattr(notifications, "send_email", capture)
    await client.post("/enquiries", json={"name": "Asha Rao", "phone": "9876511111", "email": "asha@example.com"})
    assert {m.to[0] for m in sent} == {"asha@example.com", "sales@example.com"}
    assert "HH-ENQ-" in sent[0].html

    sent.clear()
    _, dep = await setup(db)
    created = (await client.post("/bookings", json=booking_body(dep))).json()
    await pay(client, created)
    customer = next(m for m in sent if m.to == ["rohan@example.com"])
    assert customer.attachments[0].filename.endswith(".pdf")
    assert customer.attachments[0].content.startswith(b"%PDF")
