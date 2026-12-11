"""Public write endpoints: enquiries, newsletter, pricing, coupons, bookings."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Path, Query, Request, Response, status
from fastapi.responses import HTMLResponse

from app.api.deps import DB, ClientIP
from app.core.exceptions import NotFound
from app.core.rate_limit import BOOKING_LIMIT, ENQUIRY_LIMIT, NEWSLETTER_LIMIT, limiter
from app.schemas.booking import (
    BalanceOrderIn,
    BookingCreate,
    BookingCreated,
    BookingSummaryOut,
    CouponValidateIn,
    CouponValidateOut,
    PriceBreakup,
    QuoteRequest,
    VerifyPaymentIn,
)
from app.schemas.common import ERROR_RESPONSES, ErrorResponse, Message
from app.schemas.enquiry import EnquiryCreate, EnquiryCreated, EnquiryStatusOut, NewsletterIn
from app.services import booking_slips, bookings, enquiries
from app.services.pdf import voucher_pdf

router = APIRouter()

Ref = Annotated[str, Path(min_length=10, max_length=24, pattern=r"^[A-Za-z]{2}-[A-Za-z]{2,3}-\d{4}-\d{6}$")]


@router.post(
    "/enquiries",
    response_model=EnquiryCreated,
    status_code=status.HTTP_201_CREATED,
    responses={422: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    summary="Send an enquiry",
    description="Quick, package, custom-trip, contact or group enquiry. Limited to 5 per minute per IP. "
    "A repeat from the same phone for the same tour within 10 minutes returns the original reference.",
    tags=["enquiries"],
)
@limiter.limit(ENQUIRY_LIMIT)
async def create_enquiry(request: Request, db: DB, ip: ClientIP, body: EnquiryCreate) -> EnquiryCreated:
    return await enquiries.create_enquiry(db, body, ip=ip, user_agent=request.headers.get("user-agent"))


@router.get(
    "/enquiries/{reference_id}/status",
    response_model=EnquiryStatusOut,
    responses=ERROR_RESPONSES,
    summary="Check an enquiry's status",
    tags=["enquiries"],
)
@limiter.limit("10/minute")
async def enquiry_status(
    request: Request,
    db: DB,
    reference_id: Ref,
    phone_last4: Annotated[str, Query(min_length=4, max_length=4, pattern=r"^\d{4}$")],
) -> EnquiryStatusOut:
    return await enquiries.enquiry_status(db, reference_id, phone_last4)


@router.post(
    "/newsletter",
    response_model=Message,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Subscribe to the newsletter (double opt-in)",
    tags=["newsletter"],
)
@limiter.limit(NEWSLETTER_LIMIT)
async def newsletter(request: Request, db: DB, ip: ClientIP, body: NewsletterIn) -> Message:
    await enquiries.subscribe(db, body, ip)
    return Message(detail="Check your inbox to confirm your subscription.")


def _page(title: str, text: str) -> HTMLResponse:
    from html import escape

    return HTMLResponse(
        "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
        f"<title>{escape(title)}</title>"
        "<body style='font-family:Helvetica,Arial,sans-serif;background:#f6f1e9;display:grid;place-items:center;"
        "min-height:90vh;color:#0b2a43'><div style='background:#fff;padding:32px;border-radius:14px;max-width:420px;"
        f"text-align:center'><h1 style='font-size:22px'>{escape(title)}</h1><p>{escape(text)}</p></div>"
    )


@router.get("/newsletter/confirm", response_class=HTMLResponse, summary="Confirm a subscription", tags=["newsletter"])
async def newsletter_confirm(db: DB, token: Annotated[str, Query(max_length=64)]) -> HTMLResponse:
    if await enquiries.confirm_subscription(db, token):
        return _page("You're subscribed!", "Thank you. Look out for our early-bird offers and new departures.")
    return _page("Link expired", "This confirmation link is not valid. Please subscribe again.")


@router.get("/newsletter/unsubscribe", response_class=HTMLResponse, summary="Unsubscribe", tags=["newsletter"])
async def newsletter_unsubscribe(db: DB, token: Annotated[str, Query(max_length=64)]) -> HTMLResponse:
    await enquiries.unsubscribe(db, token)
    return _page("Unsubscribed", "You won't receive any more newsletters from us.")


@router.post(
    "/pricing/quote",
    response_model=PriceBreakup,
    responses=ERROR_RESPONSES,
    summary="Price breakup for a departure",
    description="Line items, coupon discount, 5% GST, TCS (international), total, deposit and balance due date.",
    tags=["bookings"],
)
async def pricing_quote(db: DB, body: QuoteRequest) -> PriceBreakup:
    return await bookings.quote(db, body)


@router.post(
    "/coupons/validate",
    response_model=CouponValidateOut,
    responses=ERROR_RESPONSES,
    summary="Check a coupon and return the new breakup",
    tags=["bookings"],
)
@limiter.limit("20/minute")
async def coupon_validate(request: Request, db: DB, body: CouponValidateIn) -> CouponValidateOut:
    return await bookings.validate_coupon(db, body)


@router.post(
    "/bookings",
    response_model=BookingCreated,
    status_code=status.HTTP_201_CREATED,
    responses={409: {"model": ErrorResponse, "description": "SEATS_UNAVAILABLE"}, 422: {"model": ErrorResponse}},
    summary="Create a booking and a Razorpay order",
    description="Holds seats for 15 minutes. Open Razorpay Checkout with `razorpay_order_id`, `amount` and "
    "`key_id`, then call `/bookings/{booking_id}/verify-payment`.",
    tags=["bookings"],
)
@limiter.limit(BOOKING_LIMIT)
async def create_booking(request: Request, db: DB, ip: ClientIP, body: BookingCreate) -> BookingCreated:
    return await bookings.create_booking(db, body, ip=ip)


@router.post(
    "/bookings/{booking_id}/verify-payment",
    response_model=BookingSummaryOut,
    responses={400: {"model": ErrorResponse, "description": "PAYMENT_VERIFICATION_FAILED"}},
    summary="Verify a Razorpay Checkout payment",
    tags=["bookings"],
)
@limiter.limit("20/minute")
async def verify_payment(request: Request, db: DB, booking_id: uuid.UUID, body: VerifyPaymentIn) -> BookingSummaryOut:
    return await bookings.verify_payment(
        db, booking_id, body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature
    )


@router.get(
    "/bookings/{booking_ref}",
    response_model=BookingSummaryOut,
    responses=ERROR_RESPONSES,
    summary="Look up a booking",
    description="Requires the email address or phone number used when booking.",
    tags=["bookings"],
)
@limiter.limit("10/minute")
async def booking_lookup(
    request: Request,
    db: DB,
    booking_ref: Ref,
    email_or_phone: Annotated[str, Query(min_length=4, max_length=254)],
) -> BookingSummaryOut:
    return await bookings.lookup(db, booking_ref, email_or_phone)


@router.post(
    "/bookings/{booking_ref}/balance-order",
    response_model=BookingCreated,
    responses=ERROR_RESPONSES,
    summary="Create a Razorpay order for the remaining balance",
    tags=["bookings"],
)
@limiter.limit("10/minute")
async def balance_order(request: Request, db: DB, booking_ref: Ref, body: BalanceOrderIn) -> BookingCreated:
    return await bookings.balance_order(db, booking_ref, body.email_or_phone)


@router.get(
    "/bookings/{booking_ref}/voucher.pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}, **ERROR_RESPONSES},
    summary="Download the booking voucher",
    description="The signed `token` is included in the confirmation email and the booking summary.",
    tags=["bookings"],
)
async def voucher(db: DB, booking_ref: Ref, token: Annotated[str, Query(min_length=32, max_length=32)]) -> Response:
    if not bookings.check_voucher_token(booking_ref.upper(), token):
        raise NotFound("Voucher not found")
    b = await bookings.load_booking(db, booking_ref)
    if b is None or bookings.to_summary(b).voucher_url is None:
        raise NotFound("Voucher not found")
    return Response(
        voucher_pdf(b),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{b.booking_ref}.pdf"',
            "Cache-Control": "private, no-store",
        },
    )


ShareToken = Annotated[str, Path(min_length=32, max_length=48, pattern=r"^[A-Za-z0-9_-]+$")]


@router.get(
    "/bills/{token}.pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}, **ERROR_RESPONSES},
    summary="Customer's bill (link sent on WhatsApp)",
    description="The unguessable token in the link is the only key. Links are created in the admin's booking slips.",
    tags=["bookings"],
)
@limiter.limit("30/minute")
async def shared_bill(request: Request, db: DB, token: ShareToken) -> Response:
    return _shared_pdf(*await booking_slips.render_shared_bill(db, token, "bill"))


@router.get(
    "/booking-forms/{token}.pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}}, **ERROR_RESPONSES},
    summary="Customer's booking form (link sent on WhatsApp)",
    description="Passengers with a box for each to sign, and the cancellation policy. Same token as the bill link.",
    tags=["bookings"],
)
@limiter.limit("30/minute")
async def shared_booking_form(request: Request, db: DB, token: ShareToken) -> Response:
    return _shared_pdf(*await booking_slips.render_shared_bill(db, token, "booking-form"))


def _shared_pdf(body: bytes, filename: str) -> Response:
    return Response(
        body,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )
