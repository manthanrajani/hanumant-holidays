"""Generic admin CRUD router: list / get / create / patch / delete with audit, slugs and revalidation.

PATCH merges the stored values with the sent fields and re-validates the *full* input schema, so
every validator (slug format, coupon rules, date windows...) also runs on partial updates.
NOTE: no `from __future__ import annotations` here: FastAPI must see real types on the closures.
"""

import uuid
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field
from typing import Annotated, Any, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, ValidationError, create_model
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import DB, ClientIP, require_role
from app.core.exceptions import Conflict, NotFound, ValidationFailed
from app.models import User
from app.models.base import model_to_dict
from app.models.enums import UserRole
from app.schemas.common import ERROR_RESPONSES, Page
from app.services.audit import diff, record
from app.services.content_events import content_changed
from app.utils.text import sanitize_html, slugify, utcnow

Hook = Callable[[AsyncSession, Any, dict[str, Any]], Awaitable[None]]


@dataclass
class CrudSpec:
    path: str
    model: type[Any]
    in_schema: type[BaseModel]
    out_schema: type[BaseModel]
    entity: str
    label: str
    tags: Callable[[Any], list[str]] = lambda _: []
    slug_source: str | None = None
    html_fields: tuple[str, ...] = ()
    search: tuple[str, ...] = ()
    order_by: Sequence[Any] = ()
    soft_delete: bool = False
    write_roles: tuple[UserRole, ...] = (UserRole.admin, UserRole.staff)
    delete_roles: tuple[UserRole, ...] = (UserRole.admin,)
    before_save: Hook | None = None
    filters: dict[str, Any] = field(default_factory=dict)


def partial_model(schema: type[BaseModel]) -> type[BaseModel]:
    fields: dict[str, Any] = {name: (Optional[f.annotation], None) for name, f in schema.model_fields.items()}  # noqa: UP045
    return create_model(f"{schema.__name__}Patch", **fields)


async def unique_slug(db: AsyncSession, model: type[Any], base: str, exclude_id: uuid.UUID | None = None) -> str:
    slug, n = base, 2
    while True:
        stmt = select(model.id).where(model.slug == slug)
        if exclude_id:
            stmt = stmt.where(model.id != exclude_id)
        if await db.scalar(stmt) is None:
            return slug
        slug = f"{base}-{n}"
        n += 1


def _conflict_message(exc: IntegrityError, label: str) -> str:
    text = str(exc.orig)
    for key in ("slug", "code", "email"):
        if f"({key})" in text:
            return f"A {label} with this {key} already exists."
    return f"This {label} conflicts with existing data."


