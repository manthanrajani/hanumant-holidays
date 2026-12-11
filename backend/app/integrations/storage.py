"""Image uploads: validate by content, re-encode (strips EXIF and any payload), store.

Drivers: `local` (files under MEDIA_DIR served at /media) and `cloudinary` (signed upload).
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import secrets
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.exceptions import AppError
from app.integrations.http import http_client

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_DIMENSION = 2400
Image.MAX_IMAGE_PIXELS = 40_000_000  # decompression-bomb guard


class InvalidImage(AppError):
    status_code = 415
    code = "INVALID_IMAGE"
    detail = "Upload a JPG, PNG or WebP image."


@dataclass
class UploadResult:
    url: str
    width: int
    height: int
    blur_data_url: str


def process_image(data: bytes) -> tuple[bytes, int, int, str]:
    """Returns (webp_bytes, width, height, blur_data_url). Raises InvalidImage."""
    if len(data) > settings.upload_max_bytes:
        raise AppError("Image is larger than 10 MB.", code="PAYLOAD_TOO_LARGE", status_code=413)
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            probe.verify()
        if fmt not in ALLOWED_FORMATS:
            raise InvalidImage()
        opened = Image.open(io.BytesIO(data))
        img: Image.Image = ImageOps.exif_transpose(opened) or opened
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InvalidImage() from exc

    img = img.convert("RGBA" if img.mode in ("RGBA", "LA", "P") else "RGB")
    img.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    img.save(out, "WEBP", quality=82, method=5)  # new file: no EXIF, no trailing bytes

    tiny = img.copy()
    tiny.thumbnail((16, 16))
    blur = io.BytesIO()
    tiny.convert("RGB").save(blur, "WEBP", quality=40)
    blur_url = "data:image/webp;base64," + base64.b64encode(blur.getvalue()).decode()
    return out.getvalue(), img.width, img.height, blur_url


async def store_image(data: bytes, folder: str = "uploads") -> UploadResult:
    # Pillow work is CPU-bound: keep it off the event loop.
    webp, width, height, blur = await asyncio.to_thread(process_image, data)
    name = f"{secrets.token_urlsafe(12)}.webp"
    if settings.storage_driver == "cloudinary":
        url = await _upload_cloudinary(webp, folder, name.removesuffix(".webp"))
    else:
        target = Path(settings.media_dir) / folder
        target.mkdir(parents=True, exist_ok=True)
        (target / name).write_bytes(webp)
        url = f"{settings.public_base_url.rstrip('/')}/media/{folder}/{name}"
    return UploadResult(url=url, width=width, height=height, blur_data_url=blur)


async def _upload_cloudinary(data: bytes, folder: str, public_id: str) -> str:
    if not settings.cloudinary_url:
        raise RuntimeError("CLOUDINARY_URL is not set")
    parsed = urlparse(settings.cloudinary_url.get_secret_value())  # cloudinary://key:secret@cloud
    api_key, api_secret, cloud = parsed.username or "", parsed.password or "", parsed.hostname or ""
    params = {"folder": f"hanumant/{folder}", "public_id": public_id, "timestamp": str(int(time.time()))}
    to_sign = "&".join(f"{k}={params[k]}" for k in sorted(params)) + api_secret
    signature = hashlib.sha1(to_sign.encode(), usedforsecurity=False).hexdigest()  # Cloudinary's signing scheme
    res = await http_client().post(
        f"https://api.cloudinary.com/v1_1/{cloud}/image/upload",
        data={**params, "api_key": api_key, "signature": signature},
        files={"file": (f"{public_id}.webp", data, "image/webp")},
        timeout=60,
    )
    res.raise_for_status()
    secure_url: str = res.json()["secure_url"]
    return secure_url
