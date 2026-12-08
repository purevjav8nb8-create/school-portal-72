import math
import os
import re
from io import BytesIO
from typing import Any
from zipfile import BadZipFile, ZipFile

import pymupdf
from fastapi import HTTPException
from openpyxl import load_workbook

from services.program_plan_cloudinary import _download_cloudinary_asset

_MAX_WORKBOOK_SHEETS = 20
_MAX_WORKBOOK_ROWS = 5000
_MAX_WORKBOOK_COLUMNS = 100
_MAX_WORKBOOK_CELLS = 250_000
_MAX_WORKBOOK_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
_MAX_EXTRACTED_TEXT_CHARS = 1_000_000
_STOP_WORDS = {
    "ба", "болон", "болно", "болох", "гэх", "дээр", "энэ", "юм", "нь",
    "сурагч", "сурагчид", "суралцагч", "суралцахуйн", "зорилт", "зорилго",
    "мэдлэг", "чадвар", "хандлага", "хичээл", "анги", "сэдэв",
}


def curriculum_alignment_enabled() -> bool:
    return os.getenv("CURRICULUM_ALIGNMENT_ENABLED", "false").strip().casefold() in {
        "1", "true", "yes", "on",
    }


def curriculum_ai_enabled() -> bool:
    default = "true" if os.getenv("ENVIRONMENT", "").strip().casefold() in {
        "prod", "production",
    } else "false"
    return os.getenv("CURRICULUM_AI_ENABLED", default).strip().casefold() in {
        "1", "true", "yes", "on",
    }


def alignment_disabled_result() -> dict[str, Any]:
    return {"alignment_status": "disabled", "alignment_score": None, "matched_terms": []}


def read_xlsx(url: str) -> tuple[list[dict[str, Any]], str]:
    content = _download_cloudinary_asset(url, "xlsx")
    workbook = None
    try:
        with ZipFile(BytesIO(content)) as archive:
            if sum(item.file_size for item in archive.infolist()) > _MAX_WORKBOOK_UNCOMPRESSED_BYTES:
                raise HTTPException(status_code=413, detail="XLSX файлын задласан хэмжээ 100 MB-аас бага байх шаардлагатай.")
        workbook = load_workbook(BytesIO(content), read_only=True, data_only=True)
        if len(workbook.worksheets) > _MAX_WORKBOOK_SHEETS:
            raise HTTPException(status_code=422, detail="XLSX файл 20-оос олон sheet-тэй байна.")
        sheets = []
        text_rows = []
        total_cells = 0
        total_text_chars = 0
        for worksheet in workbook.worksheets:
            if (worksheet.max_row or 0) > _MAX_WORKBOOK_ROWS or (worksheet.max_column or 0) > _MAX_WORKBOOK_COLUMNS:
                raise HTTPException(status_code=422, detail="XLSX sheet 5000 мөр, 100 баганын хязгаараас хэтэрсэн байна.")
            total_cells += (worksheet.max_row or 0) * (worksheet.max_column or 0)
            if total_cells > _MAX_WORKBOOK_CELLS:
                raise HTTPException(status_code=422, detail="XLSX файлд унших нүдний тоо хэт их байна.")
            rows = []
            for row in worksheet.iter_rows(max_row=_MAX_WORKBOOK_ROWS, max_col=_MAX_WORKBOOK_COLUMNS, values_only=True):
                values = ["" if value is None else str(value).strip() for value in row]
                while values and not values[-1]:
                    values.pop()
                if not any(values):
                    continue
                row_text = " ".join(value for value in values if value)
                total_text_chars += len(row_text)
                if total_text_chars > _MAX_EXTRACTED_TEXT_CHARS:
                    raise HTTPException(status_code=422, detail="XLSX файлын унших текст 1 сая тэмдэгтийн хязгаараас хэтэрсэн байна.")
                rows.append(values)
                text_rows.append(row_text)
            sheets.append({"name": worksheet.title, "rows": rows})
    except HTTPException:
        raise
    except BadZipFile as error:
        raise HTTPException(status_code=422, detail="XLSX файл гэмтсэн эсвэл формат буруу байна.") from error
    except Exception as error:
        raise HTTPException(status_code=422, detail="XLSX файлыг уншиж чадсангүй.") from error
    finally:
        if workbook is not None:
            workbook.close()
    return sheets, "\n".join(text_rows)


def read_plan_text(url: str, document_name: str) -> str:
    extension = document_name.rsplit(".", 1)[-1].lower() if "." in document_name else ""
    if extension == "xlsx":
        return read_xlsx(url)[1]
    if extension != "pdf":
        raise HTTPException(status_code=422, detail="Төлөвлөгөөг PDF эсвэл XLSX файлаар оруулна уу.")
    content = _download_cloudinary_asset(url, "pdf")
    try:
        document = pymupdf.open(stream=content, filetype="pdf")
        try:
            return "\n".join(page.get_text() for page in document)[:_MAX_EXTRACTED_TEXT_CHARS]
        finally:
            document.close()
    except Exception as error:
        raise HTTPException(status_code=422, detail="PDF файлыг уншиж чадсангүй.") from error


def assess_alignment(plan_text: str, objective_text: str | None) -> dict[str, Any]:
    objective_terms = _terms(objective_text or "")
    if not objective_terms:
        return {"alignment_status": "no_objectives", "alignment_score": None, "matched_terms": []}

    plan_terms = _terms(plan_text)
    if not plan_terms:
        return {"alignment_status": "unreadable", "alignment_score": None, "matched_terms": []}

    matched_stems = objective_terms.keys() & plan_terms.keys()
    matched_terms = sorted(objective_terms[stem] for stem in matched_stems)
    score = len(matched_stems) / len(objective_terms)
    minimum_matches = max(2, math.ceil(len(objective_terms) * 0.15))
    return {
        "alignment_status": "aligned" if len(matched_stems) >= minimum_matches else "misaligned",
        "alignment_score": round(score * 100),
        "matched_terms": matched_terms[:20],
    }


def assess_plan_alignment(
    plan_text: str,
    objective_text: str | None,
    enabled: bool,
) -> dict[str, Any]:
    if not enabled:
        return alignment_disabled_result()
    return assess_alignment(plan_text, objective_text)


def normalize_subject(subject: str) -> str:
    return "".join(subject.casefold().split())


def _terms(text: str) -> dict[str, str]:
    terms = {}
    for term in re.findall(r"[0-9a-zа-яөүёһ]+", text.lower()):
        if len(term) >= 3 and term not in _STOP_WORDS:
            terms.setdefault(_stem(term), term)
    return terms


def _stem(term: str) -> str:
    suffixes = (
        "уудын", "үүдийн", "уудаар", "үүдээр", "уудыг", "үүдийг",
        "уудтай", "үүдтэй", "уудад", "үүдэд", "нуудаа", "нүүдээ",
        "аас", "ээс", "оос", "өөс", "аар", "ээр", "оор", "өөр",
        "ийг", "ыг", "ийн", "ын", "ний", "ны", "тай", "тэй", "той",
        "руу", "рүү", "ууд", "үүд", "д", "т", "г", "ы", "ий",
    )
    for suffix in suffixes:
        if term.endswith(suffix) and len(term) - len(suffix) >= 4:
            term = term[:-len(suffix)]
            break
    if len(term) >= 5 and term.endswith(("а", "э", "о", "ө", "у", "ү", "и")):
        term = term[:-1]
    return term
