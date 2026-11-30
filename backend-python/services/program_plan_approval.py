from io import BytesIO
from urllib.parse import urljoin, urlparse, urlunparse

import httpx
import numpy as np
import pymupdf
from fastapi import HTTPException
from PIL import Image, ImageFilter

from database import supabase

_CLOUDINARY_HOST = "res.cloudinary.com"
_MAX_ASSET_BYTES = 20 * 1024 * 1024
_MAX_IMAGE_PIXELS = 25_000_000
_BACKGROUND_ALPHA_CUTOFF = 32
_APPROVAL_IMAGE_DPI = 300
_APPROVAL_IMAGE_WIDTH_CM = 8
_APPROVAL_IMAGE_HEIGHT_CM = 4
_SIGNATURE_WIDTH_CM = 4
_SIGNATURE_HEIGHT_CM = 2
_STAMP_WIDTH_CM = 4
_STAMP_HEIGHT_CM = 2
_SIGNATURE_OFFSET_Y_RATIO = 112 / 300
_APPROVAL_IMAGE_WIDTH = _APPROVAL_IMAGE_WIDTH_CM * 72 / 2.54
_APPROVAL_IMAGE_HEIGHT = _APPROVAL_IMAGE_HEIGHT_CM * 72 / 2.54
_APPROVAL_IMAGE_WIDTH_PX = round(_APPROVAL_IMAGE_WIDTH_CM * _APPROVAL_IMAGE_DPI / 2.54)
_APPROVAL_IMAGE_HEIGHT_PX = round(_APPROVAL_IMAGE_HEIGHT_CM * _APPROVAL_IMAGE_DPI / 2.54)
_SIGNATURE_WIDTH_PX = round(_SIGNATURE_WIDTH_CM * _APPROVAL_IMAGE_DPI / 2.54)
_SIGNATURE_HEIGHT_PX = round(_SIGNATURE_HEIGHT_CM * _APPROVAL_IMAGE_DPI / 2.54)
_STAMP_WIDTH_PX = round(_STAMP_WIDTH_CM * _APPROVAL_IMAGE_DPI / 2.54)
_STAMP_HEIGHT_PX = round(_STAMP_HEIGHT_CM * _APPROVAL_IMAGE_DPI / 2.54)


