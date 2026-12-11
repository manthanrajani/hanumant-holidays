from datetime import UTC, date, datetime, timedelta

import pytest

from app.models import Coupon, Departure
from app.models.enums import DiscountType, Region, RoomSharing
from app.services import pricing
from app.services.pricing import Party, cancellation_refund, compute, evaluate_coupon, tcs_amount

TODAY = date(2027, 1, 1)
NOW = datetime(2027, 1, 1, tzinfo=UTC)


def dep(start: date = date(2027, 4, 1), twin: int = 20000) -> Departure:
    return Departure(
        start_date=start,
        end_date=start + timedelta(days=5),
        total_seats=20,
        booked_seats=0,
        price_twin=twin,
        price_triple=18800,
        price_single=27600,
        price_child_with_bed=14400,
        price_child_no_bed=12000,
        price_infant=1000,
    )


def test_twin_sharing_two_adults_with_gst() -> None:
    b = compute(dep(), region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert b.subtotal == 40000
    assert b.gst == 2000  # 5%
    assert b.tcs == 0
    assert b.total == 42000
    assert b.seats_required == 2
    assert [line.label for line in b.lines] == ["Adult (twin sharing)"]


@pytest.mark.parametrize(
    ("sharing", "adults", "unit"),
    [(RoomSharing.twin, 2, 20000), (RoomSharing.triple, 3, 18800), (RoomSharing.single, 1, 27600)],
)
def test_sharing_prices(sharing: RoomSharing, adults: int, unit: int) -> None:
    b = compute(dep(), region=Region.india, party=Party(sharing, adults), today=TODAY)
    assert b.lines[0].unit_price == unit
    assert b.subtotal == unit * adults


def test_children_and_infants() -> None:
    party = Party(RoomSharing.twin, 2, children_with_bed=1, children_no_bed=1, infants=1)
    b = compute(dep(), region=Region.india, party=party, today=TODAY)
    assert b.subtotal == 40000 + 14400 + 12000 + 1000
    assert b.seats_required == 4  # infants travel on a lap
    assert len(b.lines) == 4


def test_gst_rounds_half_up() -> None:
    b = compute(dep(twin=19999), region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert b.subtotal == 39998
    assert b.gst == 2000  # 1999.9 → 2000


def test_international_adds_tcs_on_amount_including_gst() -> None:
    b = compute(dep(twin=50000), region=Region.international, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert b.gst == 5000
    assert b.tcs == 5250  # 5% of 105000
    assert b.total == 100000 + 5000 + 5250
    assert b.tcs_percent == 5.0


def test_tcs_high_rate_above_threshold() -> None:
    assert tcs_amount(1_000_000) == 50_000
    assert tcs_amount(1_200_000) == 50_000 + 40_000  # 20% on the 2 lakh above ₹10 lakh


def test_deposit_is_percentage_or_minimum_per_person() -> None:
    b = compute(dep(), region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert b.deposit_amount == 10500  # 25% of 42000 beats 2 × 5000
    assert b.balance_amount == 31500
    assert b.balance_due_by == date(2027, 3, 11)

    cheap = compute(dep(twin=8000), region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert cheap.deposit_amount == 10000  # minimum ₹5,000 per person wins


def test_full_payment_required_close_to_departure() -> None:
    soon = dep(start=TODAY + timedelta(days=20))
    b = compute(soon, region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY)
    assert b.deposit_amount == b.total
    assert b.balance_amount == 0
    assert b.balance_due_by is None


def test_discount_applies_before_tax() -> None:
    b = compute(
        dep(), region=Region.india, party=Party(RoomSharing.twin, 2), today=TODAY, discount=4000, coupon_code="X"
    )
    assert b.taxable_amount == 36000
    assert b.gst == 1800
    assert b.total == 37800
    assert b.coupon_code == "X"


def coupon(**kw: object) -> Coupon:
    base: dict[str, object] = {
        "code": "SAVE",
        "discount_type": DiscountType.percent,
        "value": 10,
        "max_discount": None,
        "min_amount": 0,
        "valid_from": None,
        "valid_to": None,
        "usage_limit": None,
        "used_count": 0,
        "applicable_package_ids": [],
        "is_active": True,
    }
    base.update(kw)
    return Coupon(**base)


def test_percent_coupon_with_cap() -> None:
    r = evaluate_coupon(coupon(value=10, max_discount=2500), package_id="p", subtotal=40000, now=NOW)
    assert r.valid
    assert r.discount == 2500


def test_flat_coupon_never_exceeds_subtotal() -> None:
    r = evaluate_coupon(coupon(discount_type=DiscountType.flat, value=99999), package_id="p", subtotal=5000, now=NOW)
    assert r.discount == 5000


@pytest.mark.parametrize(
    ("kw", "subtotal", "message"),
    [
        ({"is_active": False}, 40000, "not valid"),
        ({"valid_to": NOW - timedelta(days=1)}, 40000, "expired"),
        ({"valid_from": NOW + timedelta(days=1)}, 40000, "not active yet"),
        ({"usage_limit": 5, "used_count": 5}, 40000, "fully redeemed"),
        ({"applicable_package_ids": ["other"]}, 40000, "does not apply"),
        ({"min_amount": 50000}, 40000, "more to use"),
    ],
)
def test_coupon_rejections(kw: dict[str, object], subtotal: int, message: str) -> None:
    r = evaluate_coupon(coupon(**kw), package_id="p", subtotal=subtotal, now=NOW)
    assert not r.valid
    assert r.discount == 0
    assert message in r.message


def test_missing_coupon() -> None:
    assert not evaluate_coupon(None, package_id="p", subtotal=1, now=NOW).valid


SLABS = [
    {"days_before": 45, "refund_percent": 90},
    {"days_before": 30, "refund_percent": 75},
    {"days_before": 15, "refund_percent": 50},
]


@pytest.mark.parametrize(("days", "expected"), [(60, 9000), (45, 9000), (44, 7500), (20, 5000), (10, 0)])
def test_cancellation_refund(days: int, expected: int) -> None:
    assert cancellation_refund(SLABS, 10000, days) == expected


def test_cancellation_refund_nothing_paid() -> None:
    assert cancellation_refund(SLABS, 0, 90) == 0


def test_adult_price_lookup() -> None:
    assert pricing.adult_price(dep(), RoomSharing.single) == 27600
