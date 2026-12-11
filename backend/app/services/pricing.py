"""Pricing: the single source of truth for every amount the customer pays.

All money is whole rupees (int). Percentages are Decimals and every rounding is half-up.
The frontend never calculates final prices; it calls `/pricing/quote`.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal

from app.core.config import settings
from app.models import Coupon, Departure
from app.models.enums import DiscountType, Region, RoomSharing
from app.schemas.booking import PriceBreakup, PriceLine
from app.utils.text import round_rupees

BALANCE_DUE_DAYS = 21
HUNDRED = Decimal(100)

SHARING_LABEL = {
    RoomSharing.twin: "Adult (twin sharing)",
    RoomSharing.triple: "Adult (triple sharing)",
    RoomSharing.single: "Adult (single room)",
}


@dataclass(frozen=True)
class Party:
    room_sharing: RoomSharing
    adults: int
    children_with_bed: int = 0
    children_no_bed: int = 0
    infants: int = 0

    @property
    def seats(self) -> int:
        """Infants travel on a lap and do not take a seat."""
        return self.adults + self.children_with_bed + self.children_no_bed

    @property
    def paying_people(self) -> int:
        return self.seats


@dataclass(frozen=True)
class CouponResult:
    valid: bool
    discount: int
    message: str


def adult_price(dep: Departure, sharing: RoomSharing) -> int:
    return {
        RoomSharing.twin: dep.price_twin,
        RoomSharing.triple: dep.price_triple,
        RoomSharing.single: dep.price_single,
    }[sharing]


def evaluate_coupon(coupon: Coupon | None, *, package_id: str, subtotal: int, now: datetime) -> CouponResult:
    if coupon is None or not coupon.is_active:
        return CouponResult(False, 0, "This coupon code is not valid.")
    if coupon.valid_from and now < coupon.valid_from:
        return CouponResult(False, 0, "This coupon is not active yet.")
    if coupon.valid_to and now > coupon.valid_to:
        return CouponResult(False, 0, "This coupon has expired.")
    if coupon.usage_limit is not None and coupon.used_count >= coupon.usage_limit:
        return CouponResult(False, 0, "This coupon has been fully redeemed.")
    if coupon.applicable_package_ids and package_id not in coupon.applicable_package_ids:
        return CouponResult(False, 0, "This coupon does not apply to this tour.")
    if subtotal < coupon.min_amount:
        return CouponResult(False, 0, f"Add ₹{coupon.min_amount - subtotal:,} more to use this coupon.")

    if coupon.discount_type == DiscountType.percent:
        discount = round_rupees(Decimal(subtotal) * Decimal(coupon.value) / HUNDRED)
    else:
        discount = coupon.value
    if coupon.max_discount is not None:
        discount = min(discount, coupon.max_discount)
    discount = max(0, min(discount, subtotal))
    return CouponResult(True, discount, f"You save ₹{discount:,}.")


def tcs_amount(amount: int) -> int:
    """TCS on overseas tour packages: TCS_PERCENT up to the threshold, TCS_HIGH_PERCENT above it.

    Indian law applies the threshold per PAN per financial year; we cannot see a customer's earlier
    spends, so it is applied per booking and the final figure is confirmed on the tax invoice.
    """
    low = min(amount, settings.tcs_threshold)
    high = max(0, amount - settings.tcs_threshold)
    return round_rupees(
        Decimal(low) * settings.tcs_percent / HUNDRED + Decimal(high) * settings.tcs_high_percent / HUNDRED
    )


def compute(
    dep: Departure,
    *,
    region: Region,
    party: Party,
    today: date,
    discount: int = 0,
    coupon_code: str | None = None,
) -> PriceBreakup:
    lines: list[PriceLine] = []

    def add(label: str, qty: int, unit: int) -> None:
        if qty > 0:
            lines.append(PriceLine(label=label, quantity=qty, unit_price=unit, amount=qty * unit))

    add(SHARING_LABEL[party.room_sharing], party.adults, adult_price(dep, party.room_sharing))
    add("Child with bed", party.children_with_bed, dep.price_child_with_bed)
    add("Child without bed", party.children_no_bed, dep.price_child_no_bed)
    add("Infant (under 2)", party.infants, dep.price_infant)

    subtotal = sum(line.amount for line in lines)
    discount = max(0, min(discount, subtotal))
    taxable = subtotal - discount
    gst = round_rupees(Decimal(taxable) * settings.gst_percent / HUNDRED)
    tcs = tcs_amount(taxable + gst) if region == Region.international else 0
    total = taxable + gst + tcs

    balance_due_by = dep.start_date - timedelta(days=BALANCE_DUE_DAYS)
    if balance_due_by <= today:
        # Too close to departure for a part payment: the full amount is due now.
        deposit = total
        balance_due: date | None = None
    else:
        deposit = max(
            round_rupees(Decimal(total) * settings.deposit_percent / HUNDRED),
            settings.deposit_min_per_person * party.paying_people,
        )
        deposit = min(deposit, total)
        balance_due = balance_due_by if deposit < total else None

    tcs_percent = float(round(Decimal(tcs) * HUNDRED / Decimal(taxable + gst), 2)) if tcs else 0.0
    return PriceBreakup(
        lines=lines,
        subtotal=subtotal,
        discount=discount,
        coupon_code=coupon_code if discount else None,
        taxable_amount=taxable,
        gst_percent=float(settings.gst_percent),
        gst=gst,
        tcs_percent=tcs_percent,
        tcs=tcs,
        total=total,
        deposit_percent=float(settings.deposit_percent),
        deposit_amount=deposit,
        balance_amount=total - deposit,
        balance_due_by=balance_due,
        seats_required=party.seats,
    )


def cancellation_refund(slabs: list[dict[str, int]], amount_paid: int, days_before: int) -> int:
    """Refund for a cancellation `days_before` departure, using the best slab the customer qualifies for.

    Slabs look like [{"days_before": 45, "refund_percent": 90}, {"days_before": 30, "refund_percent": 75}, ...].
    """
    eligible = [s for s in slabs if days_before >= int(s["days_before"])]
    if not eligible or amount_paid <= 0:
        return 0
    best = max(eligible, key=lambda s: int(s["days_before"]))
    return round_rupees(Decimal(amount_paid) * Decimal(int(best["refund_percent"])) / HUNDRED)
