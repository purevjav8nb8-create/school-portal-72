from io import BytesIO

import numpy as np
from fastapi import HTTPException
from PIL import Image, ImageFilter

from services.program_plan_cloudinary import _download_cloudinary_asset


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
            center = (
                (approval_image.width - signature_image.width) // 2,
                (approval_image.height - signature_image.height) // 2,
            )
            approval_image.alpha_composite(signature_image, center)
            approval_image.alpha_composite(stamp_image, center)
            output = BytesIO()
            approval_image.save(output, format="PNG", optimize=True)
            return output.getvalue()
    except (OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамганы нийлмэл зураг үүсгэж чадсангүй.") from error
