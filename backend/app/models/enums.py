from __future__ import annotations

from enum import StrEnum


class Region(StrEnum):
    india = "india"
    international = "international"


class TourType(StrEnum):
    group = "group"
    private = "private"
    customisable = "customisable"


class MealPlan(StrEnum):
    veg = "veg"
    jain = "jain"
    veg_jain = "veg_jain"
    mixed = "mixed"


class PriceUnit(StrEnum):
    per_person_twin = "per_person_twin"
    per_couple = "per_couple"


class DepartureStatus(StrEnum):
    open = "open"
    filling_fast = "filling_fast"
    sold_out = "sold_out"
    closed = "closed"


class InclusionKind(StrEnum):
    inclusion = "inclusion"
    exclusion = "exclusion"


class TestimonialSource(StrEnum):
    site = "site"
    google = "google"


class BannerPlacement(StrEnum):
    home_hero = "home_hero"
    offers_page = "offers_page"


class DiscountType(StrEnum):
    flat = "flat"
    percent = "percent"


class EnquiryType(StrEnum):
    quick = "quick"
    package = "package"
    custom = "custom"
    contact = "contact"
    group = "group"
    booking = "booking"


class EnquiryStatus(StrEnum):
    new = "new"
    contacted = "contacted"
    quoted = "quoted"
    won = "won"
    lost = "lost"
    spam = "spam"


class RoomSharing(StrEnum):
    twin = "twin"
    triple = "triple"
    single = "single"


class PaymentMode(StrEnum):
    deposit = "deposit"
    full = "full"


class BookingStatus(StrEnum):
    pending_payment = "pending_payment"
    partially_paid = "partially_paid"
    confirmed = "confirmed"
    cancelled = "cancelled"
    refunded = "refunded"
    completed = "completed"


class PaymentStatus(StrEnum):
    created = "created"
    captured = "captured"
    failed = "failed"
    refunded = "refunded"


class PaymentKind(StrEnum):
    charge = "charge"
    refund = "refund"


class UserRole(StrEnum):
    admin = "admin"
    staff = "staff"
