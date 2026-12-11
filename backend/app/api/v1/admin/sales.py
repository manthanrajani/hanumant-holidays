"""Admin: enquiry CRM and bookings."""

import uuid
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response, status

from app.api.deps import DB, AdminUser, ClientIP, StaffUser
from app.models.enums import BookingStatus, EnquiryStatus, EnquiryType
from app.schemas.admin import (
    BookingDetail,
    BookingRow,
    BookingUpdate,
    EnquiryDetail,
    EnquiryNoteOut,
    EnquiryRow,
    EnquiryUpdate,
    NoteIn,
    RefundIn,
)
from app.schemas.common import ERROR_RESPONSES, Page
from app.services import admin_sales as svc
from app.utils.text import today_ist

router = APIRouter()


def enquiry_filters(
    status: EnquiryStatus | None = None,
    type: EnquiryType | None = None,
    assigned_to: uuid.UUID | None = None,
    unassigned: bool = False,
    date_from: date | None = None,
    date_to: date | None = None,
    package_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=100, description="Name, phone, email or reference")] = None,
    follow_up_due: bool = False,
    sort: Literal["newest", "oldest", "follow_up"] = "newest",
) -> svc.EnquiryFilters:
    return svc.EnquiryFilters(
        status, type, assigned_to, unassigned, date_from, date_to, package_id, q, follow_up_due, sort
    )


EnquiryQuery = Annotated[svc.EnquiryFilters, Depends(enquiry_filters)]


@router.get(
    "/enquiries",
    response_model=Page[EnquiryRow],
    summary="Enquiry inbox",
    description="Spam is hidden unless `status=spam`.",
)
async def list_enquiries(
    db: DB,
    _: StaffUser,
    filters: EnquiryQuery,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> Page[EnquiryRow]:
    return await svc.list_enquiries(db, filters, page, page_size)


@router.get(
    "/enquiries/export.csv",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}}},
    summary="Export enquiries (same filters as the inbox)",
)
async def export_enquiries(db: DB, _: StaffUser, filters: EnquiryQuery) -> Response:
    body = await svc.export_enquiries(db, filters)
    return Response(
        body,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="enquiries-{today_ist().isoformat()}.csv"',
            "Cache-Control": "no-store",
        },
    )


@router.get(
    "/enquiries/{enquiry_id}", response_model=EnquiryDetail, responses=ERROR_RESPONSES, summary="Enquiry detail"
)
async def get_enquiry(db: DB, _: StaffUser, enquiry_id: uuid.UUID) -> EnquiryDetail:
    return await svc.enquiry_detail(db, enquiry_id)


@router.patch(
    "/enquiries/{enquiry_id}",
    response_model=EnquiryDetail,
    responses=ERROR_RESPONSES,
    summary="Update status, assignee or follow-up",
)
async def update_enquiry(
    db: DB, ip: ClientIP, user: StaffUser, enquiry_id: uuid.UUID, body: EnquiryUpdate
) -> EnquiryDetail:
    return await svc.update_enquiry(db, enquiry_id, body, user, ip)


@router.post(
    "/enquiries/{enquiry_id}/notes",
    response_model=EnquiryNoteOut,
    status_code=status.HTTP_201_CREATED,
    responses=ERROR_RESPONSES,
    summary="Add a note",
)
async def add_note(db: DB, user: StaffUser, enquiry_id: uuid.UUID, body: NoteIn) -> EnquiryNoteOut:
    return await svc.add_note(db, enquiry_id, body.body, user)


@router.get("/bookings", response_model=Page[BookingRow], summary="List bookings")
async def list_bookings(
    db: DB,
    _: StaffUser,
    status: BookingStatus | None = None,
    package_id: uuid.UUID | None = None,
    departure_id: uuid.UUID | None = None,
    needs_attention: bool | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> Page[BookingRow]:
    filters = svc.BookingFilters(status, package_id, departure_id, needs_attention, date_from, date_to, q)
    return await svc.list_bookings(db, filters, page, page_size)


@router.get("/bookings/{booking_id}", response_model=BookingDetail, responses=ERROR_RESPONSES, summary="Booking detail")
async def get_booking(db: DB, _: StaffUser, booking_id: uuid.UUID) -> BookingDetail:
    return await svc.booking_detail(db, booking_id)


@router.patch(
    "/bookings/{booking_id}",
    response_model=BookingDetail,
    responses=ERROR_RESPONSES,
    summary="Update status or notes (cancelling returns the seats)",
)
async def update_booking(
    db: DB, ip: ClientIP, user: StaffUser, booking_id: uuid.UUID, body: BookingUpdate
) -> BookingDetail:
    return await svc.update_booking(db, booking_id, body, user, ip)


@router.post(
    "/bookings/{booking_id}/refund",
    response_model=BookingDetail,
    responses=ERROR_RESPONSES,
    summary="Refund through Razorpay (admin only)",
)
async def refund_booking(db: DB, ip: ClientIP, user: AdminUser, booking_id: uuid.UUID, body: RefundIn) -> BookingDetail:
    return await svc.refund(db, booking_id, body.amount, body.reason, user, ip)
