"""Admin: dashboard, site settings, uploads, audit log and staff users."""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, File, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from app.api.deps import DB, AdminUser, ClientIP, StaffUser
from app.core.config import settings
from app.core.exceptions import AppError, Conflict, NotFound
from app.core.security import hash_password
from app.integrations.storage import store_image
from app.models import AuditLog, SiteSettings, User
from app.models.base import model_to_dict
from app.schemas.admin import AuditLogOut, DashboardOut, PasswordResetIn, SettingsIn, UploadOut, UserCreate, UserUpdate
from app.schemas.auth import UserOut
from app.schemas.common import ERROR_RESPONSES, Message, Page
from app.schemas.public import PublicSettingsOut
from app.services import auth as auth_service
from app.services.audit import diff, record
from app.services.catalog import public_settings_from
from app.services.content_events import content_changed
from app.services.dashboard import dashboard

router = APIRouter()


@router.get("/dashboard", response_model=DashboardOut, summary="KPIs for a date range (IST)")
async def get_dashboard(
    db: DB, _: StaffUser, date_from: date | None = None, date_to: date | None = None
) -> DashboardOut:
    if date_from and date_to and date_from > date_to:
        raise AppError("date_from must be before date_to", code="VALIDATION_ERROR", status_code=422)
    return await dashboard(db, date_from, date_to)


@router.get("/settings", response_model=PublicSettingsOut, summary="Site settings")
async def get_settings(db: DB, _: StaffUser) -> PublicSettingsOut:
    row = await db.get(SiteSettings, 1)
    return public_settings_from(row.data if row else {})


@router.put("/settings", response_model=PublicSettingsOut, summary="Update site settings (admin)")
async def put_settings(db: DB, ip: ClientIP, user: AdminUser, body: SettingsIn) -> PublicSettingsOut:
    row = await db.get(SiteSettings, 1)
    before = dict(row.data) if row else {}
    data = body.model_dump(mode="json")
    if row is None:
        db.add(SiteSettings(id=1, data=data))
    else:
        row.data = data
    await record(db, user=user, action="update", entity="settings", entity_id="1", changes=diff(before, data), ip=ip)
    await db.commit()
    await content_changed(["settings"])
    return public_settings_from(data)


@router.post(
    "/uploads",
    response_model=UploadOut,
    status_code=status.HTTP_201_CREATED,
    responses={413: {"description": "Larger than 10 MB"}, 415: {"description": "Not a JPG, PNG or WebP image"}},
    summary="Upload an image",
    description="Validated by content, re-encoded to WebP (max 2400 px), EXIF removed, random file name. "
    "Returns the URL plus a tiny blur placeholder.",
)
async def upload(
    _: StaffUser, file: Annotated[UploadFile, File(description="JPG, PNG or WebP, up to 10 MB")]
) -> UploadOut:
    data = await file.read(settings.upload_max_bytes + 1)
    if len(data) > settings.upload_max_bytes:
        raise AppError("Image is larger than 10 MB.", code="PAYLOAD_TOO_LARGE", status_code=413)
    result = await store_image(data)
    return UploadOut(url=result.url, width=result.width, height=result.height, blur_data_url=result.blur_data_url)


@router.get("/audit-logs", response_model=Page[AuditLogOut], summary="Audit log (admin)")
async def audit_logs(
    db: DB,
    _: AdminUser,
    entity: Annotated[str | None, Query(max_length=40)] = None,
    entity_id: Annotated[str | None, Query(max_length=64)] = None,
    user_id: uuid.UUID | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 50,
) -> Page[AuditLogOut]:
    stmt = select(AuditLog)
    if entity:
        stmt = stmt.where(AuditLog.entity == entity)
    if entity_id:
        stmt = stmt.where(AuditLog.entity_id == entity_id)
    if user_id:
        stmt = stmt.where(AuditLog.user_id == user_id)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = (
        await db.scalars(
            stmt.options(joinedload(AuditLog.user).load_only(User.name))
            .order_by(AuditLog.created_at.desc())
            .limit(page_size)
            .offset((page - 1) * page_size)
        )
    ).all()
    items = [
        AuditLogOut(
            id=r.id,
            user_id=r.user_id,
            user_name=r.user.name if r.user else None,
            action=r.action,
            entity=r.entity,
            entity_id=r.entity_id,
            summary=r.summary,
            diff=r.diff,
            created_at=r.created_at,
        )
        for r in rows
    ]
    return Page[AuditLogOut].build(items, int(total or 0), page, page_size)


# ---------- users ----------


@router.get("/users", response_model=list[UserOut], summary="Team members")
async def list_users(db: DB, _: StaffUser) -> list[UserOut]:
    rows = (await db.scalars(select(User).order_by(User.is_active.desc(), User.name))).all()
    return [UserOut.model_validate(u) for u in rows]


@router.post(
    "/users",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    responses=ERROR_RESPONSES,
    summary="Add a team member (admin)",
)
async def create_user(db: DB, ip: ClientIP, admin: AdminUser, body: UserCreate) -> UserOut:
    user = User(
        name=body.name,
        email=body.email.lower(),
        phone=body.phone,
        role=body.role,
        password_hash=hash_password(body.password),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise Conflict("A user with this email already exists.") from exc
    await record(db, user=admin, action="create", entity="user", entity_id=user.id, summary=user.email, ip=ip)
    await db.commit()
    return UserOut.model_validate(user)


async def _user(db: DB, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFound("User not found")
    return user


@router.patch(
    "/users/{user_id}", response_model=UserOut, responses=ERROR_RESPONSES, summary="Update a team member (admin)"
)
async def update_user(db: DB, ip: ClientIP, admin: AdminUser, user_id: uuid.UUID, body: UserUpdate) -> UserOut:
    user = await _user(db, user_id)
    if user.id == admin.id and (body.is_active is False or (body.role and body.role != admin.role)):
        raise AppError("You cannot deactivate yourself or change your own role.", code="FORBIDDEN", status_code=403)
    before = model_to_dict(user)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(user, key, value)
    if body.is_active is False or (body.role and body.role != before["role"]):
        await auth_service.revoke_all(db, user)  # takes effect immediately
    await record(
        db,
        user=admin,
        action="update",
        entity="user",
        entity_id=user.id,
        changes=diff(before, model_to_dict(user)),
        ip=ip,
    )
    await db.commit()
    return UserOut.model_validate(user)


@router.post(
    "/users/{user_id}/reset-password",
    response_model=Message,
    responses=ERROR_RESPONSES,
    summary="Set a new password for a team member (admin)",
)
async def reset_password(db: DB, ip: ClientIP, admin: AdminUser, user_id: uuid.UUID, body: PasswordResetIn) -> Message:
    user = await _user(db, user_id)
    user.password_hash = hash_password(body.password)
    user.failed_login_count = 0
    user.locked_until = None
    await auth_service.revoke_all(db, user)
    await record(db, user=admin, action="reset_password", entity="user", entity_id=user.id, ip=ip)
    await db.commit()
    return Message(detail="Password updated. They have been signed out everywhere.")
