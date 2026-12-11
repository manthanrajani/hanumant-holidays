"""Admin: packages (nested editor), departures and manifests."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response, status

from app.api.deps import DB, AdminUser, ClientIP, StaffUser
from app.models.enums import Region, UserRole
from app.schemas.admin import (
    DepartureAdminOut,
    DepartureIn,
    DepartureUpdate,
    PackageAdminOut,
    PackageAdminRow,
    PackageIn,
    PublishIn,
    ReorderIn,
)
from app.schemas.common import ERROR_RESPONSES, Page
from app.services import admin_packages as svc

router = APIRouter()


@router.get("/packages", response_model=Page[PackageAdminRow], summary="List packages (including drafts)")
async def list_packages(
    db: DB,
    _: StaffUser,
    q: Annotated[str | None, Query(max_length=100)] = None,
    region: Region | None = None,
    published: bool | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> Page[PackageAdminRow]:
    return await svc.list_packages(db, q=q, region=region, published=published, page=page, size=page_size)


@router.get(
    "/packages/{package_id}",
    response_model=PackageAdminOut,
    responses=ERROR_RESPONSES,
    summary="Get a package for editing",
)
async def get_package(db: DB, _: StaffUser, package_id: uuid.UUID) -> PackageAdminOut:
    return svc.to_admin_out(await svc.load_full(db, package_id))


@router.post(
    "/packages",
    response_model=PackageAdminOut,
    status_code=status.HTTP_201_CREATED,
    responses=ERROR_RESPONSES,
    summary="Create a package with itinerary, hotels, images and FAQs",
)
async def create_package(db: DB, ip: ClientIP, user: StaffUser, body: PackageIn) -> PackageAdminOut:
    return await svc.create_package(db, body, user, ip)


@router.put(
    "/packages/{package_id}",
    response_model=PackageAdminOut,
    responses=ERROR_RESPONSES,
    summary="Save a package (replaces nested lists)",
)
async def update_package(
    db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID, body: PackageIn
) -> PackageAdminOut:
    return await svc.update_package(db, package_id, body, user, ip)


@router.delete(
    "/packages/{package_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=ERROR_RESPONSES,
    summary="Delete a package (soft delete)",
)
async def delete_package(db: DB, ip: ClientIP, user: AdminUser, package_id: uuid.UUID) -> Response:
    await svc.delete_package(db, package_id, user, ip)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/packages/{package_id}/duplicate",
    response_model=PackageAdminOut,
    status_code=status.HTTP_201_CREATED,
    responses=ERROR_RESPONSES,
    summary="Duplicate a package as a draft",
)
async def duplicate_package(db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID) -> PackageAdminOut:
    return await svc.duplicate_package(db, package_id, user, ip)


@router.patch(
    "/packages/{package_id}/publish",
    response_model=PackageAdminOut,
    responses=ERROR_RESPONSES,
    summary="Publish or unpublish",
)
async def publish_package(
    db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID, body: PublishIn
) -> PackageAdminOut:
    return await svc.set_published(db, package_id, body.is_published, user, ip)


@router.patch(
    "/packages/{package_id}/images/reorder",
    response_model=PackageAdminOut,
    responses=ERROR_RESPONSES,
    summary="Reorder gallery images (first becomes the cover)",
)
async def reorder_images(
    db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID, body: ReorderIn
) -> PackageAdminOut:
    return await svc.reorder(db, package_id, body.ids, "images", user, ip)


@router.patch(
    "/packages/{package_id}/itinerary/reorder",
    response_model=PackageAdminOut,
    responses=ERROR_RESPONSES,
    summary="Reorder itinerary days",
)
async def reorder_itinerary(
    db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID, body: ReorderIn
) -> PackageAdminOut:
    return await svc.reorder(db, package_id, body.ids, "itinerary", user, ip)


@router.get("/packages/{package_id}/departures", response_model=list[DepartureAdminOut], summary="List departures")
async def list_departures(
    db: DB, _: StaffUser, package_id: uuid.UUID, include_past: bool = False
) -> list[DepartureAdminOut]:
    return await svc.list_departures(db, package_id, include_past)


@router.post(
    "/packages/{package_id}/departures",
    response_model=DepartureAdminOut,
    status_code=status.HTTP_201_CREATED,
    responses=ERROR_RESPONSES,
    summary="Add a departure",
)
async def create_departure(
    db: DB, ip: ClientIP, user: StaffUser, package_id: uuid.UUID, body: DepartureIn
) -> DepartureAdminOut:
    return await svc.create_departure(db, package_id, body, user, ip)


@router.patch(
    "/departures/{departure_id}",
    response_model=DepartureAdminOut,
    responses=ERROR_RESPONSES,
    summary="Update a departure (prices, seats, close bookings)",
)
async def update_departure(
    db: DB, ip: ClientIP, user: StaffUser, departure_id: uuid.UUID, body: DepartureUpdate
) -> DepartureAdminOut:
    return await svc.update_departure(db, departure_id, body, user, ip)


@router.delete(
    "/departures/{departure_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=ERROR_RESPONSES,
    summary="Delete a departure without bookings",
)
async def delete_departure(db: DB, ip: ClientIP, user: AdminUser, departure_id: uuid.UUID) -> Response:
    await svc.delete_departure(db, departure_id, user, ip)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/departures/{departure_id}/manifest.csv",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}}, **ERROR_RESPONSES},
    summary="Passenger manifest (CSV)",
    description="Full ID numbers are included only for admins.",
)
async def manifest(db: DB, user: StaffUser, departure_id: uuid.UUID) -> Response:
    filename, body = await svc.manifest_csv(db, departure_id, include_ids=user.role == UserRole.admin)
    return Response(
        body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"},
    )
