import asyncio
import uuid

import jwt
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    decrypt_field,
    encrypt_field,
    hash_ip,
    hash_password,
    verify_password,
)
from app.integrations.email import _inr
from app.integrations.razorpay import payment_signature, verify_payment_signature, verify_webhook_signature
from app.services.admin_packages import _csv_safe
from app.services.references import format_reference, next_reference
from app.utils.ids import uuid7
from app.utils.text import normalize_phone, round_rupees, sanitize_html, slugify, strip_tags


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Kashmir – Paradise on Earth", "kashmir-paradise-on-earth"),
        ("  Char Dham Yatra (2027)!! ", "char-dham-yatra-2027"),
        ("Café Goa", "cafe-goa"),
        ("!!!", "item"),
    ],
)
def test_slugify(raw: str, expected: str) -> None:
    assert slugify(raw) == expected


@pytest.mark.parametrize("raw", ["9876543210", "+91 98765 43210", "098765-43210", "91 9876543210", "(987) 654-3210"])
def test_normalize_indian_mobile(raw: str) -> None:
    assert normalize_phone(raw) == "+919876543210"


def test_international_number_with_plus() -> None:
    assert normalize_phone("+44 7911 123456") == "+447911123456"


@pytest.mark.parametrize("raw", ["12345", "5876543210", "abc", "", "+91 22 1234 5678"])
def test_invalid_phones(raw: str) -> None:
    with pytest.raises(ValueError, match="valid"):
        normalize_phone(raw)


def test_sanitize_html_removes_scripts_and_handlers() -> None:
    dirty = '<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:evil()">x</a><img src=x onerror=y></p>'
    clean = sanitize_html(dirty) or ""
    assert "script" not in clean
    assert "onclick" not in clean
    assert "javascript:" not in clean
    assert "onerror" not in clean
    assert clean.startswith("<p>Hi")


def test_strip_tags() -> None:
    assert strip_tags("<b>Priya</b> <i>Mehta</i>") == "Priya Mehta"


def test_round_rupees_half_up() -> None:
    from decimal import Decimal

    assert round_rupees(Decimal("999.5")) == 1000
    assert round_rupees(Decimal("999.49")) == 999


def test_uuid7_is_version_7_and_time_ordered() -> None:
    ids = [uuid7() for _ in range(50)]
    assert all(i.version == 7 for i in ids)
    assert all(i.variant == uuid.RFC_4122 for i in ids)
    assert len(set(ids)) == 50
    assert [i.int >> 80 for i in ids] == sorted(i.int >> 80 for i in ids)


def test_password_hashing() -> None:
    h = hash_password("Secret-123")
    assert verify_password("Secret-123", h)
    assert not verify_password("secret-123", h)
    assert not verify_password("anything", None)
    assert not verify_password("anything", "not-a-hash")


def test_jwt_roundtrip_and_type_check() -> None:
    uid = uuid.uuid4()
    token, expires = create_access_token(uid, "admin", 3)
    payload = decode_access_token(token)
    assert payload["sub"] == str(uid)
    assert payload["role"] == "admin"
    assert payload["ver"] == 3
    assert expires == 15 * 60
    with pytest.raises(jwt.PyJWTError):
        decode_access_token(token + "x")


def test_field_encryption() -> None:
    enc = encrypt_field("1234 5678 9012")
    assert enc
    assert "1234" not in enc
    assert decrypt_field(enc) == "1234 5678 9012"
    assert decrypt_field("garbage") is None
    assert encrypt_field(None) is None


def test_ip_hash_is_stable_and_not_raw() -> None:
    assert hash_ip("1.2.3.4") == hash_ip("1.2.3.4")
    assert "1.2.3.4" not in (hash_ip("1.2.3.4") or "")
    assert hash_ip(None) is None


def test_razorpay_signatures() -> None:
    sig = payment_signature("order_1", "pay_1")
    assert verify_payment_signature("order_1", "pay_1", sig)
    assert not verify_payment_signature("order_1", "pay_2", sig)
    assert not verify_payment_signature("order_1", "pay_1", "")
    assert not verify_webhook_signature(b"{}", "bad")
    assert not verify_webhook_signature(b"{}", None)


@pytest.mark.parametrize(
    ("value", "expected"),
    [("=SUM(A1)", "'=SUM(A1)"), ("+91", "'+91"), ("-1", "'-1"), ("@x", "'@x"), ("Priya", "Priya"), (None, "")],
)
def test_csv_formula_injection_is_neutralised(value: object, expected: str) -> None:
    assert _csv_safe(value) == expected


@pytest.mark.parametrize(
    ("n", "s"), [(0, "₹0"), (999, "₹999"), (19999, "₹19,999"), (123456, "₹1,23,456"), (12345678, "₹1,23,45,678")]
)
def test_indian_number_format(n: int, s: str) -> None:
    assert _inr(n) == s


def test_reference_format() -> None:
    assert format_reference("ENQ", 2026, 123) == "HH-ENQ-2026-000123"


async def test_references_are_sequential_under_concurrency() -> None:
    from app.core.database import SessionFactory

    async def one() -> str:
        async with SessionFactory() as s:
            ref = await next_reference(s, "BK")
            await s.commit()
            return ref

    refs = await asyncio.gather(*[one() for _ in range(15)])
    numbers = sorted(int(r.rsplit("-", 1)[1]) for r in refs)
    assert numbers == list(range(1, 16))