def _remove_light_background(image_content: bytes) -> bytes:
    try:
        with Image.open(BytesIO(image_content)) as source:
            if source.width * source.height > _MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Гарын үсэг, тамганы зураг хэт өндөр нягтаршилтай байна.")
            image = source.convert("RGBA")
    except HTTPException:
        raise
    except (OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамганы зураг нээгдсэнгүй.") from error

    image.thumbnail((_APPROVAL_IMAGE_WIDTH_PX, _APPROVAL_IMAGE_WIDTH_PX), Image.Resampling.LANCZOS)
    pixels = np.asarray(image, dtype=np.uint16)
    colors = pixels[:, :, :3]
    existing_alpha = pixels[:, :, 3]
    background = np.min(colors, axis=2)
    ink_alpha = 255 - background
    visible = (ink_alpha > _BACKGROUND_ALPHA_CUTOFF) & (existing_alpha > 0)
    safe_alpha = np.where(visible, ink_alpha, 1)
    normalized_colors = np.where(
        visible[:, :, None],
        (colors - background[:, :, None]) * 255 // safe_alpha[:, :, None],
        0,
    )
    alpha = np.where(visible, ink_alpha * existing_alpha // 255, 0)
    transparent = Image.fromarray(
        np.dstack((normalized_colors, alpha)).astype(np.uint8),
    )
    output = BytesIO()
    transparent.save(output, format="PNG", optimize=True)
    return output.getvalue()


def create_approval_composite(signature_url: str, stamp_url: str) -> bytes:
    signature = _remove_light_background(_download_cloudinary_asset(signature_url, "image"))
    stamp = _remove_light_background(_download_cloudinary_asset(stamp_url, "image"))
    try:
        with Image.open(BytesIO(signature)) as signature_source, Image.open(BytesIO(stamp)) as stamp_source:
            signature_image = signature_source.convert("RGBA")
            signature_bounds = signature_image.getchannel("A").getbbox()
            if signature_bounds is None:
                raise HTTPException(status_code=422, detail="Гарын үсгийн зураг хоосон байна.")
            signature_image = signature_image.crop(signature_bounds)
            stamp_image = stamp_source.convert("RGBA")
            stamp_bounds = stamp_image.getchannel("A").getbbox()
            if stamp_bounds is None:
                raise HTTPException(status_code=422, detail="Тамганы зураг хоосон байна.")
            stamp_image = stamp_image.crop(stamp_bounds)
            approval_image = Image.new(
                "RGBA",
                (_APPROVAL_IMAGE_WIDTH_PX, _APPROVAL_IMAGE_HEIGHT_PX),
                (0, 0, 0, 0),
            )
            signature_image = signature_image.resize(
                (_SIGNATURE_WIDTH_PX, _SIGNATURE_HEIGHT_PX),
                Image.Resampling.LANCZOS,
            ).filter(ImageFilter.UnsharpMask(radius=1, percent=130, threshold=2))
            stamp_image = stamp_image.resize(
                (_STAMP_WIDTH_PX, _STAMP_HEIGHT_PX),
                Image.Resampling.LANCZOS,
            ).filter(ImageFilter.UnsharpMask(radius=1, percent=130, threshold=2))
            approval_image.alpha_composite(
                signature_image,
                (
                    (approval_image.width - signature_image.width) // 2,
                    round(approval_image.height * _SIGNATURE_OFFSET_Y_RATIO),
                ),
            )
            approval_image.alpha_composite(
                stamp_image,
                ((approval_image.width - stamp_image.width) // 2, round(approval_image.height * 0.15)),
            )
            output = BytesIO()
            approval_image.save(output, format="PNG", optimize=True)
            return output.getvalue()
    except (OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамганы нийлмэл зураг үүсгэж чадсангүй.") from error


def get_approval_assets(user) -> dict[str, str]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        result = (
            supabase.table("program_plan_approval_assets")
            .select("signature_url,stamp_url,composite_url")
            .eq("user_id", user.id)
            .maybe_single()
            .execute()
        )
        assets = result.data or {}
    except Exception as error:
        raise HTTPException(status_code=503, detail="Гарын үсэг, тамганы тохиргоог уншиж чадсангүй.") from error
    return {
        "signature_url": str(assets.get("signature_url") or ""),
        "stamp_url": str(assets.get("stamp_url") or ""),
        "composite_url": str(assets.get("composite_url") or ""),
    }


def list_manager_approval_assets() -> list[dict[str, str]]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        profiles = (
            supabase.table("teacher_profiles")
            .select("user_id,email,first_name,last_name")
            .eq("role", "manager")
            .order("last_name")
            .execute()
            .data
            or []
        )
        if not profiles:
            return []
        assets = (
            supabase.table("program_plan_approval_assets")
            .select("user_id,composite_url")
            .in_("user_id", [profile["user_id"] for profile in profiles])
            .execute()
            .data
            or []
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Менежерүүдийн гарын үсэг, тамганы тохиргоог уншиж чадсангүй.") from error
    assets_by_user = {str(item["user_id"]): str(item.get("composite_url") or "") for item in assets}
    return [
        {
            "user_id": str(profile["user_id"]),
            "email": str(profile.get("email", "")),
            "name": f'{profile.get("last_name", "")} {profile.get("first_name", "")}'.strip(),
            "composite_url": assets_by_user.get(str(profile["user_id"]), ""),
        }
        for profile in profiles
    ]


def save_approval_assets(user, signature_url: str, stamp_url: str, composite_url: str) -> dict[str, str]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    assets = {
        "signature_url": signature_url,
        "stamp_url": stamp_url,
        "composite_url": composite_url,
    }
    try:
        (
            supabase.table("program_plan_approval_assets")
            .upsert({"user_id": user.id, **assets}, on_conflict="user_id")
            .execute()
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Гарын үсэг, тамганы тохиргоог хадгалж чадсангүй.") from error
    return assets


def _approval_image_rect(
    words: list[tuple],
    approval_matches: list[pymupdf.Rect],
    training_matches: list[pymupdf.Rect],
    manager_matches: list[pymupdf.Rect],
) -> pymupdf.Rect | None:
    for manager_rect in manager_matches:
        manager_center_y = (manager_rect.y0 + manager_rect.y1) / 2
        training_match = next(
            (
                match for match in training_matches
                if abs((match.y0 + match.y1) / 2 - manager_center_y) <= max(2, manager_rect.height * 0.6)
                and match.x1 <= manager_rect.x0 + 2
            ),
            None,
        )
        approval_match = min(
            approval_matches,
            key=lambda match: abs((match.y0 + match.y1) / 2 - manager_center_y),
            default=None,
        )
        if training_match is None or approval_match is None:
            continue
        if abs((approval_match.y0 + approval_match.y1) / 2 - manager_center_y) > 72:
            continue

        same_line = [
            word for word in words
            if abs((word[1] + word[3]) / 2 - manager_center_y) <= max(2, manager_rect.height * 0.6)
        ]
        next_name = next(
            (
                word for word in sorted(same_line, key=lambda item: item[0])
                if word[0] >= manager_rect.x1 and any(character.isalnum() for character in word[4])
            ),
            None,
        )
        center_x = (
            (manager_rect.x1 + next_name[0]) / 2
            if next_name is not None
            else manager_rect.x1 + _APPROVAL_IMAGE_WIDTH / 2
        )
        return pymupdf.Rect(
            center_x - _APPROVAL_IMAGE_WIDTH / 2,
            manager_center_y - _APPROVAL_IMAGE_HEIGHT / 2,
            center_x + _APPROVAL_IMAGE_WIDTH / 2,
            manager_center_y + _APPROVAL_IMAGE_HEIGHT / 2,
        )

    return None


def _download_cloudinary_asset(url: str, expected_kind: str) -> bytes:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != _CLOUDINARY_HOST or not parsed.path.startswith("/"):
        raise HTTPException(status_code=422, detail="Зөвхөн Cloudinary-д байршуулсан PDF болон зураг ашиглана уу.")
    if expected_kind == "image" and "/image/upload/" not in parsed.path:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамга зураг хэлбэртэй байх шаардлагатай.")
    if expected_kind == "pdf" and "/image/upload/" not in parsed.path:
        raise HTTPException(status_code=422, detail="Хөтөлбөрийн эх файл Cloudinary PDF байх шаардлагатай.")
    if expected_kind == "image":
        parsed = parsed._replace(path=parsed.path.replace("/image/upload/", "/image/upload/f_png/", 1))
        url = urlunparse(parsed)
    try:
        chunks = []
        size = 0
        with httpx.Client(timeout=20, follow_redirects=False) as client:
            for _ in range(6):
                with client.stream("GET", url) as response:
                    if response.is_redirect:
                        location = response.headers.get("location")
                        if not location:
                            raise HTTPException(status_code=422, detail="Cloudinary файл татах үед буруу redirect хариу ирлээ.")
                        redirected_url = urljoin(url, location)
                        redirected = urlparse(redirected_url)
                        if redirected.scheme != "https" or redirected.hostname != _CLOUDINARY_HOST:
                            raise HTTPException(status_code=422, detail="Cloudinary файл Cloudinary бус хаяг руу шилжсэн тул татаж чадсангүй.")
                        url = redirected_url
                        continue

                    response.raise_for_status()
                    content_length = response.headers.get("content-length")
                    if content_length and int(content_length) > _MAX_ASSET_BYTES:
                        raise HTTPException(status_code=413, detail="PDF болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
                    for chunk in response.iter_bytes():
                        size += len(chunk)
                        if size > _MAX_ASSET_BYTES:
                            raise HTTPException(status_code=413, detail="PDF болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
                        chunks.append(chunk)
                    break
            else:
                raise HTTPException(status_code=422, detail="Cloudinary файл хэт олон redirect хийсэн тул татаж чадсангүй.")
    except httpx.HTTPStatusError as error:
        raise HTTPException(status_code=422, detail=f"Cloudinary файл татахад HTTP {error.response.status_code} алдаа гарлаа.") from error
    except httpx.HTTPError as error:
        raise HTTPException(status_code=422, detail="PDF эсвэл зураг татаж чадсангүй.") from error
    content = b"".join(chunks)
    if not content:
        raise HTTPException(status_code=413, detail="PDF болон зураг тус бүр 20 MB-аас бага байх шаардлагатай.")
    return content


def create_approved_pdf(document_url: str, composite_url: str) -> bytes:
    pdf_content = _download_cloudinary_asset(document_url, "pdf")
    composite = _download_cloudinary_asset(composite_url, "image")
    document = composite_image = None
    try:
        document = pymupdf.open(stream=pdf_content, filetype="pdf")
        if not document.page_count:
            raise HTTPException(status_code=422, detail="PDF хоосон байна.")
        inserted = False
        for page in document:
            top_right = pymupdf.Rect(page.rect.width * 0.4, 0, page.rect.width, page.rect.height * 0.4)
            approval_matches = [
                match
                for label in ("Батлав", "БАТЛАВ", "Баталсан", "БАТАЛСАН")
                for match in page.search_for(label, clip=top_right)
            ]
            training_matches = [
                match
                for label in ("Сургалтын", "СУРГАЛТЫН")
                for match in page.search_for(label, clip=top_right)
            ]
            manager_matches = [
                match
                for label in ("менежер", "МЕНЕЖЕР")
                for match in page.search_for(label, clip=top_right)
            ]
            words = page.get_text("words", clip=top_right)
            image_rect = _approval_image_rect(words, approval_matches, training_matches, manager_matches)
            if image_rect is None:
                continue
            if composite_image is None:
                composite_image = pymupdf.open(stream=composite, filetype="image")
            page.insert_image(image_rect, pixmap=composite_image[0].get_pixmap(alpha=True), keep_proportion=False, overlay=True)
            inserted = True
        if not inserted:
            raise HTTPException(status_code=422, detail="PDF-ийн баруун дээд хэсэгт “Батлав, сургалтын менежер” гэсэн хэсэг олдсонгүй.")

        output = BytesIO()
        document.save(output, garbage=0, deflate=True, clean=False)
        return output.getvalue()
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=422, detail="PDF-д гарын үсэг, тамга нэгтгэж чадсангүй.") from error
    finally:
        for opened_document in (document, composite_image):
            if opened_document is not None:
                opened_document.close()
