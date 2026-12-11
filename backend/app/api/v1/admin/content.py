"""Admin CRUD for simple content types, built from CrudSpec."""

from typing import Any

from fastapi import APIRouter
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.admin.crud import CrudSpec, build_crud_router
from app.models import Banner, BlogPost, CancellationPolicy, Coupon, Destination, Faq, Testimonial, Theme
from app.models.enums import UserRole
from app.schemas.admin import (
    BannerAdminOut,
    BannerIn,
    BlogPostAdminOut,
    BlogPostIn,
    CancellationPolicyAdminOut,
    CancellationPolicyIn,
    CouponAdminOut,
    CouponIn,
    DestinationAdminOut,
    DestinationIn,
    FaqAdminOut,
    FaqItemIn,
    TestimonialAdminOut,
    TestimonialIn,
    ThemeAdminOut,
    ThemeIn,
)
from app.utils.text import strip_tags, utcnow


async def _blog_before_save(_: AsyncSession, __: Any, data: dict[str, Any]) -> None:
    if data.get("is_published") and not data.get("published_at"):
        data["published_at"] = utcnow()
    words = len((strip_tags(data.get("content") or "") or "").split())
    data["reading_minutes"] = max(1, round(words / 200))


SPECS = [
    CrudSpec(
        path="/themes",
        model=Theme,
        in_schema=ThemeIn,
        out_schema=ThemeAdminOut,
        entity="theme",
        label="theme",
        tags=lambda o: ["themes", "packages"],
        slug_source="name",
        search=("name", "slug"),
        order_by=(Theme.sort_order, Theme.name),
    ),
    CrudSpec(
        path="/destinations",
        model=Destination,
        in_schema=DestinationIn,
        out_schema=DestinationAdminOut,
        entity="destination",
        label="destination",
        tags=lambda o: ["destinations", f"destination:{o.slug}", "packages"],
        slug_source="name",
        html_fields=("description",),
        search=("name", "slug", "area"),
        soft_delete=True,
        order_by=(Destination.sort_order, Destination.name),
    ),
    CrudSpec(
        path="/testimonials",
        model=Testimonial,
        in_schema=TestimonialIn,
        out_schema=TestimonialAdminOut,
        entity="testimonial",
        label="testimonial",
        tags=lambda o: ["testimonials"],
        search=("customer_name", "city", "tour_name"),
        order_by=(Testimonial.sort_order, Testimonial.created_at.desc()),
    ),
    CrudSpec(
        path="/faqs",
        model=Faq,
        in_schema=FaqItemIn,
        out_schema=FaqAdminOut,
        entity="faq",
        label="FAQ",
        tags=lambda o: ["faqs"],
        search=("question", "scope"),
        order_by=(Faq.scope, Faq.sort_order),
    ),
    CrudSpec(
        path="/blog",
        model=BlogPost,
        in_schema=BlogPostIn,
        out_schema=BlogPostAdminOut,
        entity="blog_post",
        label="blog post",
        tags=lambda o: ["blog", f"blog:{o.slug}"],
        slug_source="title",
        html_fields=("content",),
        search=("title", "slug", "category"),
        soft_delete=True,
        before_save=_blog_before_save,
        order_by=(BlogPost.created_at.desc(),),
    ),
    CrudSpec(
        path="/banners",
        model=Banner,
        in_schema=BannerIn,
        out_schema=BannerAdminOut,
        entity="banner",
        label="banner",
        tags=lambda o: ["offers"],
        search=("title",),
        order_by=(Banner.placement, Banner.sort_order),
    ),
    CrudSpec(
        path="/coupons",
        model=Coupon,
        in_schema=CouponIn,
        out_schema=CouponAdminOut,
        entity="coupon",
        label="coupon",
        search=("code", "description"),
        write_roles=(UserRole.admin,),
    ),
    CrudSpec(
        path="/cancellation-policies",
        model=CancellationPolicy,
        in_schema=CancellationPolicyIn,
        out_schema=CancellationPolicyAdminOut,
        entity="cancellation_policy",
        label="cancellation policy",
        tags=lambda o: ["packages"],
        search=("name",),
        write_roles=(UserRole.admin,),
        order_by=(CancellationPolicy.name,),
    ),
]

router = APIRouter()
for spec in SPECS:
    router.include_router(build_crud_router(spec))
