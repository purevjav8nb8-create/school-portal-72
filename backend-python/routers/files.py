import hashlib
import os
import time
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

import pymupdf
from fastapi import APIRouter, Header, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from urllib.parse import quote, urlparse

from services.curriculum_alignment import read_xlsx
from services.program_plan_cloudinary import _download_cloudinary_asset
from services.teacher_auth import get_authenticated_user


router = APIRouter(prefix="/api/files", tags=["Files"])
OFFICE_EXTENSIONS = {".docx", ".xlsx", ".pptx"}
UPLOAD_FOLDER = "school-portal-uploads"


@router.post("/upload-signature")
def get_cloudinary_upload_signature(authorization: str | None = Header(default=None)):
    user = get_authenticated_user(authorization)
    role = (user.app_metadata or {}).get("role")
    email = (user.email or "").lower()
    if role not in {"teacher", "admin", "manager"} and not email.endswith("@moes.edu.mn"):
        raise HTTPException(status_code=403, detail="Энэ үйлдлийг хийх эрхгүй байна.")

    cloud_name = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
    api_key = os.getenv("CLOUDINARY_API_KEY", "").strip()
    api_secret = os.getenv("CLOUDINARY_API_SECRET", "").strip()
    if not cloud_name or not api_key or not api_secret:
        raise HTTPException(status_code=503, detail="Cloudinary серверийн тохиргоо дутуу байна.")

    timestamp = int(time.time())
    params = {"folder": UPLOAD_FOLDER, "timestamp": timestamp}
    to_sign = "&".join(f"{key}={value}" for key, value in sorted(params.items()))
    signature = hashlib.sha1(f"{to_sign}{api_secret}".encode("utf-8")).hexdigest()
    return {
        **params,
        "cloud_name": cloud_name,
        "api_key": api_key,
        "signature": signature,
    }


def _compress_pdf(content: bytes) -> bytes:
    source = pymupdf.open(stream=content, filetype="pdf")
    try:
        if source.is_encrypted or source.get_sigflags() > 0:
            return content
        source.rewrite_images(dpi_threshold=180, dpi_target=150, quality=75)
        output = BytesIO()
        source.save(
            output,
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
            compression_effort=100,
        )
        compressed = output.getvalue()
        return compressed if len(compressed) < len(content) else content
    finally:
        source.close()


def _compress_office_file(content: bytes) -> bytes:
    output = BytesIO()
    with ZipFile(BytesIO(content)) as source, ZipFile(
        output, "w", ZIP_DEFLATED, compresslevel=9
    ) as target:
        for item in source.infolist():
            target.writestr(item, source.read(item.filename), compress_type=ZIP_DEFLATED, compresslevel=9)
    compressed = output.getvalue()
    return compressed if len(compressed) < len(content) else content


@router.get("/xlsx-preview")
def preview_xlsx(
    url: str = Query(min_length=1),
    sheet: int = Query(default=0, ge=0),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=100),
    authorization: str | None = Header(default=None),
):
    get_authenticated_user(authorization)
    parsed_url = urlparse(url)
    document_name = parsed_url.path.rsplit("/", 1)[-1]
    if not document_name.lower().endswith(".xlsx"):
        raise HTTPException(status_code=422, detail="Зөвхөн XLSX файлыг хүснэгтээр харах боломжтой.")

    sheets, _ = read_xlsx(url, include_layout=True)
    if sheet >= len(sheets):
        raise HTTPException(status_code=404, detail="XLSX sheet олдсонгүй.")
    workbook_sheet = sheets[sheet]
    rows = workbook_sheet.get("rows", [])
    return {
        "document_name": document_name,
        "sheets": [
            {
                "name": item.get("name", ""),
                "row_count": len(item.get("rows", [])),
                "column_count": max((len(row) for row in item.get("rows", [])), default=0),
                "column_widths": item.get("column_widths", []),
                "row_heights": item.get("row_heights", []),
                "row_numbers": item.get("row_numbers", []),
                "cell_style_ids": item.get("cell_style_ids", [])[offset:offset + limit],
                "styles": item.get("styles", {}),
                "merged_cells": item.get("merged_cells", []),
            }
            for item in sheets
        ],
        "sheet_index": sheet,
        "offset": offset,
        "limit": limit,
        "rows": rows[offset:offset + limit],
    }


@router.get("/docx-preview")
def preview_docx(
    url: str = Query(min_length=1),
    authorization: str | None = Header(default=None),
):
    get_authenticated_user(authorization)
    parsed_url = urlparse(url)
    filename = parsed_url.path.rsplit("/", 1)[-1]
    if not filename.lower().endswith(".docx"):
        raise HTTPException(status_code=422, detail="Хуучин DOC файлыг DOCX эсвэл PDF болгон хувиргаж урьдчилан харна уу.")
    content = _download_cloudinary_asset(url, "docx")
    return StreamingResponse(
        BytesIO(content),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(filename, safe='')}"},
    )


@router.post("/compress")
async def compress_file(file: UploadFile):
    filename = file.filename or "file"
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Хоосон файл upload хийх боломжгүй.")

    try:
        extension = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
        if file.content_type == "application/pdf" or extension == ".pdf":
            compressed = _compress_pdf(content)
        elif extension in OFFICE_EXTENSIONS:
            compressed = _compress_office_file(content)
        else:
            raise HTTPException(status_code=415, detail="Энэ файлын төрлийг шахах боломжгүй.")
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=422, detail="Файлыг шахаж чадсангүй.") from error

    media_type = "application/pdf" if extension == ".pdf" else file.content_type or "application/octet-stream"
    return StreamingResponse(
        BytesIO(compressed),
        media_type=media_type,
        headers={"Content-Disposition": f"inline; filename*=UTF-8''{quote(filename, safe='')}"},
    )
