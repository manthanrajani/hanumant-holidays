from datetime import timedelta

import httpx
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog, RefreshToken, User
from app.models.enums import UserRole
from tests.factories import PASSWORD, login, make_user


async def test_login_me_and_audit(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db, UserRole.staff, email="Staff@Example.com".lower())
    await db.commit()
    res = await client.post("/auth/login", json={"email": "STAFF@example.com", "password": PASSWORD})
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 900
    assert "hh_refresh" in res.headers["set-cookie"]
    assert "HttpOnly" in res.headers["set-cookie"]
    me = await client.get("/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.json()["email"] == user.email
    assert me.json()["role"] == "staff"
    assert "password_hash" not in me.json()
    assert await db.scalar(select(AuditLog).where(AuditLog.action == "login"))


async def test_wrong_password_and_unknown_user_look_the_same(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db)
    await db.commit()
    a = await client.post("/auth/login", json={"email": user.email, "password": "nope"})
    b = await client.post("/auth/login", json={"email": "ghost@example.com", "password": "nope"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json() == {"detail": "Incorrect email or password", "code": "INVALID_CREDENTIALS"}


async def test_lockout_after_five_failures(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db)
    await db.commit()
    for _ in range(5):
        await client.post("/auth/login", json={"email": user.email, "password": "wrong"})
    locked = await client.post("/auth/login", json={"email": user.email, "password": PASSWORD})
    assert locked.status_code == 423
    assert locked.json()["code"] == "ACCOUNT_LOCKED"


async def test_refresh_rotation_and_reuse_detection(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db)
    await db.commit()
    first = (await client.post("/auth/login", json={"email": user.email, "password": PASSWORD})).json()
    client.cookies.clear()
    rotated = await client.post("/auth/refresh", json={"refresh_token": first["refresh_token"]})
    assert rotated.status_code == 200
    second = rotated.json()
    assert second["refresh_token"] != first["refresh_token"]

    # A replay seconds later is a parallel request that lost the race: retryable, nothing revoked.
    race = await client.post("/auth/refresh", json={"refresh_token": first["refresh_token"]})
    assert race.status_code == 401
    assert race.json()["code"] == "REFRESH_RACE"

    # Past the grace window a replay means the token leaked: the whole family is revoked.
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.revoked_at.is_not(None))
        .values(revoked_at=RefreshToken.revoked_at - timedelta(minutes=1))
    )
    await db.commit()
    replay = await client.post("/auth/refresh", json={"refresh_token": first["refresh_token"]})
    assert replay.status_code == 401
    assert replay.json()["code"] == "INVALID_REFRESH_TOKEN"
    client.cookies.clear()
    after = await client.post("/auth/refresh", json={"refresh_token": second["refresh_token"]})
    assert after.status_code == 401


async def test_refresh_via_cookie_and_logout(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db)
    await db.commit()
    await client.post("/auth/login", json={"email": user.email, "password": PASSWORD})
    assert (await client.post("/auth/refresh")).status_code == 200  # cookie only
    assert (await client.post("/auth/logout")).status_code == 200
    client.cookies.clear()
    assert (await client.post("/auth/refresh")).status_code == 401


async def test_protected_routes_need_valid_token(client: httpx.AsyncClient) -> None:
    assert (await client.get("/auth/me")).status_code == 401
    assert (await client.get("/auth/me", headers={"Authorization": "Bearer junk"})).json()["code"] == "TOKEN_INVALID"
    assert (await client.get("/admin/dashboard")).status_code == 401


async def test_change_password_signs_out_everywhere(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db)
    await db.commit()
    headers = await login(client, user.email)
    weak = await client.post(
        "/auth/change-password", headers=headers, json={"current_password": PASSWORD, "new_password": "short"}
    )
    assert weak.status_code == 422
    ok = await client.post(
        "/auth/change-password", headers=headers, json={"current_password": PASSWORD, "new_password": "N3w-Strong-Pass"}
    )
    assert ok.status_code == 200
    assert (await client.get("/auth/me", headers=headers)).status_code == 401  # old access token is dead
    assert (
        await client.post("/auth/login", json={"email": user.email, "password": "N3w-Strong-Pass"})
    ).status_code == 200


async def test_deactivated_user_is_rejected(client: httpx.AsyncClient, db: AsyncSession) -> None:
    user = await make_user(db, UserRole.staff)
    await db.commit()
    headers = await login(client, user.email)
    fresh = await db.get(User, user.id)
    assert fresh is not None
    fresh.is_active = False
    fresh.token_version += 1
    await db.commit()
    assert (await client.get("/auth/me", headers=headers)).status_code == 401


async def test_login_accepts_internal_domains(client: httpx.AsyncClient, db: AsyncSession) -> None:
    # The seed script creates admins from ADMIN_EMAIL, which may use a reserved domain like .test.
    user = await make_user(db, email="owner@agency.test")
    await db.commit()
    res = await client.post("/auth/login", json={"email": "  Owner@Agency.TEST ", "password": PASSWORD})
    assert res.status_code == 200, res.text
    assert user.email == "owner@agency.test"
