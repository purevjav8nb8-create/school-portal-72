from io import BytesIO

import pymupdf
from fastapi import HTTPException

from services import program_plan_approval_assets as _assets
from services import program_plan_approval_images as _images
from services import program_plan_approval_pdf as _pdf
from services import program_plan_cloudinary as _cloudinary
from database import supabase

_CLOUDINARY_HOST = _images._CLOUDINARY_HOST
_MAX_ASSET_BYTES = _images._MAX_ASSET_BYTES
_MAX_IMAGE_PIXELS = _images._MAX_IMAGE_PIXELS
_BACKGROUND_ALPHA_CUTOFF = _images._BACKGROUND_ALPHA_CUTOFF
_APPROVAL_IMAGE_DPI = _images._APPROVAL_IMAGE_DPI
_APPROVAL_IMAGE_WIDTH_CM = _images._APPROVAL_IMAGE_WIDTH_CM
_APPROVAL_IMAGE_HEIGHT_CM = _images._APPROVAL_IMAGE_HEIGHT_CM
_SIGNATURE_WIDTH_CM = _images._SIGNATURE_WIDTH_CM
_SIGNATURE_HEIGHT_CM = _images._SIGNATURE_HEIGHT_CM
_STAMP_WIDTH_CM = _images._STAMP_WIDTH_CM
_STAMP_HEIGHT_CM = _images._STAMP_HEIGHT_CM
_APPROVAL_IMAGE_WIDTH = _images._APPROVAL_IMAGE_WIDTH
_APPROVAL_IMAGE_HEIGHT = _images._APPROVAL_IMAGE_HEIGHT
_APPROVAL_IMAGE_WIDTH_PX = _images._APPROVAL_IMAGE_WIDTH_PX
_APPROVAL_IMAGE_HEIGHT_PX = _images._APPROVAL_IMAGE_HEIGHT_PX
_SIGNATURE_WIDTH_PX = _images._SIGNATURE_WIDTH_PX
_SIGNATURE_HEIGHT_PX = _images._SIGNATURE_HEIGHT_PX
_STAMP_WIDTH_PX = _images._STAMP_WIDTH_PX
_STAMP_HEIGHT_PX = _images._STAMP_HEIGHT_PX
_download_cloudinary_asset = _cloudinary._download_cloudinary_asset


def _remove_light_background(image_content: bytes) -> bytes:
    return _images._remove_light_background(image_content)


def create_approval_composite(signature_url: str, stamp_url: str) -> bytes:
    _images._download_cloudinary_asset = _download_cloudinary_asset
    return _images.create_approval_composite(signature_url, stamp_url)


def get_approval_assets(user) -> dict[str, str]:
    _assets.supabase = supabase
    return _assets.get_approval_assets(user)


def list_manager_approval_assets() -> list[dict[str, str]]:
    _assets.supabase = supabase
    return _assets.list_manager_approval_assets()


def save_approval_assets(user, signature_url: str, stamp_url: str, composite_url: str) -> dict[str, str]:
    _assets.supabase = supabase
    return _assets.save_approval_assets(user, signature_url, stamp_url, composite_url)


def _approval_image_rect(
    words: list[tuple],
    approval_matches: list[pymupdf.Rect],
    training_matches: list[pymupdf.Rect],
    manager_matches: list[pymupdf.Rect],
) -> pymupdf.Rect | None:
    return _pdf._approval_image_rect(words, approval_matches, training_matches, manager_matches)


def create_approved_pdf(document_url: str, composite_url: str) -> bytes:
    _pdf.pymupdf = pymupdf
    _pdf._download_cloudinary_asset = _download_cloudinary_asset
    return _pdf.create_approved_pdf(document_url, composite_url)
