"""Catalogue and website content."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Computed,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Table,
    Text,
    Uuid,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, SeoMixin, TimestampMixin, str_enum
from app.models.enums import (
    BannerPlacement,
    DepartureStatus,
    DiscountType,
    InclusionKind,
    MealPlan,
    PriceUnit,
    Region,
    TestimonialSource,
    TourType,
)

package_destinations = Table(
    "package_destinations",
    Base.metadata,
    Column("package_id", Uuid, ForeignKey("packages.id", ondelete="CASCADE"), primary_key=True),
    Column("destination_id", Uuid, ForeignKey("destinations.id", ondelete="CASCADE"), primary_key=True),
    Column("sort_order", SmallInteger, nullable=False, server_default="0"),
    Index("ix_package_destinations_destination_id", "destination_id"),
)

package_themes = Table(
    "package_themes",
    Base.metadata,
    Column("package_id", Uuid, ForeignKey("packages.id", ondelete="CASCADE"), primary_key=True),
    Column("theme_id", Uuid, ForeignKey("themes.id", ondelete="CASCADE"), primary_key=True),
    Index("ix_package_themes_theme_id", "theme_id"),
)


class Destination(IdMixin, TimestampMixin, SeoMixin, Base):
    __tablename__ = "destinations"

    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    region: Mapped[Region] = mapped_column(str_enum(Region, "region"))
    area: Mapped[str] = mapped_column(String(120), default="")  # state or country
    country: Mapped[str] = mapped_column(String(80), default="India")
    tagline: Mapped[str] = mapped_column(String(200), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    image: Mapped[str] = mapped_column(String(500), default="")
    gallery: Mapped[list[str]] = mapped_column(JSONB, default=list)
    best_time: Mapped[str] = mapped_column(String(200), default="")
    ideal_duration: Mapped[str] = mapped_column(String(80), default="")
    nearest_airport: Mapped[str] = mapped_column(String(120), default="")
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)
    highlights: Mapped[list[str]] = mapped_column(JSONB, default=list)
    things_to_do: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    packages: Mapped[list[Package]] = relationship(
        secondary=package_destinations, back_populates="destinations", viewonly=True
    )

    __table_args__ = (
        Index("ix_destinations_name_trgm", "name", postgresql_using="gin", postgresql_ops={"name": "gin_trgm_ops"}),
        Index("ix_destinations_region_published", "region", "is_published"),
    )


class Theme(IdMixin, TimestampMixin, Base):
    __tablename__ = "themes"

    slug: Mapped[str] = mapped_column(String(60), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    icon: Mapped[str] = mapped_column(String(40), default="Sparkles")  # lucide icon name
    description: Mapped[str] = mapped_column(Text, default="")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)


class CancellationPolicy(IdMixin, TimestampMixin, Base):
    __tablename__ = "cancellation_policies"

    name: Mapped[str] = mapped_column(String(120))
    # [{"days_before": 30, "refund_percent": 75}, ...] sorted by days_before desc
    slabs: Mapped[list[dict[str, int]]] = mapped_column(JSONB, default=list)
    terms: Mapped[str] = mapped_column(Text, default="")


class Package(IdMixin, TimestampMixin, SeoMixin, Base):
    __tablename__ = "packages"

    slug: Mapped[str] = mapped_column(String(120), unique=True)
    code: Mapped[str] = mapped_column(String(24), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    summary: Mapped[str] = mapped_column(Text, default="")
    description: Mapped[str] = mapped_column(Text, default="")
    region: Mapped[Region] = mapped_column(str_enum(Region, "region"))
    tour_type: Mapped[TourType] = mapped_column(str_enum(TourType, "tour_type"))
    duration_days: Mapped[int] = mapped_column(SmallInteger)
    duration_nights: Mapped[int] = mapped_column(SmallInteger)
    route: Mapped[list[str]] = mapped_column(ARRAY(String(80)), default=list)
    start_city: Mapped[str] = mapped_column(String(80), default="")
    end_city: Mapped[str] = mapped_column(String(80), default="")
    highlights: Mapped[list[str]] = mapped_column(JSONB, default=list)

    includes_flights: Mapped[bool] = mapped_column(Boolean, default=False)
    includes_hotel: Mapped[bool] = mapped_column(Boolean, default=True)
    includes_meals: Mapped[bool] = mapped_column(Boolean, default=True)
    includes_transfers: Mapped[bool] = mapped_column(Boolean, default=True)
    includes_sightseeing: Mapped[bool] = mapped_column(Boolean, default=True)

    meal_plan: Mapped[MealPlan] = mapped_column(str_enum(MealPlan, "meal_plan"), default=MealPlan.veg)
    base_price: Mapped[int] = mapped_column(Integer)  # whole rupees, per person twin sharing
    original_price: Mapped[int | None] = mapped_column(Integer)
    price_unit: Mapped[PriceUnit] = mapped_column(str_enum(PriceUnit, "price_unit"), default=PriceUnit.per_person_twin)

    rating_avg: Mapped[float] = mapped_column(Float, default=0)
    rating_count: Mapped[int] = mapped_column(Integer, default=0)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_bestseller: Mapped[bool] = mapped_column(Boolean, default=False)
    is_featured_of_month: Mapped[bool] = mapped_column(Boolean, default=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    cover_image: Mapped[str] = mapped_column(String(500), default="")
    cancellation_policy_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("cancellation_policies.id", ondelete="SET NULL")
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    search_vector: Mapped[str] = mapped_column(
        TSVECTOR,
        Computed(
            "setweight(to_tsvector('simple', coalesce(title, '')), 'A') || "
            "setweight(to_tsvector('simple', coalesce(code, '') || ' ' || coalesce(start_city, '')), 'B') || "
            "setweight(to_tsvector('simple', coalesce(summary, '')), 'C')",
            persisted=True,
        ),
        deferred=True,
    )

    destinations: Mapped[list[Destination]] = relationship(
        secondary=package_destinations,
        back_populates="packages",
        order_by=package_destinations.c.sort_order,
    )
    themes: Mapped[list[Theme]] = relationship(secondary=package_themes, order_by="Theme.sort_order")
    images: Mapped[list[PackageImage]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="PackageImage.sort_order"
    )
    itinerary: Mapped[list[ItineraryDay]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="ItineraryDay.day_number"
    )
    inclusions: Mapped[list[PackageInclusion]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="PackageInclusion.sort_order"
    )
    hotels: Mapped[list[PackageHotel]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="PackageHotel.sort_order"
    )
    faqs: Mapped[list[PackageFaq]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="PackageFaq.sort_order"
    )
    departures: Mapped[list[Departure]] = relationship(
        back_populates="package", cascade="all, delete-orphan", order_by="Departure.start_date"
    )
    cancellation_policy: Mapped[CancellationPolicy | None] = relationship()

    __table_args__ = (
        Index("ix_packages_listing", "is_published", "region", "base_price"),
        Index("ix_packages_search_vector", "search_vector", postgresql_using="gin"),
        Index("ix_packages_title_trgm", "title", postgresql_using="gin", postgresql_ops={"title": "gin_trgm_ops"}),
        CheckConstraint("duration_days >= 1 AND duration_nights >= 0", name="duration_positive"),
        CheckConstraint("base_price >= 0", name="base_price_positive"),
    )

    @property
    def emi_from(self) -> int:
        """Indicative 12-month no-cost EMI on the twin-sharing price."""
        return -(-self.base_price // 12)


class PackageImage(IdMixin, Base):
    __tablename__ = "package_images"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"), index=True)
    url: Mapped[str] = mapped_column(String(500))
    alt: Mapped[str] = mapped_column(String(200), default="")
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    blur_data_url: Mapped[str | None] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    package: Mapped[Package] = relationship(back_populates="images")


class ItineraryDay(IdMixin, Base):
    __tablename__ = "itinerary_days"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"), index=True)
    day_number: Mapped[int] = mapped_column(SmallInteger)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    meals: Mapped[list[str]] = mapped_column(JSONB, default=list)  # subset of ["B", "L", "D"]
    overnight_city: Mapped[str | None] = mapped_column(String(120))
    hotel_name: Mapped[str | None] = mapped_column(String(160))
    activities: Mapped[list[str]] = mapped_column(JSONB, default=list)
    optional_activities: Mapped[list[str]] = mapped_column(JSONB, default=list)

    package: Mapped[Package] = relationship(back_populates="itinerary")


class PackageInclusion(IdMixin, Base):
    __tablename__ = "package_inclusions"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"), index=True)
    kind: Mapped[InclusionKind] = mapped_column(str_enum(InclusionKind, "inclusion_kind"))
    text: Mapped[str] = mapped_column(String(300))
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    package: Mapped[Package] = relationship(back_populates="inclusions")


class PackageHotel(IdMixin, Base):
    __tablename__ = "package_hotels"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"), index=True)
    city: Mapped[str] = mapped_column(String(120))
    hotel_name: Mapped[str] = mapped_column(String(160))
    star_category: Mapped[int] = mapped_column(SmallInteger, default=3)
    nights: Mapped[int] = mapped_column(SmallInteger, default=1)
    note: Mapped[str | None] = mapped_column(String(120))
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    package: Mapped[Package] = relationship(back_populates="hotels")


class PackageFaq(IdMixin, Base):
    __tablename__ = "package_faqs"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"), index=True)
    question: Mapped[str] = mapped_column(String(300))
    answer: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    package: Mapped[Package] = relationship(back_populates="faqs")


class Departure(IdMixin, TimestampMixin, Base):
    __tablename__ = "departures"

    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="CASCADE"))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    total_seats: Mapped[int] = mapped_column(SmallInteger, default=24)
    booked_seats: Mapped[int] = mapped_column(SmallInteger, default=0)  # confirmed + held
    price_twin: Mapped[int] = mapped_column(Integer)
    price_triple: Mapped[int] = mapped_column(Integer)
    price_single: Mapped[int] = mapped_column(Integer)
    price_child_with_bed: Mapped[int] = mapped_column(Integer)
    price_child_no_bed: Mapped[int] = mapped_column(Integer)
    price_infant: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[DepartureStatus] = mapped_column(
        str_enum(DepartureStatus, "departure_status"), default=DepartureStatus.open
    )
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list)

    package: Mapped[Package] = relationship(back_populates="departures")

    __table_args__ = (
        Index("ix_departures_package_start", "package_id", "start_date"),
        Index("ix_departures_start_status", "start_date", "status"),
        CheckConstraint("booked_seats >= 0 AND booked_seats <= total_seats", name="seats_in_range"),
        CheckConstraint("end_date >= start_date", name="dates_ordered"),
    )

    @property
    def seats_left(self) -> int:
        return max(0, self.total_seats - self.booked_seats)


class Testimonial(IdMixin, TimestampMixin, Base):
    __tablename__ = "testimonials"

    customer_name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(80), default="")
    package_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), index=True)
    tour_name: Mapped[str] = mapped_column(String(200), default="")
    rating: Mapped[int] = mapped_column(SmallInteger)
    title: Mapped[str] = mapped_column(String(200), default="")
    body: Mapped[str] = mapped_column(Text)
    photo_url: Mapped[str] = mapped_column(String(500), default="")
    travel_month: Mapped[str] = mapped_column(String(20), default="")  # e.g. "Oct 2026"
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
    source: Mapped[TestimonialSource] = mapped_column(
        str_enum(TestimonialSource, "testimonial_source"), default=TestimonialSource.site
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    package: Mapped[Package | None] = relationship()

    __table_args__ = (CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),)


class Faq(IdMixin, TimestampMixin, Base):
    __tablename__ = "faqs"

    scope: Mapped[str] = mapped_column(String(40), default="general", index=True)
    question: Mapped[str] = mapped_column(String(300))
    answer: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)


class BlogPost(IdMixin, TimestampMixin, SeoMixin, Base):
    __tablename__ = "blog_posts"

    slug: Mapped[str] = mapped_column(String(140), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    excerpt: Mapped[str] = mapped_column(String(500), default="")
    content: Mapped[str] = mapped_column(Text, default="")  # sanitised HTML
    cover_image: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[str] = mapped_column(String(60), default="travel-tips", index=True)
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    author_name: Mapped[str] = mapped_column(String(120), default="Hanumant Holidays")
    reading_minutes: Mapped[int] = mapped_column(SmallInteger, default=3)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    related_package_slugs: Mapped[list[str]] = mapped_column(JSONB, default=list)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (Index("ix_blog_posts_published", "is_published", "published_at"),)


class Banner(IdMixin, TimestampMixin, Base):
    __tablename__ = "banners"

    title: Mapped[str] = mapped_column(String(160))
    subtitle: Mapped[str] = mapped_column(String(300), default="")
    image: Mapped[str] = mapped_column(String(500), default="")
    cta_text: Mapped[str] = mapped_column(String(60), default="")
    cta_url: Mapped[str] = mapped_column(String(300), default="")
    placement: Mapped[BannerPlacement] = mapped_column(
        str_enum(BannerPlacement, "banner_placement"), default=BannerPlacement.offers_page
    )
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Coupon(IdMixin, TimestampMixin, Base):
    __tablename__ = "coupons"

    code: Mapped[str] = mapped_column(String(40), unique=True)
    description: Mapped[str] = mapped_column(String(300), default="")
    discount_type: Mapped[DiscountType] = mapped_column(str_enum(DiscountType, "discount_type"))
    value: Mapped[int] = mapped_column(Integer)  # rupees (flat) or percent
    max_discount: Mapped[int | None] = mapped_column(Integer)
    min_amount: Mapped[int] = mapped_column(Integer, default=0)
    valid_from: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    valid_to: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    usage_limit: Mapped[int | None] = mapped_column(Integer)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    applicable_package_ids: Mapped[list[str]] = mapped_column(JSONB, default=list)  # empty = all
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    __table_args__ = (
        CheckConstraint("value > 0", name="value_positive"),
        CheckConstraint("discount_type <> 'percent' OR value <= 100", name="percent_max_100"),
    )


class SiteSettings(Base):
    """Single-row table holding editable site-wide settings as JSON."""

    __tablename__ = "site_settings"

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()")
    )

    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)
