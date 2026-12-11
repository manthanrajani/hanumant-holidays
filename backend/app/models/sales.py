"""Leads, bookings, payments and newsletter."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Sequence,
    SmallInteger,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TimestampMixin, str_enum
from app.models.content import Coupon, Departure, Package
from app.models.enums import (
    BookingStatus,
    EnquiryStatus,
    EnquiryType,
    PaymentKind,
    PaymentMode,
    PaymentStatus,
    RoomSharing,
)


class ReferenceCounter(Base):
    """Per-type, per-year counter for human-readable references (HH-ENQ-2026-000123)."""

    __tablename__ = "reference_counters"

    kind: Mapped[str] = mapped_column(String(8), primary_key=True)
    year: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    value: Mapped[int] = mapped_column(Integer, default=0)


class Enquiry(IdMixin, TimestampMixin, Base):
    __tablename__ = "enquiries"

    reference_id: Mapped[str] = mapped_column(String(24), unique=True)
    type: Mapped[EnquiryType] = mapped_column(str_enum(EnquiryType, "enquiry_type"))
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(20))  # E.164
    email: Mapped[str | None] = mapped_column(String(254))
    city: Mapped[str | None] = mapped_column(String(80))
    package_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"))
    destination: Mapped[str | None] = mapped_column(String(120))  # free text from quick forms
    destinations: Mapped[list[str]] = mapped_column(JSONB, default=list)
    travel_month: Mapped[str | None] = mapped_column(String(7))  # YYYY-MM
    travel_date_from: Mapped[date | None] = mapped_column(Date)
    travel_date_to: Mapped[date | None] = mapped_column(Date)
    adults: Mapped[int | None] = mapped_column(SmallInteger)
    children: Mapped[int] = mapped_column(SmallInteger, default=0)
    child_ages: Mapped[list[int]] = mapped_column(JSONB, default=list)
    infants: Mapped[int] = mapped_column(SmallInteger, default=0)
    budget_per_person: Mapped[int | None] = mapped_column(Integer)
    hotel_category: Mapped[str | None] = mapped_column(String(20))
    meal_preference: Mapped[str | None] = mapped_column(String(20))
    interests: Mapped[list[str]] = mapped_column(JSONB, default=list)
    occasion: Mapped[str | None] = mapped_column(String(60))
    message: Mapped[str | None] = mapped_column(Text)
    preferred_contact_time: Mapped[str | None] = mapped_column(String(40))
    extra: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)

    source_page: Mapped[str | None] = mapped_column(String(300))
    utm_source: Mapped[str | None] = mapped_column(String(100))
    utm_medium: Mapped[str | None] = mapped_column(String(100))
    utm_campaign: Mapped[str | None] = mapped_column(String(100))
    ip_hash: Mapped[str | None] = mapped_column(String(64))
    user_agent: Mapped[str | None] = mapped_column(String(300))

    status: Mapped[EnquiryStatus] = mapped_column(str_enum(EnquiryStatus, "enquiry_status"), default=EnquiryStatus.new)
    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    follow_up_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lost_reason: Mapped[str | None] = mapped_column(String(300))

    package: Mapped[Package | None] = relationship()
    notes: Mapped[list[EnquiryNote]] = relationship(
        back_populates="enquiry", cascade="all, delete-orphan", order_by="EnquiryNote.created_at.desc()"
    )

    __table_args__ = (
        Index("ix_enquiries_status_created", "status", "created_at"),
        Index("ix_enquiries_phone", "phone"),
        Index("ix_enquiries_created", "created_at"),
        Index("ix_enquiries_assigned", "assigned_to_id"),
    )

    @property
    def travellers(self) -> int:
        return (self.adults or 0) + (self.children or 0) + (self.infants or 0)


class EnquiryNote(IdMixin, Base):
    __tablename__ = "enquiry_notes"

    enquiry_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("enquiries.id", ondelete="CASCADE"), index=True)
    author_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    enquiry: Mapped[Enquiry] = relationship(back_populates="notes")


class Booking(IdMixin, TimestampMixin, Base):
    __tablename__ = "bookings"

    booking_ref: Mapped[str] = mapped_column(String(24), unique=True)
    package_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("packages.id", ondelete="RESTRICT"), index=True)
    departure_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departures.id", ondelete="RESTRICT"), index=True)
    contact_name: Mapped[str] = mapped_column(String(80))
    contact_phone: Mapped[str] = mapped_column(String(20))
    contact_email: Mapped[str] = mapped_column(String(254))
    room_sharing: Mapped[RoomSharing] = mapped_column(str_enum(RoomSharing, "room_sharing"))
    adults: Mapped[int] = mapped_column(SmallInteger)
    children_with_bed: Mapped[int] = mapped_column(SmallInteger, default=0)
    children_no_bed: Mapped[int] = mapped_column(SmallInteger, default=0)
    infants: Mapped[int] = mapped_column(SmallInteger, default=0)
    seats_held: Mapped[int] = mapped_column(SmallInteger)
    price_breakup: Mapped[dict[str, Any]] = mapped_column(JSONB)
    amount_total: Mapped[int] = mapped_column(Integer)
    amount_paid: Mapped[int] = mapped_column(Integer, default=0)
    amount_refunded: Mapped[int] = mapped_column(Integer, default=0)
    payment_mode: Mapped[PaymentMode] = mapped_column(str_enum(PaymentMode, "payment_mode"))
    status: Mapped[BookingStatus] = mapped_column(
        str_enum(BookingStatus, "booking_status"), default=BookingStatus.pending_payment
    )
    hold_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    coupon_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("coupons.id", ondelete="SET NULL"))
    needs_attention: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str | None] = mapped_column(Text)
    ip_hash: Mapped[str | None] = mapped_column(String(64))

    package: Mapped[Package] = relationship()
    departure: Mapped[Departure] = relationship()
    coupon: Mapped[Coupon | None] = relationship()
    travellers: Mapped[list[Traveller]] = relationship(
        back_populates="booking", cascade="all, delete-orphan", order_by="Traveller.sort_order"
    )
    payments: Mapped[list[Payment]] = relationship(
        back_populates="booking", cascade="all, delete-orphan", order_by="Payment.created_at"
    )

    __table_args__ = (
        Index("ix_bookings_status_hold", "status", "hold_expires_at"),
        Index("ix_bookings_created", "created_at"),
        CheckConstraint("amount_paid >= 0 AND amount_total >= 0", name="amounts_positive"),
    )

    @property
    def amount_due(self) -> int:
        return max(0, self.amount_total - self.amount_paid)


class Traveller(IdMixin, Base):
    __tablename__ = "travellers"

    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    gender: Mapped[str | None] = mapped_column(String(10))
    age: Mapped[int | None] = mapped_column(SmallInteger)
    dob: Mapped[date | None] = mapped_column(Date)
    id_type: Mapped[str | None] = mapped_column(String(20))
    id_number_encrypted: Mapped[str | None] = mapped_column(Text)  # Fernet
    meal_preference: Mapped[str | None] = mapped_column(String(20))
    sort_order: Mapped[int] = mapped_column(SmallInteger, default=0)

    booking: Mapped[Booking] = relationship(back_populates="travellers")


class Payment(IdMixin, TimestampMixin, Base):
    __tablename__ = "payments"

    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20), default="razorpay")
    kind: Mapped[PaymentKind] = mapped_column(str_enum(PaymentKind, "payment_kind"), default=PaymentKind.charge)
    order_id: Mapped[str | None] = mapped_column(String(64), index=True)
    payment_id: Mapped[str | None] = mapped_column(String(64), unique=True)
    refund_id: Mapped[str | None] = mapped_column(String(64), unique=True)
    signature: Mapped[str | None] = mapped_column(String(128))
    amount: Mapped[int] = mapped_column(Integer)  # rupees
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    status: Mapped[PaymentStatus] = mapped_column(
        str_enum(PaymentStatus, "payment_status"), default=PaymentStatus.created
    )
    method: Mapped[str | None] = mapped_column(String(30))
    raw_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    booking: Mapped[Booking] = relationship(back_populates="payments")


class NewsletterSubscriber(IdMixin, TimestampMixin, Base):
    __tablename__ = "newsletter_subscribers"

    email: Mapped[str] = mapped_column(String(254), unique=True)
    token: Mapped[str] = mapped_column(String(64), unique=True)
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    unsubscribed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    source_page: Mapped[str | None] = mapped_column(String(300))


BOOKING_SLIP_FIRST_NO = 800
booking_slip_no_seq = Sequence("booking_slip_no_seq", start=BOOKING_SLIP_FIRST_NO, metadata=Base.metadata)


class BookingSlip(IdMixin, TimestampMixin, Base):
    """A booking taken at the office or on the phone, with its printed/WhatsApp bill.

    Separate from online `Booking`s: no seat hold or Razorpay order, just the customer, the tour,
    the price per person and up to four instalments received.
    """

    __tablename__ = "booking_slips"

    slip_no: Mapped[int] = mapped_column(
        Integer, booking_slip_no_seq, server_default=booking_slip_no_seq.next_value(), unique=True
    )
    package_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), index=True)
    tour_name: Mapped[str] = mapped_column(String(160))
    customer_name: Mapped[str] = mapped_column(String(80))
    mobile: Mapped[str] = mapped_column(String(20), index=True)
    booking_date: Mapped[date] = mapped_column(Date)
    tour_date: Mapped[date | None] = mapped_column(Date)
    adults: Mapped[int] = mapped_column(SmallInteger)
    children: Mapped[int] = mapped_column(SmallInteger, default=0)
    adult_price: Mapped[int] = mapped_column(Integer)
    child_price: Mapped[int] = mapped_column(Integer, default=0)
    amount_total: Mapped[int] = mapped_column(Integer)
    amount_paid: Mapped[int] = mapped_column(Integer, default=0)
    # Up to four instalments: [{"amount": 35000, "mode": "upi", "date": "2026-03-28", "note": "..."}]
    payments: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    notes: Mapped[str | None] = mapped_column(Text)
    alt_mobile: Mapped[str | None] = mapped_column(String(20))
    # Travel and stay, as ticked on the printed booking form: "ac", "non_ac" or None (not included / not set)
    train_class: Mapped[str | None] = mapped_column(String(10))
    room_type: Mapped[str | None] = mapped_column(String(10))
    room_share_min: Mapped[int | None] = mapped_column(SmallInteger)
    room_share_max: Mapped[int | None] = mapped_column(SmallInteger)
    # Everyone travelling: [{"name": "Asha Patel", "gender": "F", "age": 42}]
    passengers: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"))
    share_token: Mapped[str] = mapped_column(String(48), unique=True)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    package: Mapped[Package | None] = relationship()

    __table_args__ = (
        CheckConstraint("adults >= 1 AND children >= 0", name="party"),
        CheckConstraint("adult_price >= 0 AND child_price >= 0", name="prices"),
        CheckConstraint("amount_paid >= 0 AND amount_paid <= amount_total", name="paid"),
        CheckConstraint(
            "room_share_min IS NULL OR room_share_max IS NULL OR room_share_min <= room_share_max", name="room_share"
        ),
    )

    @property
    def amount_due(self) -> int:
        return self.amount_total - self.amount_paid
