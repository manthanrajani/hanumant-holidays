"""Public response schemas. Field names match the Next.js `src/lib/types.ts` contract."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import Field

from app.models.enums import DepartureStatus, MealPlan, PriceUnit, Region, TourType
from app.schemas.common import Schema


class ThemeOut(Schema):
    slug: str
    name: str
    icon: str
    package_count: int = 0


class Includes(Schema):
    flights: bool
    hotel: bool
    meals: bool
    transfers: bool
    sightseeing: bool


class PackageCardOut(Schema):
    slug: str = Field(examples=["kashmir-paradise-6-days"])
    code: str = Field(examples=["HH-KSH-06"])
    title: str = Field(examples=["Kashmir – Paradise on Earth"])
    region: Region
    tour_type: TourType
    themes: list[str] = Field(examples=[["honeymoon", "family"]])
    duration_days: int
    duration_nights: int
    route: list[str]
    includes: Includes
    base_price: int = Field(description="Whole rupees, per person on twin sharing", examples=[19999])
    original_price: int | None = Field(default=None, examples=[24999])
    price_unit: PriceUnit
    emi_from: int
    rating: float
    rating_count: int
    is_bestseller: bool
    meal_plan: MealPlan
    image: str
    next_departure: date | None = None
    seats_left: int | None = None


class DepartureOut(Schema):
    id: str
    start_date: date
    end_date: date
    price_twin: int
    price_triple: int
    price_single: int
    price_child: int = Field(description="Child with bed")
    price_child_no_bed: int
    price_infant: int
    total_seats: int
    seats_left: int
    status: DepartureStatus
    tags: list[str] = []


class ItineraryDayOut(Schema):
    day: int
    title: str
    description: str
    meals: list[Literal["B", "L", "D"]]
    overnight: str | None = None
    hotel_name: str | None = None
    activities: list[str] = []
    optional_activities: list[str] = []


class HotelOut(Schema):
    city: str
    name: str
    stars: int
    nights: int
    note: str | None = None


class FaqOut(Schema):
    question: str
    answer: str


class ImageOut(Schema):
    url: str
    alt: str
    width: int | None = None
    height: int | None = None
    blur_data_url: str | None = None


class CancellationSlab(Schema):
    days_before: int
    refund_percent: int


class CancellationPolicyOut(Schema):
    name: str
    slabs: list[CancellationSlab]
    terms: str


class SeoOut(Schema):
    title: str
    description: str
    og_image: str | None = None


class DestinationRef(Schema):
    slug: str
    name: str


class PackageDetailOut(PackageCardOut):
    summary: str
    description: str
    destinations: list[str] = Field(description="Destination slugs")
    destination_details: list[DestinationRef]
    start_city: str
    end_city: str
    highlights: list[str]
    is_featured_of_month: bool
    images: list[str]
    gallery: list[ImageOut]
    itinerary: list[ItineraryDayOut]
    inclusions: list[str]
    exclusions: list[str]
    hotels: list[HotelOut]
    departures: list[DepartureOut]
    faqs: list[FaqOut]
    cancellation_policy: CancellationPolicyOut | None = None
    seo: SeoOut
    updated_at: datetime


class FeaturedOut(Schema):
    trending: list[PackageCardOut]
    featured_of_month: PackageCardOut | None
    bestsellers: list[PackageCardOut]
    international: list[PackageCardOut]
    yatra: list[PackageCardOut]


class DestinationOut(Schema):
    slug: str
    name: str
    region: Region
    area: str
    country: str
    tagline: str
    description: str
    image: str
    gallery: list[str]
    best_time: str
    ideal_duration: str
    nearest_airport: str
    highlights: list[str]
    is_featured: bool
    package_count: int
    from_price: int | None = None


class DestinationDetailOut(DestinationOut):
    things_to_do: list[dict[str, object]]
    lat: float | None = None
    lng: float | None = None
    packages: list[PackageCardOut]
    seo: SeoOut


class GroupDepartureOut(DepartureOut):
    package_slug: str
    package_title: str
    image: str
    region: Region
    duration_days: int
    duration_nights: int
    themes: list[str]


class SuggestionOut(Schema):
    type: Literal["destination", "package"]
    title: str
    subtitle: str
    slug: str
    image: str


class TestimonialOut(Schema):
    name: str
    city: str
    tour: str
    package_slug: str | None = None
    rating: int
    title: str
    quote: str
    photo: str
    month: str
    source: str


class FaqItemOut(Schema):
    question: str
    answer: str


class BlogCardOut(Schema):
    slug: str
    title: str
    excerpt: str
    cover_image: str
    category: str
    tags: list[str]
    author_name: str
    reading_minutes: int
    published_at: datetime | None


class BlogPostOut(BlogCardOut):
    content: str
    related_packages: list[PackageCardOut]
    seo: SeoOut


class OfferOut(Schema):
    title: str
    subtitle: str
    image: str
    cta_text: str
    cta_url: str
    placement: str
    ends_at: datetime | None


class StatOut(Schema):
    value: int
    suffix: str = ""
    label: str


class BranchOut(Schema):
    city: str
    address: str
    phone: str


DEFAULT_CANCELLATION_POLICY = (
    "Cancelled within 2 days of booking: ₹500 per person is deducted.",
    "From 2 days after booking up to 30 days before departure: 25% of the total tour cost is deducted.",
    "29 to 15 days before departure: 30% of the tour cost per person is deducted.",
    "14 to 7 days before departure: 50% of the tour cost per person is deducted. "
    "A traveller who does not join the tour on the day of departure, for any reason, gets no refund.",
    "If we cancel the tour, the full amount paid is refunded, or the booking is moved to a later date.",
    "If the tour is disrupted by government orders or natural events, travellers are requested to follow "
    "the tour manager's decisions, and any extra costs are shared by all travellers.",
)


class PublicSettingsOut(Schema):
    name: str = "Hanumant Holidays"
    tagline: str = "Explore • Experience • Memories"
    phone: str = ""
    whatsapp: str = ""
    email: str = ""
    address: str = ""
    hours: str = ""
    socials: dict[str, str] = {}
    stats: list[StatOut] = []
    google_rating: float = 0
    google_reviews: int = 0
    branches: list[BranchOut] = []
    accreditations: list[str] = []
    gst_number: str = ""
    cancellation_policy: list[str] = Field(
        default_factory=lambda: list(DEFAULT_CANCELLATION_POLICY), description="Printed on every booking bill"
    )


class SitemapEntry(Schema):
    slug: str
    updated_at: datetime


class SitemapOut(Schema):
    packages: list[SitemapEntry]
    destinations: list[SitemapEntry]
    blog: list[SitemapEntry]
