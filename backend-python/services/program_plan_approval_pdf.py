from io import BytesIO

import pymupdf
from fastapi import HTTPException

from services.program_plan_approval_images import (
    _APPROVAL_IMAGE_HEIGHT,
    _APPROVAL_IMAGE_WIDTH,
)
from services.program_plan_cloudinary import _download_cloudinary_asset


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
