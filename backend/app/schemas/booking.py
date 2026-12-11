from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import EmailStr, Field, field_validator, model_validator

from app.models.enums import BookingStatus, PaymentMode, RoomSharing
from app.schemas.common import Schema
from app.utils.text import normalize_phone, strip_tags


class QuoteRequest(Schema):
    departure_id: uuid.UUID
    room_sharing: RoomSharing = RoomSharing.twin
    adults: int = Field(ge=1, le=30, examples=[2])
    children_with_bed: int = Field(default=0, ge=0, le=20)
    children_no_bed: int = Field(default=0, ge=0, le=20)
    infants: int = Field(default=0, ge=0, le=10)
    coupon_code: str | None = Field(default=None, max_length=40)

    @field_validator("coupon_code")
    @classmethod
    def _code(cls, v: str | None) -> str | None:
        return v.strip().upper() or None if v else None

    @model_validator(mode="after")
    def _sharing(self) -> QuoteRequest:
        if self.room_sharing == RoomSharing.triple and self.adults < 3:
            raise ValueError("Triple sharing needs at least 3 adults")
        if self.room_sharing == RoomSharing.twin and self.adults < 2 and self.children_with_bed == 0:
            raise ValueError("Twin sharing needs 2 people in the room. Choose single room for 1 adult.")
        return self


class PriceLine(Schema):
    label: str
    quantity: int
    unit_price: int
    amount: int


class PriceBreakup(Schema):
    lines: list[PriceLine]
    subtotal: int
    discount: int
    coupon_code: str | None
    taxable_amount: int
    gst_percent: float
    gst: int
    tcs_percent: float
    tcs: int
    total: int
    deposit_percent: float
    deposit_amount: int
    balance_amount: int
    balance_due_by: date | None
    seats_required: int
    currency: Literal["INR"] = "INR"


class CouponValidateIn(QuoteRequest):
    coupon_code: str = Field(min_length=2, max_length=40)


class CouponValidateOut(Schema):
    valid: bool
    code: str
    discount: int
    message: str
    breakup: PriceBreakup | None = None


class TravellerIn(Schema):
    full_name: str = Field(min_length=2, max_length=120)
    gender: Literal["male", "female", "other"] | None = None
    age: int | None = Field(default=None, ge=0, le=110)
    dob: date | None = None
    id_type: Literal["aadhaar", "passport", "pan", "voter_id", "driving_licence"] | None = None
    id_number: str | None = Field(default=None, max_length=30)
    meal_preference: Literal["veg", "jain", "non_veg"] | None = None

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        return strip_tags(v.strip()) or v


class BookingCreate(QuoteRequest):
    contact_name: str = Field(min_length=2, max_length=80)
    contact_phone: str
    contact_email: EmailStr
    payment_mode: PaymentMode = PaymentMode.deposit
    travellers: list[TravellerIn] = Field(default_factory=list, max_length=60)
    notes: str | None = Field(default=None, max_length=1000)
    accept_terms: bool = Field(description="Must be true: customer accepted terms and cancellation policy")
    turnstile_token: str | None = None
    website: str | None = Field(default=None, description="Honeypot. Must be empty.")

    @field_validator("contact_phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("contact_name", "notes")
    @classmethod
    def _text(cls, v: str | None) -> str | None:
        return strip_tags(v.strip()) if v else v

    @field_validator("accept_terms")
    @classmethod
    def _terms(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Please accept the terms and cancellation policy")
        return v


class RazorpayPrefill(Schema):
    name: str
    email: str
    contact: str


class BookingCreated(Schema):
    booking_id: uuid.UUID
    booking_ref: str = Field(examples=["HH-BK-2026-000045"])
    razorpay_order_id: str
    amount: int = Field(description="Amount for this payment in paise (Razorpay Checkout format)")
    amount_rupees: int
    currency: Literal["INR"] = "INR"
    key_id: str
    hold_expires_at: datetime
    prefill: RazorpayPrefill
    breakup: PriceBreakup


class VerifyPaymentIn(Schema):
    razorpay_payment_id: str = Field(max_length=64)
    razorpay_order_id: str = Field(max_length=64)
    razorpay_signature: str = Field(max_length=128)


class BookingSummaryOut(Schema):
    booking_ref: str
    status: BookingStatus
    package_title: str
    package_slug: str
    start_date: date
    end_date: date
    room_sharing: RoomSharing
    travellers_count: int
    amount_total: int
    amount_paid: int
    amount_due: int
    breakup: PriceBreakup
    hold_expires_at: datetime | None
    voucher_url: str | None


class BalanceOrderIn(Schema):
    email_or_phone: str = Field(min_length=4, max_length=254)
