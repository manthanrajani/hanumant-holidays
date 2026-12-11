"""Admin panel request/response schemas."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import EmailStr, Field, field_validator, model_validator

from app.models.enums import (
    BannerPlacement,
    BookingStatus,
    DepartureStatus,
    DiscountType,
    EnquiryStatus,
    EnquiryType,
    MealPlan,
    PaymentKind,
    PaymentStatus,
    PriceUnit,
    Region,
    RoomSharing,
    TestimonialSource,
    TourType,
    UserRole,
)
from app.schemas.auth import check_password_strength
from app.schemas.common import Schema
from app.schemas.public import PublicSettingsOut
from app.utils.text import normalize_phone

SLUG = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


class Timestamps(Schema):
    created_at: datetime
    updated_at: datetime


class Seo(Schema):
    seo_title: str | None = Field(default=None, max_length=160)
    seo_description: str | None = Field(default=None, max_length=320)
    og_image_url: str | None = Field(default=None, max_length=500)


# ---------- themes ----------


class ThemeIn(Schema):
    slug: str | None = Field(default=None, max_length=60, pattern=SLUG)
    name: str = Field(min_length=2, max_length=80)
    icon: str = Field(default="Sparkles", max_length=40)
    description: str = ""
    sort_order: int = 0
    is_published: bool = True


class ThemeAdminOut(ThemeIn, Timestamps):
    id: uuid.UUID
    slug: str


# ---------- destinations ----------


class DestinationIn(Seo):
    slug: str | None = Field(default=None, max_length=80, pattern=SLUG)
    name: str = Field(min_length=2, max_length=120)
    region: Region
    area: str = Field(default="", max_length=120)
    country: str = Field(default="India", max_length=80)
    tagline: str = Field(default="", max_length=200)
    description: str = ""
    image: str = Field(default="", max_length=500)
    gallery: list[str] = Field(default_factory=list, max_length=30)
    best_time: str = Field(default="", max_length=200)
    ideal_duration: str = Field(default="", max_length=80)
    nearest_airport: str = Field(default="", max_length=120)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    highlights: list[str] = Field(default_factory=list, max_length=20)
    things_to_do: list[dict[str, Any]] = Field(default_factory=list, max_length=30)
    is_featured: bool = False
    is_published: bool = True
    sort_order: int = 0


class DestinationAdminOut(DestinationIn, Timestamps):
    id: uuid.UUID
    slug: str


# ---------- packages ----------


class ImageIn(Schema):
    url: str = Field(max_length=500)
    alt: str = Field(default="", max_length=200)
    width: int | None = None
    height: int | None = None
    blur_data_url: str | None = Field(default=None, max_length=4000)


class ImageAdminOut(ImageIn):
    id: uuid.UUID
    sort_order: int


class ItineraryDayIn(Schema):
    title: str = Field(min_length=2, max_length=200)
    description: str = ""
    meals: list[Literal["B", "L", "D"]] = Field(default_factory=list)
    overnight_city: str | None = Field(default=None, max_length=120)
    hotel_name: str | None = Field(default=None, max_length=160)
    activities: list[str] = Field(default_factory=list, max_length=20)
    optional_activities: list[str] = Field(default_factory=list, max_length=20)


class ItineraryDayAdminOut(ItineraryDayIn):
    id: uuid.UUID
    day_number: int


class HotelIn(Schema):
    city: str = Field(max_length=120)
    hotel_name: str = Field(max_length=160)
    star_category: int = Field(default=3, ge=1, le=7)
    nights: int = Field(default=1, ge=0, le=60)
    note: str | None = Field(default="or similar", max_length=120)


class FaqIn(Schema):
    question: str = Field(min_length=3, max_length=300)
    answer: str = Field(min_length=1)


class PackageIn(Seo):
    slug: str | None = Field(default=None, max_length=120, pattern=SLUG)
    code: str = Field(min_length=3, max_length=24, pattern=r"^[A-Z0-9-]+$", examples=["HH-KSH-06"])
    title: str = Field(min_length=3, max_length=200)
    summary: str = Field(default="", max_length=1000)
    description: str = ""
    region: Region
    tour_type: TourType
    duration_days: int = Field(ge=1, le=60)
    duration_nights: int = Field(ge=0, le=60)
    route: list[str] = Field(default_factory=list, max_length=30)
    start_city: str = Field(default="", max_length=80)
    end_city: str = Field(default="", max_length=80)
    highlights: list[str] = Field(default_factory=list, max_length=20)
    includes_flights: bool = False
    includes_hotel: bool = True
    includes_meals: bool = True
    includes_transfers: bool = True
    includes_sightseeing: bool = True
    meal_plan: MealPlan = MealPlan.veg
    base_price: int = Field(ge=0, le=10_000_000)
    original_price: int | None = Field(default=None, ge=0, le=10_000_000)
    price_unit: PriceUnit = PriceUnit.per_person_twin
    rating_avg: float = Field(default=0, ge=0, le=5)
    rating_count: int = Field(default=0, ge=0)
    is_featured: bool = False
    is_bestseller: bool = False
    is_featured_of_month: bool = False
    is_published: bool = False
    sort_order: int = 0
    cancellation_policy_id: uuid.UUID | None = None
    destination_ids: list[uuid.UUID] = Field(default_factory=list, max_length=20)
    theme_ids: list[uuid.UUID] = Field(default_factory=list, max_length=20)
    images: list[ImageIn] = Field(default_factory=list, max_length=40)
    itinerary: list[ItineraryDayIn] = Field(default_factory=list, max_length=60)
    inclusions: list[str] = Field(default_factory=list, max_length=40)
    exclusions: list[str] = Field(default_factory=list, max_length=40)
    hotels: list[HotelIn] = Field(default_factory=list, max_length=30)
    faqs: list[FaqIn] = Field(default_factory=list, max_length=30)

    @model_validator(mode="after")
    def _consistent(self) -> PackageIn:
        if abs(self.duration_days - self.duration_nights) > 1:
            raise ValueError("Days and nights should differ by at most 1")
        if self.original_price is not None and self.original_price <= self.base_price:
            raise ValueError("Original (strike-through) price must be higher than the base price")
        if self.is_published and not self.images:
            raise ValueError("Add at least one image before publishing")
        return self


class PackageAdminRow(Schema):
    id: uuid.UUID
    slug: str
    code: str
    title: str
    region: Region
    tour_type: TourType
    duration_days: int
    base_price: int
    cover_image: str
    is_published: bool
    is_bestseller: bool
    upcoming_departures: int
    next_departure: date | None
    updated_at: datetime


class PackageAdminOut(PackageIn, Timestamps):
    id: uuid.UUID
    slug: str
    cover_image: str
    images: list[ImageAdminOut]  # type: ignore[assignment]
    itinerary: list[ItineraryDayAdminOut]  # type: ignore[assignment]


class PublishIn(Schema):
    is_published: bool


class ReorderIn(Schema):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=100)


class DepartureIn(Schema):
    start_date: date
    end_date: date | None = Field(default=None, description="Defaults to start + duration - 1")
    total_seats: int = Field(ge=1, le=500)
    price_twin: int = Field(ge=0)
    price_triple: int = Field(ge=0)
    price_single: int = Field(ge=0)
    price_child_with_bed: int = Field(ge=0)
    price_child_no_bed: int = Field(ge=0)
    price_infant: int = Field(default=0, ge=0)
    tags: list[str] = Field(default_factory=list, max_length=10)
    closed: bool = Field(default=False, description="Stop taking bookings for this date")


class DepartureUpdate(Schema):
    start_date: date | None = None
    end_date: date | None = None
    total_seats: int | None = Field(default=None, ge=1, le=500)
    price_twin: int | None = Field(default=None, ge=0)
    price_triple: int | None = Field(default=None, ge=0)
    price_single: int | None = Field(default=None, ge=0)
    price_child_with_bed: int | None = Field(default=None, ge=0)
    price_child_no_bed: int | None = Field(default=None, ge=0)
    price_infant: int | None = Field(default=None, ge=0)
    tags: list[str] | None = None
    closed: bool | None = None


class DepartureAdminOut(Schema):
    id: uuid.UUID
    package_id: uuid.UUID
    start_date: date
    end_date: date
    total_seats: int
    booked_seats: int
    seats_left: int
    price_twin: int
    price_triple: int
    price_single: int
    price_child_with_bed: int
    price_child_no_bed: int
    price_infant: int
    status: DepartureStatus
    tags: list[str]


# ---------- other content ----------


class TestimonialIn(Schema):
    customer_name: str = Field(min_length=2, max_length=120)
    city: str = Field(default="", max_length=80)
    package_id: uuid.UUID | None = None
    tour_name: str = Field(default="", max_length=200)
    rating: int = Field(ge=1, le=5)
    title: str = Field(default="", max_length=200)
    body: str = Field(min_length=5, max_length=3000)
    photo_url: str = Field(default="", max_length=500)
    travel_month: str = Field(default="", max_length=20)
    is_featured: bool = False
    is_published: bool = True
    source: TestimonialSource = TestimonialSource.site
    sort_order: int = 0


class TestimonialAdminOut(TestimonialIn, Timestamps):
    id: uuid.UUID


class FaqItemIn(Schema):
    scope: str = Field(default="general", max_length=40, pattern=r"^[a-z0-9_-]+$")
    question: str = Field(min_length=3, max_length=300)
    answer: str = Field(min_length=1)
    sort_order: int = 0
    is_published: bool = True


class FaqAdminOut(FaqItemIn, Timestamps):
    id: uuid.UUID


class BlogPostIn(Seo):
    slug: str | None = Field(default=None, max_length=140, pattern=SLUG)
    title: str = Field(min_length=3, max_length=200)
    excerpt: str = Field(default="", max_length=500)
    content: str = ""
    cover_image: str = Field(default="", max_length=500)
    category: str = Field(default="travel-tips", max_length=60)
    tags: list[str] = Field(default_factory=list, max_length=20)
    author_name: str = Field(default="Hanumant Holidays", max_length=120)
    reading_minutes: int = Field(default=3, ge=1, le=120)
    published_at: datetime | None = None
    related_package_slugs: list[str] = Field(default_factory=list, max_length=10)
    is_published: bool = False


class BlogPostAdminOut(BlogPostIn, Timestamps):
    id: uuid.UUID
    slug: str


class BannerIn(Schema):
    title: str = Field(min_length=2, max_length=160)
    subtitle: str = Field(default="", max_length=300)
    image: str = Field(default="", max_length=500)
    cta_text: str = Field(default="", max_length=60)
    cta_url: str = Field(default="", max_length=300)
    placement: BannerPlacement = BannerPlacement.offers_page
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    is_published: bool = True
    sort_order: int = 0

    @model_validator(mode="after")
    def _window(self) -> BannerIn:
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValueError("End time must be after the start time")
        return self


class BannerAdminOut(BannerIn, Timestamps):
    id: uuid.UUID


class CouponIn(Schema):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Z0-9_-]+$")
    description: str = Field(default="", max_length=300)
    discount_type: DiscountType
    value: int = Field(gt=0)
    max_discount: int | None = Field(default=None, gt=0)
    min_amount: int = Field(default=0, ge=0)
    valid_from: datetime | None = None
    valid_to: datetime | None = None
    usage_limit: int | None = Field(default=None, gt=0)
    applicable_package_ids: list[str] = Field(default_factory=list)
    is_active: bool = True

    @field_validator("code", mode="before")
    @classmethod
    def _upper(cls, v: Any) -> Any:
        return v.strip().upper() if isinstance(v, str) else v

    @model_validator(mode="after")
    def _percent(self) -> CouponIn:
        if self.discount_type == DiscountType.percent and self.value > 100:
            raise ValueError("A percentage discount cannot exceed 100")
        return self


class CouponAdminOut(CouponIn, Timestamps):
    id: uuid.UUID
    used_count: int


class CancellationPolicyIn(Schema):
    name: str = Field(min_length=2, max_length=120)
    slabs: list[dict[str, int]] = Field(default_factory=list, max_length=20)
    terms: str = ""

    @field_validator("slabs")
    @classmethod
    def _slabs(cls, v: list[dict[str, int]]) -> list[dict[str, int]]:
        for slab in v:
            if set(slab) != {"days_before", "refund_percent"}:
                raise ValueError("Each slab needs days_before and refund_percent")
            if not 0 <= slab["refund_percent"] <= 100 or slab["days_before"] < 0:
                raise ValueError("refund_percent must be 0–100 and days_before ≥ 0")
        return sorted(v, key=lambda s: -s["days_before"])


class CancellationPolicyAdminOut(CancellationPolicyIn, Timestamps):
    id: uuid.UUID


# ---------- users ----------


class UserCreate(Schema):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=20)
    role: UserRole = UserRole.staff
    password: str = Field(max_length=200)

    @field_validator("password")
    @classmethod
    def _strong(cls, v: str) -> str:
        return check_password_strength(v)


class UserUpdate(Schema):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    phone: str | None = Field(default=None, max_length=20)
    role: UserRole | None = None
    is_active: bool | None = None


class PasswordResetIn(Schema):
    password: str = Field(max_length=200)

    @field_validator("password")
    @classmethod
    def _strong(cls, v: str) -> str:
        return check_password_strength(v)


# ---------- enquiries (CRM) ----------


class EnquiryRow(Schema):
    id: uuid.UUID
    reference_id: str
    type: EnquiryType
    status: EnquiryStatus
    name: str
    phone: str
    email: str | None
    package_title: str | None
    destination: str | None
    travel_month: str | None
    travellers: int
    assigned_to_name: str | None
    follow_up_at: datetime | None
    source_page: str | None
    utm_source: str | None
    created_at: datetime


class EnquiryNoteOut(Schema):
    id: uuid.UUID
    body: str
    author_name: str | None
    created_at: datetime


class EnquiryDetail(EnquiryRow):
    city: str | None
    package_id: uuid.UUID | None
    package_slug: str | None
    destinations: list[str]
    travel_date_from: date | None
    travel_date_to: date | None
    adults: int | None
    children: int
    child_ages: list[int]
    infants: int
    budget_per_person: int | None
    hotel_category: str | None
    meal_preference: str | None
    interests: list[str]
    occasion: str | None
    message: str | None
    preferred_contact_time: str | None
    extra: dict[str, Any]
    utm_medium: str | None
    utm_campaign: str | None
    assigned_to_id: uuid.UUID | None
    lost_reason: str | None
    notes: list[EnquiryNoteOut]
    updated_at: datetime


class EnquiryUpdate(Schema):
    status: EnquiryStatus | None = None
    assigned_to_id: uuid.UUID | None = None
    follow_up_at: datetime | None = None
    lost_reason: str | None = Field(default=None, max_length=300)


class NoteIn(Schema):
    body: str = Field(min_length=1, max_length=4000)


# ---------- bookings ----------


class BookingRow(Schema):
    id: uuid.UUID
    booking_ref: str
    status: BookingStatus
    package_title: str
    start_date: date
    contact_name: str
    contact_phone: str
    travellers_count: int
    amount_total: int
    amount_paid: int
    amount_due: int
    needs_attention: bool
    created_at: datetime


class TravellerAdminOut(Schema):
    id: uuid.UUID
    full_name: str
    gender: str | None
    age: int | None
    dob: date | None
    id_type: str | None
    id_number_masked: str | None
    meal_preference: str | None


class PaymentAdminOut(Schema):
    id: uuid.UUID
    kind: PaymentKind
    provider: str
    order_id: str | None
    payment_id: str | None
    refund_id: str | None
    amount: int
    status: PaymentStatus
    method: str | None
    paid_at: datetime | None
    created_at: datetime


class BookingDetail(BookingRow):
    package_id: uuid.UUID
    package_slug: str
    departure_id: uuid.UUID
    end_date: date
    contact_email: str
    room_sharing: RoomSharing
    adults: int
    children_with_bed: int
    children_no_bed: int
    infants: int
    price_breakup: dict[str, Any]
    amount_refunded: int
    payment_mode: str
    hold_expires_at: datetime | None
    coupon_code: str | None
    notes: str | None
    travellers: list[TravellerAdminOut]
    payments: list[PaymentAdminOut]
    suggested_refund: int | None = Field(description="Refund the cancellation policy allows if cancelled today")
    updated_at: datetime


class BookingUpdate(Schema):
    status: Literal["confirmed", "cancelled", "completed"] | None = None
    notes: str | None = Field(default=None, max_length=4000)
    needs_attention: bool | None = None
    cancel_reason: str | None = Field(default=None, max_length=300)


class RefundIn(Schema):
    amount: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=300)


# ---------- booking slips (office bookings with a printable bill) ----------

SlipPaymentMode = Literal["cash", "upi", "online", "bank_transfer", "card", "cheque"]
MAX_SLIP_PAYMENTS = 4


class SlipPayment(Schema):
    amount: int = Field(gt=0, le=100_000_000)
    mode: SlipPaymentMode = "cash"
    paid_on: date | None = None
    note: str | None = Field(default=None, max_length=80)


TravelClass = Literal["ac", "non_ac"]
SlipGender = Literal["M", "F"]


# Verhoeff check digit, used by every Aadhaar number (the 12th digit).
_VERHOEFF_D = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 2, 3, 4, 0, 6, 7, 8, 9, 5),
    (2, 3, 4, 0, 1, 7, 8, 9, 5, 6),
    (3, 4, 0, 1, 2, 8, 9, 5, 6, 7),
    (4, 0, 1, 2, 3, 9, 5, 6, 7, 8),
    (5, 9, 8, 7, 6, 0, 4, 3, 2, 1),
    (6, 5, 9, 8, 7, 1, 0, 4, 3, 2),
    (7, 6, 5, 9, 8, 2, 1, 0, 4, 3),
    (8, 7, 6, 5, 9, 3, 2, 1, 0, 4),
    (9, 8, 7, 6, 5, 4, 3, 2, 1, 0),
)
_VERHOEFF_P = (
    (0, 1, 2, 3, 4, 5, 6, 7, 8, 9),
    (1, 5, 7, 6, 2, 8, 3, 0, 9, 4),
    (5, 8, 0, 3, 7, 9, 6, 1, 4, 2),
    (8, 9, 1, 6, 0, 4, 3, 5, 2, 7),
    (9, 4, 5, 3, 1, 2, 6, 8, 7, 0),
    (4, 2, 8, 6, 5, 7, 3, 9, 0, 1),
    (2, 7, 9, 3, 8, 0, 6, 4, 1, 5),
    (7, 0, 4, 6, 9, 1, 3, 2, 5, 8),
)


def is_valid_aadhaar(digits: str) -> bool:
    """12 digits, not starting with 0 or 1, with a correct Verhoeff check digit."""
    if len(digits) != 12 or not digits.isdigit() or digits[0] in "01":
        return False
    c = 0
    for i, ch in enumerate(reversed(digits)):
        c = _VERHOEFF_D[c][_VERHOEFF_P[i % 8][int(ch)]]
    return c == 0


class SlipPassenger(Schema):
    name: str = Field(min_length=2, max_length=80)
    gender: SlipGender | None = None
    age: int | None = Field(default=None, ge=0, le=120)
    aadhaar: str | None = Field(default=None, description="Aadhaar card number, 12 digits", examples=["2341 2341 2346"])

    @field_validator("name", mode="before")
    @classmethod
    def _strip(cls, v: object) -> object:
        return " ".join(v.split()) if isinstance(v, str) else v

    @field_validator("aadhaar", mode="before")
    @classmethod
    def _aadhaar(cls, v: object) -> object:
        if not isinstance(v, str):
            return v
        digits = "".join(v.split()).replace("-", "")
        if not digits:
            return None
        if not is_valid_aadhaar(digits):
            raise ValueError("Enter a valid 12-digit Aadhaar number")
        return digits


class BookingSlipIn(Schema):
    package_id: uuid.UUID | None = None
    tour_name: str = Field(min_length=2, max_length=160)
    customer_name: str = Field(min_length=2, max_length=80)
    mobile: str = Field(examples=["98765 43210"])
    booking_date: date
    tour_date: date | None = None
    adults: int = Field(ge=1, le=500)
    children: int = Field(default=0, ge=0, le=500)
    adult_price: int = Field(ge=0, le=10_000_000, description="Package amount per adult, in rupees")
    child_price: int = Field(default=0, ge=0, le=10_000_000, description="Package amount per child, in rupees")
    payments: list[SlipPayment] = Field(default_factory=list, max_length=MAX_SLIP_PAYMENTS)
    notes: str | None = Field(default=None, max_length=2000, description="Printed on the bill")
    alt_mobile: str | None = Field(default=None, description="Second number for the booking, optional")
    train_class: TravelClass | None = Field(default=None, description="None when the tour is not by train")
    room_type: TravelClass | None = Field(default=None, description="Hotel room: AC or non-AC")
    room_share_min: int | None = Field(default=None, ge=1, le=10, description="Persons per room, from")
    room_share_max: int | None = Field(default=None, ge=1, le=10, description="Persons per room, up to")
    passengers: list[SlipPassenger] = Field(default_factory=list, max_length=200)

    @field_validator("tour_name", "customer_name", mode="before")
    @classmethod
    def _strip(cls, v: object) -> object:
        return " ".join(v.split()) if isinstance(v, str) else v

    @field_validator("mobile")
    @classmethod
    def _mobile(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("alt_mobile", mode="before")
    @classmethod
    def _alt_mobile(cls, v: object) -> object:
        if isinstance(v, str) and not v.strip():
            return None
        return normalize_phone(v) if isinstance(v, str) else v

    @field_validator("notes", mode="before")
    @classmethod
    def _notes(cls, v: object) -> object:
        return (v.strip() or None) if isinstance(v, str) else v

    @property
    def amount_total(self) -> int:
        return self.adults * self.adult_price + self.children * self.child_price

    @property
    def amount_paid(self) -> int:
        return sum(p.amount for p in self.payments)

    @model_validator(mode="after")
    def _children_priced(self) -> BookingSlipIn:
        if self.children and not self.child_price:
            raise ValueError("Enter the package amount per child")
        if self.amount_paid > self.amount_total:
            raise ValueError("Payments received add up to more than the total amount")
        if self.room_share_min and self.room_share_max and self.room_share_min > self.room_share_max:
            raise ValueError("Persons per room: the first number can't be more than the second")
        if self.alt_mobile and self.alt_mobile == self.mobile:
            self.alt_mobile = None
        return self


class BookingSlipRow(Schema):
    id: uuid.UUID
    slip_no: int
    customer_name: str
    mobile: str
    tour_name: str
    booking_date: date
    tour_date: date | None
    adults: int
    children: int
    amount_total: int
    amount_paid: int
    amount_due: int
    created_at: datetime


class BookingSlipOut(BookingSlipRow):
    package_id: uuid.UUID | None
    package_title: str | None
    adult_price: int
    child_price: int
    payments: list[SlipPayment]
    notes: str | None
    alt_mobile: str | None
    train_class: TravelClass | None
    room_type: TravelClass | None
    room_share_min: int | None
    room_share_max: int | None
    passengers: list[SlipPassenger]
    bill_url: str = Field(description="Public link to the PDF bill, for sending to the customer")
    booking_form_url: str = Field(
        description="Public link to the PDF booking form (passengers and cancellation policy)"
    )
    created_by_name: str | None
    updated_at: datetime


class NextSlipNo(Schema):
    next_slip_no: int


# ---------- dashboard, settings, audit, uploads ----------


class CountByKey(Schema):
    key: str
    count: int


class TopPackage(Schema):
    package_id: uuid.UUID
    title: str
    slug: str
    enquiries: int
    bookings: int
    revenue: int


class UpcomingDeparture(Schema):
    departure_id: uuid.UUID
    package_title: str
    start_date: date
    total_seats: int
    booked_seats: int
    status: DepartureStatus


class DashboardOut(Schema):
    date_from: date
    date_to: date
    enquiries_today: int
    enquiries_7d: int
    enquiries_30d: int
    enquiries_in_range: int
    enquiries_won: int
    conversion_rate: float = Field(description="Won ÷ non-spam enquiries in range, as a percentage")
    follow_ups_due: int
    bookings_in_range: int
    revenue_in_range: int = Field(description="Captured payments minus refunds, rupees")
    pending_payment_holds: int
    bookings_needing_attention: int
    enquiries_by_status: list[CountByKey]
    enquiries_by_source: list[CountByKey]
    enquiries_by_day: list[CountByKey]
    top_packages: list[TopPackage]
    upcoming_departures: list[UpcomingDeparture]


class SettingsIn(PublicSettingsOut):
    @field_validator("cancellation_policy")
    @classmethod
    def _policy(cls, v: list[str]) -> list[str]:
        rules = [" ".join(rule.split()) for rule in v if rule.strip()]
        if len(rules) > 20:
            raise ValueError("Keep the cancellation policy to 20 points or fewer")
        if any(len(rule) > 400 for rule in rules):
            raise ValueError("Each cancellation point must be 400 characters or fewer")
        return rules


class AuditLogOut(Schema):
    id: uuid.UUID
    user_id: uuid.UUID | None
    user_name: str | None
    action: str
    entity: str
    entity_id: str | None
    summary: str | None
    diff: dict[str, Any]
    created_at: datetime


class UploadOut(Schema):
    url: str
    width: int
    height: int
    blur_data_url: str
