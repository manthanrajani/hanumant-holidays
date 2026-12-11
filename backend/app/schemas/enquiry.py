from __future__ import annotations

import re
from datetime import date, datetime
from typing import Annotated, Any

from pydantic import BeforeValidator, EmailStr, Field, field_validator, model_validator

from app.models.enums import EnquiryStatus, EnquiryType
from app.schemas.common import Schema
from app.utils.text import normalize_phone, strip_tags

_MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _blank_to_none(v: Any) -> Any:
    if isinstance(v, str) and not v.strip():
        return None
    return v


OptStr = Annotated[str | None, BeforeValidator(_blank_to_none)]
OptEmail = Annotated[EmailStr | None, BeforeValidator(_blank_to_none)]


class EnquiryCreate(Schema):
    type: EnquiryType = EnquiryType.quick
    name: str = Field(min_length=2, max_length=80, examples=["Priya Mehta"])
    phone: str = Field(examples=["98765 43210"], description="Indian mobile, or international with +country code")
    email: OptEmail = None
    city: OptStr = Field(default=None, max_length=80)
    package_slug: OptStr = Field(default=None, max_length=120)
    destination: OptStr = Field(default=None, max_length=120)
    destinations: list[str] = Field(default_factory=list, max_length=20)
    travel_month: OptStr = Field(default=None, examples=["2027-01"])
    travel_date_from: date | None = None
    travel_date_to: date | None = None
    travellers: int | None = Field(default=None, ge=1, le=60)
    adults: int | None = Field(default=None, ge=1, le=60)
    children: int = Field(default=0, ge=0, le=30)
    child_ages: list[int] = Field(default_factory=list, max_length=30)
    infants: int = Field(default=0, ge=0, le=10)
    budget_per_person: int | None = Field(default=None, ge=0, le=10_000_000)
    hotel_category: OptStr = Field(default=None, max_length=20)
    meal_preference: OptStr = Field(default=None, max_length=20)
    interests: list[str] = Field(default_factory=list, max_length=20)
    occasion: OptStr = Field(default=None, max_length=60)
    message: OptStr = Field(default=None, max_length=2000)
    preferred_contact_time: OptStr = Field(default=None, max_length=40)
    extra: dict[str, Any] = Field(default_factory=dict)
    source_page: OptStr = Field(default=None, max_length=300)
    utm_source: OptStr = Field(default=None, max_length=100)
    utm_medium: OptStr = Field(default=None, max_length=100)
    utm_campaign: OptStr = Field(default=None, max_length=100)
    turnstile_token: OptStr = Field(default=None, max_length=4096)
    website: OptStr = Field(default=None, description="Honeypot. Must be empty.")

    @field_validator("name", "city", "destination", "message", "occasion")
    @classmethod
    def _plain_text(cls, v: str | None) -> str | None:
        return strip_tags(v.strip()) if v else v

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("travel_month")
    @classmethod
    def _month(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not _MONTH.match(v):
            raise ValueError("Use the format YYYY-MM")
        return v

    @field_validator("destinations", "interests")
    @classmethod
    def _short_strings(cls, v: list[str]) -> list[str]:
        return [strip_tags(str(x))[:80] for x in v if str(x).strip()]  # type: ignore[index]

    @field_validator("extra")
    @classmethod
    def _extra_size(cls, v: dict[str, Any]) -> dict[str, Any]:
        if len(repr(v)) > 5000:
            raise ValueError("Too much extra data")
        return v

    @model_validator(mode="after")
    def _dates(self) -> EnquiryCreate:
        if self.travel_date_from and self.travel_date_to and self.travel_date_to < self.travel_date_from:
            raise ValueError("Return date must be after the start date")
        return self

    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "type": "package",
                    "name": "Priya Mehta",
                    "phone": "9876543210",
                    "email": "priya@example.com",
                    "package_slug": "kashmir-paradise-6-days",
                    "travel_month": "2027-04",
                    "travellers": 2,
                    "message": "Honeymoon, need a houseboat night.",
                    "source_page": "/tours/kashmir-paradise-6-days",
                }
            ]
        }
    }


class EnquiryCreated(Schema):
    reference_id: str = Field(examples=["HH-ENQ-2026-000123"])
    status: EnquiryStatus = EnquiryStatus.new


class EnquiryStatusOut(Schema):
    reference_id: str
    status: EnquiryStatus
    created_at: datetime


class NewsletterIn(Schema):
    email: EmailStr
    source_page: OptStr = Field(default=None, max_length=300)
    turnstile_token: OptStr = None
    website: OptStr = None
