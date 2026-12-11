"""Admin dashboard KPIs. All date ranges are in IST."""

from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import ColumnElement, Date, case, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Booking, Departure, Enquiry, Package, Payment
from app.models.enums import BookingStatus, EnquiryStatus, PaymentKind, PaymentStatus
from app.schemas.admin import CountByKey, DashboardOut, TopPackage, UpcomingDeparture
from app.services.admin_sales import ist_start
from app.utils.text import today_ist, utcnow


async def _count(db: AsyncSession, *where: ColumnElement[bool]) -> int:
    stmt = select(func.count()).select_from(Enquiry).where(*where)
    return int(await db.scalar(stmt) or 0)


async def dashboard(db: AsyncSession, date_from: date | None, date_to: date | None) -> DashboardOut:
    today = today_ist()
    date_to = date_to or today
    date_from = date_from or (date_to - timedelta(days=29))
    start, end = ist_start(date_from), ist_start(date_to + timedelta(days=1))
    not_spam = Enquiry.status != EnquiryStatus.spam
    in_range = (Enquiry.created_at >= start, Enquiry.created_at < end, not_spam)

    enquiries_today = await _count(db, Enquiry.created_at >= ist_start(today), not_spam)
    enquiries_7d = await _count(db, Enquiry.created_at >= ist_start(today - timedelta(days=6)), not_spam)
    enquiries_30d = await _count(db, Enquiry.created_at >= ist_start(today - timedelta(days=29)), not_spam)
    in_range_total = await _count(db, *in_range)
    won = await _count(db, *in_range, Enquiry.status == EnquiryStatus.won)
    follow_ups = await _count(
        db,
        Enquiry.follow_up_at <= utcnow(),
        Enquiry.status.not_in((EnquiryStatus.won, EnquiryStatus.lost, EnquiryStatus.spam)),
    )

    by_status = (await db.execute(select(Enquiry.status, func.count()).where(*in_range).group_by(Enquiry.status))).all()
    source = func.coalesce(
        func.nullif(Enquiry.utm_source, ""), case((Enquiry.source_page.is_(None), "direct"), else_="website")
    )
    by_source = (
        await db.execute(
            select(source, func.count()).where(*in_range).group_by(source).order_by(func.count().desc()).limit(10)
        )
    ).all()
    day = cast(func.timezone("Asia/Kolkata", Enquiry.created_at), Date)
    by_day = (await db.execute(select(day, func.count()).where(*in_range).group_by(day).order_by(day))).all()

    paid_statuses = (BookingStatus.confirmed, BookingStatus.partially_paid, BookingStatus.completed)
    bookings_in_range = int(
        await db.scalar(
            select(func.count())
            .select_from(Booking)
            .where(Booking.created_at >= start, Booking.created_at < end, Booking.status.in_(paid_statuses))
        )
        or 0
    )
    signed = case((Payment.kind == PaymentKind.refund, -Payment.amount), else_=Payment.amount)
    revenue = int(
        await db.scalar(
            select(func.coalesce(func.sum(signed), 0)).where(
                Payment.paid_at >= start,
                Payment.paid_at < end,
                Payment.status.in_((PaymentStatus.captured, PaymentStatus.refunded)),
            )
        )
        or 0
    )
    pending = int(
        await db.scalar(
            select(func.count()).select_from(Booking).where(Booking.status == BookingStatus.pending_payment)
        )
        or 0
    )
    attention = int(
        await db.scalar(select(func.count()).select_from(Booking).where(Booking.needs_attention.is_(True))) or 0
    )

    enq_by_pkg = (
        select(Enquiry.package_id.label("pid"), func.count().label("n"))
        .where(*in_range, Enquiry.package_id.is_not(None))
        .group_by(Enquiry.package_id)
        .subquery()
    )
    bk_by_pkg = (
        select(Booking.package_id.label("pid"), func.count().label("n"), func.sum(Booking.amount_paid).label("rev"))
        .where(Booking.created_at >= start, Booking.created_at < end, Booking.status.in_(paid_statuses))
        .group_by(Booking.package_id)
        .subquery()
    )
    score = func.coalesce(bk_by_pkg.c.n, 0) * 5 + func.coalesce(enq_by_pkg.c.n, 0)
    top = (
        await db.execute(
            select(
                Package.id,
                Package.title,
                Package.slug,
                func.coalesce(enq_by_pkg.c.n, 0),
                func.coalesce(bk_by_pkg.c.n, 0),
                func.coalesce(bk_by_pkg.c.rev, 0),
            )
            .outerjoin(enq_by_pkg, enq_by_pkg.c.pid == Package.id)
            .outerjoin(bk_by_pkg, bk_by_pkg.c.pid == Package.id)
            .where(score > 0)
            .order_by(score.desc())
            .limit(8)
        )
    ).all()

    upcoming = (
        await db.execute(
            select(Departure, Package.title)
            .join(Package, Package.id == Departure.package_id)
            .where(
                Departure.start_date >= today,
                Departure.start_date <= today + timedelta(days=30),
                Package.deleted_at.is_(None),
            )
            .order_by(Departure.start_date)
            .limit(15)
        )
    ).all()

    return DashboardOut(
        date_from=date_from,
        date_to=date_to,
        enquiries_today=enquiries_today,
        enquiries_7d=enquiries_7d,
        enquiries_30d=enquiries_30d,
        enquiries_in_range=in_range_total,
        enquiries_won=won,
        conversion_rate=round(won * 100 / in_range_total, 1) if in_range_total else 0.0,
        follow_ups_due=follow_ups,
        bookings_in_range=bookings_in_range,
        revenue_in_range=revenue,
        pending_payment_holds=pending,
        bookings_needing_attention=attention,
        enquiries_by_status=[CountByKey(key=s.value, count=n) for s, n in by_status],
        enquiries_by_source=[CountByKey(key=str(s), count=n) for s, n in by_source],
        enquiries_by_day=[CountByKey(key=d.isoformat(), count=n) for d, n in by_day],
        top_packages=[
            TopPackage(package_id=i, title=t, slug=s, enquiries=e, bookings=b, revenue=int(r))
            for i, t, s, e, b, r in top
        ],
        upcoming_departures=[
            UpcomingDeparture(
                departure_id=d.id,
                package_title=title,
                start_date=d.start_date,
                total_seats=d.total_seats,
                booked_seats=d.booked_seats,
                status=d.status,
            )
            for d, title in upcoming
        ],
    )