def build_crud_router(spec: CrudSpec) -> APIRouter:
    router = APIRouter(prefix=spec.path)
    Writer = Annotated[User, Depends(require_role(*spec.write_roles))]
    Deleter = Annotated[User, Depends(require_role(*spec.delete_roles))]
    Reader = Annotated[User, Depends(require_role(UserRole.admin, UserRole.staff))]
    InSchema = spec.in_schema
    OutSchema = spec.out_schema
    PatchSchema = partial_model(spec.in_schema)
    has_slug = hasattr(spec.model, "slug") and "slug" in spec.in_schema.model_fields
    label = spec.label

    def base_query() -> Any:
        stmt = select(spec.model)
        if spec.soft_delete:
            stmt = stmt.where(spec.model.deleted_at.is_(None))
        return stmt

    async def load(db: AsyncSession, item_id: uuid.UUID) -> Any:
        obj = (await db.scalars(base_query().where(spec.model.id == item_id))).first()
        if obj is None:
            raise NotFound(f"{label.capitalize()} not found")
        return obj

    async def prepare(db: AsyncSession, data: dict[str, Any], obj: Any | None) -> dict[str, Any]:
        for name in spec.html_fields:
            if data.get(name) is not None:
                data[name] = sanitize_html(data[name])
        if has_slug and spec.slug_source:
            if not data.get("slug"):
                data["slug"] = getattr(obj, "slug", None) or slugify(str(data.get(spec.slug_source, "")))
            data["slug"] = await unique_slug(db, spec.model, data["slug"], getattr(obj, "id", None))
        return data

    async def commit(db: AsyncSession, flush_only: bool = False) -> None:
        try:
            await (db.flush() if flush_only else db.commit())
        except IntegrityError as exc:
            await db.rollback()
            raise Conflict(_conflict_message(exc, label)) from exc

    @router.get("", response_model=Page[OutSchema], summary=f"List {label}s")  # type: ignore[valid-type]
    async def list_items(
        db: DB,
        _: Reader,
        page: Annotated[int, Query(ge=1)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 25,
        q: Annotated[str | None, Query(max_length=100)] = None,
    ) -> Any:
        stmt = base_query()
        if q and spec.search:
            like = f"%{q.strip()}%"
            stmt = stmt.where(or_(*[getattr(spec.model, f).ilike(like) for f in spec.search]))
        total = await db.scalar(select(func.count()).select_from(stmt.subquery()))
        order = spec.order_by or (spec.model.created_at.desc(),)
        rows = (await db.scalars(stmt.order_by(*order).limit(page_size).offset((page - 1) * page_size))).all()
        return Page[OutSchema].build(  # type: ignore[valid-type]
            [OutSchema.model_validate(r) for r in rows], int(total or 0), page, page_size
        )

    @router.get("/{item_id}", response_model=OutSchema, responses=ERROR_RESPONSES, summary=f"Get a {label}")
    async def get_item(db: DB, _: Reader, item_id: uuid.UUID) -> Any:
        return OutSchema.model_validate(await load(db, item_id))

    @router.post(
        "",
        response_model=OutSchema,
        status_code=status.HTTP_201_CREATED,
        responses=ERROR_RESPONSES,
        summary=f"Create a {label}",
    )
    async def create_item(db: DB, ip: ClientIP, user: Writer, body: InSchema) -> Any:  # type: ignore[valid-type]
        data = await prepare(db, body.model_dump(), None)  # type: ignore[attr-defined]
        if spec.before_save:
            await spec.before_save(db, None, data)
        obj = spec.model(**data)
        db.add(obj)
        await commit(db, flush_only=True)
        await record(
            db,
            user=user,
            action="create",
            entity=spec.entity,
            entity_id=obj.id,
            summary=str(data.get(spec.slug_source or "", "") or ""),
            ip=ip,
        )
        await commit(db)
        await content_changed(spec.tags(obj))
        return OutSchema.model_validate(obj)

    @router.patch("/{item_id}", response_model=OutSchema, responses=ERROR_RESPONSES, summary=f"Update a {label}")
    async def update_item(db: DB, ip: ClientIP, user: Writer, item_id: uuid.UUID, body: PatchSchema) -> Any:  # type: ignore[valid-type]
        obj = await load(db, item_id)
        before = model_to_dict(obj)
        old_tags = spec.tags(obj)
        current = {k: before.get(k) for k in InSchema.model_fields if k in before}
        try:
            merged = InSchema.model_validate({**current, **body.model_dump(exclude_unset=True)})  # type: ignore[attr-defined]
        except ValidationError as exc:
            fields = {
                ".".join(map(str, e["loc"])) or "body": e["msg"].removeprefix("Value error, ") for e in exc.errors()
            }
            raise ValidationFailed(fields=fields) from exc
        data = await prepare(db, merged.model_dump(), obj)
        if spec.before_save:
            await spec.before_save(db, obj, data)
        for key, value in data.items():
            setattr(obj, key, value)
        changes = diff(before, model_to_dict(obj))
        if changes:
            await record(db, user=user, action="update", entity=spec.entity, entity_id=obj.id, changes=changes, ip=ip)
        await commit(db)
        await db.refresh(obj)
        await content_changed(old_tags + spec.tags(obj))
        return OutSchema.model_validate(obj)

    @router.delete(
        "/{item_id}", status_code=status.HTTP_204_NO_CONTENT, responses=ERROR_RESPONSES, summary=f"Delete a {label}"
    )
    async def delete_item(db: DB, ip: ClientIP, user: Deleter, item_id: uuid.UUID) -> Response:
        obj = await load(db, item_id)
        tags = spec.tags(obj)
        if spec.soft_delete:
            obj.deleted_at = utcnow()
            if hasattr(obj, "is_published"):
                obj.is_published = False
            if has_slug:
                # Free the slug so a new item can reuse it.
                obj.slug = f"{obj.slug}--deleted-{uuid.uuid4().hex[:6]}"[:120]
        else:
            await db.delete(obj)
        await record(db, user=user, action="delete", entity=spec.entity, entity_id=item_id, ip=ip)
        try:
            await db.commit()
        except IntegrityError as exc:
            await db.rollback()
            raise Conflict(f"This {label} is still in use and cannot be deleted.") from exc
        await content_changed(tags)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router
