"""Seed the database with the same catalogue the Next.js site shows (seed/catalog.json).

    uv run python -m scripts.seed            # seed an empty database
    uv run python -m scripts.seed --reset    # wipe content + sales data, then seed

The admin user comes from ADMIN_EMAIL / ADMIN_PASSWORD (and STAFF_EMAIL / STAFF_PASSWORD for a
staff user). Testimonials, blog posts and contact details are placeholders: replace before launch.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import func, select, text

from app.core.config import settings
from app.core.database import SessionFactory, engine
from app.core.security import hash_password
from app.models import (
    Banner,
    BlogPost,
    CancellationPolicy,
    Coupon,
    Departure,
    Destination,
    Faq,
    ItineraryDay,
    Package,
    PackageFaq,
    PackageHotel,
    PackageImage,
    PackageInclusion,
    SiteSettings,
    Testimonial,
    Theme,
    User,
)
from app.models.enums import (
    BannerPlacement,
    DiscountType,
    InclusionKind,
    MealPlan,
    PriceUnit,
    Region,
    TestimonialSource,
    TourType,
    UserRole,
)
from app.services.inventory import refresh_status
from app.utils.text import today_ist

CATALOG = Path(__file__).resolve().parent.parent / "seed" / "catalog.json"

INTERNATIONAL_AREAS = {
    "UAE",
    "Thailand",
    "Indonesia",
    "Singapore",
    "Vietnam",
    "Bhutan",
    "Maldives",
    "Nepal",
    "Sri Lanka",
}

SITE_SETTINGS: dict[str, Any] = {
    "name": "Hanumant Holidays",
    "tagline": "Explore • Experience • Memories",
    "phone": "+91 98765 43210",
    "whatsapp": "919876543210",
    "email": "hello@hanumantholidays.com",
    "address": "Office No. 12, Shree Complex, Ring Road, Surat, Gujarat 395002",
    "hours": "Mon – Sat · 10:00 AM – 7:30 PM",
    "socials": {
        "instagram": "https://instagram.com/",
        "facebook": "https://facebook.com/",
        "youtube": "https://youtube.com/",
    },
    "stats": [
        {"value": 25000, "suffix": "+", "label": "Happy travellers"},
        {"value": 12, "suffix": "+", "label": "Years of trust"},
        {"value": 120, "suffix": "+", "label": "Destinations"},
        {"value": 1800, "suffix": "+", "label": "Tours completed"},
    ],
    "google_rating": 4.9,
    "google_reviews": 1240,
    "branches": [
        {
            "city": "Surat",
            "address": "Office No. 12, Shree Complex, Ring Road, Surat 395002",
            "phone": "+91 98765 43210",
        },
        {
            "city": "Ahmedabad",
            "address": "3rd Floor, Shivalik Plaza, Ambawadi, Ahmedabad 380015",
            "phone": "+91 98765 43211",
        },
        {"city": "Mumbai", "address": "201, Krishna Arcade, Vile Parle (E), Mumbai 400057", "phone": "+91 98765 43212"},
    ],
    "accreditations": ["IATA", "TAFI", "Ministry of Tourism", "Gujarat Tourism", "OTOAI", "ADTOI"],
    "gst_number": "24XXXXX0000X1Z5",
}

BLOG_POSTS = [
    {
        "slug": "char-dham-yatra-packing-list",
        "title": "Char Dham Yatra packing list: what to carry",
        "category": "yatra",
        "tags": ["char-dham", "packing", "pilgrimage"],
        "cover": "char-dham",
        "excerpt": "Layers, rain gear, medicines and documents. A simple checklist for a comfortable yatra.",
        "related": ["char-dham-yatra-11-days", "do-dham-kedarnath-badrinath-6-days"],
        "content": (
            "<p>The Char Dham route climbs from the plains to above 3,500 m, so weather changes quickly. "
            "Pack light, pack in layers and keep essentials in a small day bag.</p>"
            "<h2>Clothing</h2><ul><li>Thermal inner wear and a warm jacket</li><li>A waterproof poncho or rain jacket</li>"
            "<li>Comfortable walking shoes with good grip</li><li>Woollen cap, gloves and socks</li></ul>"
            "<h2>Health</h2><ul><li>Your regular medicines with prescriptions</li><li>A basic first-aid kit</li>"
            "<li>Sunscreen and lip balm</li></ul>"
            "<h2>Documents</h2><ul><li>Photo ID for every traveller</li><li>Yatra registration printout</li>"
            "<li>Helicopter or doli booking confirmations, if any</li></ul>"
            "<p>Our tour managers carry oxygen and a medical kit on every group departure. Ask us for the full checklist.</p>"
        ),
    },
    {
        "slug": "best-time-to-visit-kashmir",
        "title": "Best time to visit Kashmir, month by month",
        "category": "travel-tips",
        "tags": ["kashmir", "planning"],
        "cover": "kashmir",
        "excerpt": "Tulips in spring, green meadows in summer, golden chinars in autumn and snow in winter.",
        "related": ["kashmir-paradise-6-days"],
        "content": (
            "<p>Kashmir is a year-round destination. The right month depends on what you want to see.</p>"
            "<h2>March to May: spring</h2><p>Pleasant days and blooming gardens. Popular with families and couples.</p>"
            "<h2>June to August: summer</h2><p>Green meadows in Gulmarg, Pahalgam and Sonmarg. The busiest season, so book early.</p>"
            "<h2>September to November: autumn</h2><p>Clear skies and golden chinar trees. Great for photography.</p>"
            "<h2>December to February: winter</h2><p>Snow in Gulmarg. Pack warm and expect some road closures after heavy snowfall.</p>"
            "<p>Not sure which month suits you? Send us an enquiry and our Kashmir expert will help.</p>"
        ),
    },
    {
        "slug": "how-our-group-tours-work",
        "title": "How Hanumant Holidays group tours work",
        "category": "about-us",
        "tags": ["group-tours", "faq"],
        "cover": "himachal",
        "excerpt": "Fixed dates, a tour manager from start to finish, pure veg and Jain food, and one simple price.",
        "related": [],
        "content": (
            "<p>Group tours are the easiest way to travel: we take care of the plan, and you enjoy the trip.</p>"
            "<h2>Fixed dates, small groups</h2><p>Every departure has a fixed date and a limited number of seats.</p>"
            "<h2>A tour manager throughout</h2><p>One person looks after the group from the first day to the last.</p>"
            "<h2>Food you can trust</h2><p>Pure vegetarian meals on every group tour, with Jain food on request.</p>"
            "<h2>Simple booking</h2><p>Confirm your seats with a 25% advance and pay the balance 21 days before departure.</p>"
        ),
    },
]


def as_future(iso: str, today: date) -> date:
    d = date.fromisoformat(iso)
    while d <= today:
        d += timedelta(weeks=52)  # keeps the weekday
    return d


def destination_country(area: str, region: str) -> str:
    if region == "india":
        return "India"
    return area if area in INTERNATIONAL_AREAS else area.split(",")[-1].strip()


async def reset(db: Any) -> None:
    tables = [
        "payments",
        "travellers",
        "bookings",
        "enquiry_notes",
        "enquiries",
        "reference_counters",
        "newsletter_subscribers",
        "departures",
        "package_faqs",
        "package_hotels",
        "package_inclusions",
        "itinerary_days",
        "package_images",
        "package_themes",
        "package_destinations",
        "testimonials",
        "packages",
        "destinations",
        "themes",
        "cancellation_policies",
        "faqs",
        "blog_posts",
        "banners",
        "coupons",
        "site_settings",
        "audit_logs",
    ]
    await db.execute(text(f"TRUNCATE {', '.join(tables)} RESTART IDENTITY CASCADE"))
    await db.commit()


async def seed_users(db: Any) -> list[str]:
    created = []
    for role, email_var, pass_var, name in (
        (UserRole.admin, "ADMIN_EMAIL", "ADMIN_PASSWORD", settings.admin_name),
        (UserRole.staff, "STAFF_EMAIL", "STAFF_PASSWORD", "Sales Team"),
    ):
        email = (os.environ.get(email_var) or (settings.admin_email if role == UserRole.admin else "") or "").lower()
        password = os.environ.get(pass_var) or (
            settings.admin_password.get_secret_value() if role == UserRole.admin and settings.admin_password else ""
        )
        if not email or not password:
            continue
        if await db.scalar(select(User).where(User.email == email)):
            continue
        db.add(User(name=name, email=email, password_hash=hash_password(password), role=role))
        created.append(f"{role.value}: {email}")
    await db.commit()
    return created


_UNSPLASH_ID = re.compile(r"^\d{10,}-[0-9a-f]{6,}$")


def unsplash_url(value: str) -> str:
    """catalog.json holds bare Unsplash photo ids (as the frontend's sample data does); store full URLs."""
    return (
        f"https://images.unsplash.com/photo-{value}?auto=format&fit=crop&q=80" if _UNSPLASH_ID.match(value) else value
    )


def _with_image_urls(data: Any) -> Any:
    if isinstance(data, dict):
        return {k: _with_image_urls(v) for k, v in data.items()}
    if isinstance(data, list):
        return [_with_image_urls(v) for v in data]
    return unsplash_url(data) if isinstance(data, str) else data


async def seed_catalog(db: Any) -> dict[str, int]:
    data = _with_image_urls(json.loads(CATALOG.read_text()))
    today = today_ist()
    img_by_key: dict[str, str] = {}

    policies = {
        "india": CancellationPolicy(
            name="Domestic tours",
            slabs=[
                {"days_before": 45, "refund_percent": 90},
                {"days_before": 30, "refund_percent": 75},
                {"days_before": 15, "refund_percent": 50},
                {"days_before": 7, "refund_percent": 25},
            ],
            terms="Refunds are on the tour cost paid. Non-refundable train/flight tickets, permits and helicopter "
            "bookings are deducted at actuals. No refund for cancellations within 7 days of departure or no-shows.",
        ),
        "international": CancellationPolicy(
            name="International tours",
            slabs=[
                {"days_before": 60, "refund_percent": 85},
                {"days_before": 45, "refund_percent": 60},
                {"days_before": 30, "refund_percent": 40},
                {"days_before": 15, "refund_percent": 15},
            ],
            terms="Visa fees, issued air tickets and non-refundable hotel deposits are deducted at actuals. "
            "No refund for cancellations within 15 days of departure.",
        ),
    }
    db.add_all(policies.values())

    themes: dict[str, Theme] = {}
    for i, t in enumerate(data["themes"]):
        themes[t["slug"]] = Theme(slug=t["slug"], name=t["name"], icon=t["icon"], sort_order=i)
    db.add_all(themes.values())

    dests: dict[str, Destination] = {}
    for i, d in enumerate(data["destinations"]):
        dests[d["slug"]] = Destination(
            slug=d["slug"],
            name=d["name"],
            region=Region(d["region"]),
            area=d["area"],
            country=d.get("country") or destination_country(d["area"], d["region"]),
            tagline=d["tagline"],
            description=d["description"],
            image=d["image"],
            best_time=d["best_time"],
            ideal_duration=d["ideal_duration"],
            nearest_airport=d["nearest_airport"],
            highlights=d["highlights"],
            is_featured=bool(d.get("is_featured")),
            sort_order=i,
        )
        img_by_key[d["slug"]] = d["image"]
    db.add_all(dests.values())
    await db.flush()

    departures = 0
    packages: dict[str, Package] = {}
    for i, p in enumerate(data["packages"]):
        inc = p["includes"]
        pkg = Package(
            slug=p["slug"],
            code=p["code"],
            title=p["title"],
            summary=p["summary"],
            description=p["summary"],
            region=Region(p["region"]),
            tour_type=TourType(p["tour_type"]),
            duration_days=p["duration_days"],
            duration_nights=p["duration_nights"],
            route=p["route"],
            start_city=p["start_city"],
            end_city=p["route"][-1] if p["route"] else p["start_city"],
            highlights=p["highlights"],
            includes_flights=inc["flights"],
            includes_hotel=inc["hotel"],
            includes_meals=inc["meals"],
            includes_transfers=inc["transfers"],
            includes_sightseeing=inc["sightseeing"],
            meal_plan=MealPlan(p["meal_plan"]),
            base_price=p["base_price"],
            original_price=p.get("original_price"),
            price_unit=PriceUnit(p["price_unit"]),
            rating_avg=p["rating"],
            rating_count=p["rating_count"],
            is_bestseller=bool(p.get("is_bestseller")),
            is_featured_of_month=bool(p.get("is_featured_of_month")),
            is_featured=bool(p.get("is_bestseller")),
            is_published=True,
            sort_order=i,
            cover_image=p["images"][0],
            cancellation_policy=policies[p["region"]],
            destinations=[dests[s] for s in p["destinations"] if s in dests],
            themes=[themes[s] for s in p["themes"] if s in themes],
            images=[
                PackageImage(url=url, alt=f"{p['title']}: photo {n + 1}", sort_order=n)
                for n, url in enumerate(p["images"])
            ],
            itinerary=[
                ItineraryDay(
                    day_number=d["day"],
                    title=d["title"],
                    description=d["description"],
                    meals=d["meals"],
                    overnight_city=d.get("overnight"),
                )
                for d in p["itinerary"]
            ],
            inclusions=[
                PackageInclusion(kind=InclusionKind.inclusion, text=t, sort_order=n)
                for n, t in enumerate(p["inclusions"])
            ]
            + [
                PackageInclusion(kind=InclusionKind.exclusion, text=t, sort_order=n)
                for n, t in enumerate(p["exclusions"])
            ],
            hotels=[
                PackageHotel(
                    city=h["city"],
                    hotel_name=h["name"],
                    star_category=h["stars"],
                    nights=h["nights"],
                    note="or similar",
                    sort_order=n,
                )
                for n, h in enumerate(p["hotels"])
            ],
            faqs=[
                PackageFaq(question=f["question"], answer=f["answer"], sort_order=n) for n, f in enumerate(p["faqs"])
            ],
        )
        for d in p["departures"]:
            start = as_future(d["start_date"], today)
            dep = Departure(
                start_date=start,
                end_date=start + timedelta(days=p["duration_days"] - 1),
                total_seats=d["total_seats"],
                booked_seats=d["total_seats"] - d["seats_left"],
                price_twin=d["price_twin"],
                price_triple=d["price_triple"],
                price_single=d["price_single"],
                price_child_with_bed=d["price_child"],
                price_child_no_bed=round(d["price_child"] * 0.8),
                price_infant=0 if p["region"] == "india" else round(d["price_twin"] * 0.15),
                tags=["senior_special"] if "senior-citizen" in p["themes"] else [],
            )
            refresh_status(dep)
            pkg.departures.append(dep)
            departures += 1
        packages[p["slug"]] = pkg
        img_by_key.setdefault(p["slug"], p["images"][0])
    db.add_all(packages.values())
    await db.flush()

    by_title = {p.title: p for p in packages.values()}
    for i, t in enumerate(data["testimonials"]):
        reviewed = by_title.get(t["tour"])
        db.add(
            Testimonial(
                customer_name=t["name"],
                city=t["city"],
                tour_name=t["tour"],
                package_id=reviewed.id if reviewed else None,
                rating=t["rating"],
                body=t["quote"],
                photo_url=t["photo"],
                travel_month=t["month"],
                is_featured=i < 4,
                source=TestimonialSource.site,
                sort_order=i,
            )
        )
    for i, f in enumerate(data["home_faqs"]):
        db.add(Faq(scope="home", question=f["question"], answer=f["answer"], sort_order=i))

    now = datetime.now(UTC)
    for i, post in enumerate(BLOG_POSTS):
        db.add(
            BlogPost(
                slug=post["slug"],
                title=post["title"],
                excerpt=post["excerpt"],
                content=post["content"],
                cover_image=img_by_key.get(str(post["cover"])) or next(iter(img_by_key.values())),
                category=post["category"],
                tags=post["tags"],
                reading_minutes=3,
                related_package_slugs=[s for s in post["related"] if s in packages],
                is_published=True,
                published_at=now - timedelta(days=7 * (i + 1)),
            )
        )

    db.add_all(
        [
            Banner(
                title="Early-bird offer on summer group tours",
                subtitle="Book 60 days ahead and save up to ₹7,500 per booking with code EARLYBIRD10.",
                image=img_by_key.get("kashmir", ""),
                cta_text="See group tours",
                cta_url="/group-tours",
                placement=BannerPlacement.home_hero,
                ends_at=now + timedelta(days=120),
            ),
            Banner(
                title="First trip with us? Get 5% off",
                subtitle="Use code WELCOME5 at checkout (up to ₹2,500).",
                image=img_by_key.get("dubai", ""),
                cta_text="Explore tours",
                cta_url="/tours",
                placement=BannerPlacement.offers_page,
            ),
        ]
    )
    db.add_all(
        [
            Coupon(
                code="WELCOME5",
                description="5% off your first booking",
                discount_type=DiscountType.percent,
                value=5,
                max_discount=2500,
                min_amount=15000,
            ),
            Coupon(
                code="EARLYBIRD10",
                description="10% off when booking 60+ days ahead",
                discount_type=DiscountType.percent,
                value=10,
                max_discount=7500,
                min_amount=50000,
                valid_to=now + timedelta(days=120),
                usage_limit=200,
            ),
        ]
    )
    db.add(SiteSettings(id=1, data=SITE_SETTINGS))
    await db.commit()
    return {
        "destinations": len(dests),
        "themes": len(themes),
        "packages": len(packages),
        "departures": departures,
        "testimonials": len(data["testimonials"]),
        "faqs": len(data["home_faqs"]),
        "blog_posts": len(BLOG_POSTS),
    }


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true", help="wipe content and sales data first")
    args = parser.parse_args()
    if args.reset and settings.is_production:
        print("Refusing to --reset in production.", file=sys.stderr)
        return 1

    async with SessionFactory() as db:
        if args.reset:
            await reset(db)
        existing = await db.scalar(select(func.count()).select_from(Package))
        if existing:
            print(f"Database already has {existing} packages. Use --reset to start over.")
        else:
            counts = await seed_catalog(db)
            print("Seeded:", ", ".join(f"{v} {k}" for k, v in counts.items()))
        users = await seed_users(db)
        print("Users created:", ", ".join(users) if users else "none (set ADMIN_EMAIL and ADMIN_PASSWORD)")
    await engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
