import math
import os
import re
from io import BytesIO
from typing import Any
from zipfile import BadZipFile, ZipFile

import pymupdf
from fastapi import HTTPException
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

from services.program_plan_cloudinary import _download_cloudinary_asset

_MAX_WORKBOOK_SHEETS = 20
_MAX_WORKBOOK_ROWS = 5000
_MAX_WORKBOOK_COLUMNS = 100
_MAX_WORKBOOK_CELLS = 250_000
_MAX_WORKBOOK_UNCOMPRESSED_BYTES = 100 * 1024 * 1024
_MAX_EXTRACTED_TEXT_CHARS = 1_000_000
_XLSX_THEME_COLORS = {
    0: "#FFFFFF",
    1: "#000000",
    2: "#EEECE1",
    3: "#1F497D",
    4: "#4F81BD",
    5: "#C0504D",
    6: "#9BBB59",
    7: "#8064A2",
    8: "#4BACC6",
    9: "#F79646",
}
_STOP_WORDS = {
    "ба", "болон", "болно", "болох", "гэх", "дээр", "энэ", "юм", "нь",
    "сурагч", "сурагчид", "суралцагч", "суралцахуйн", "зорилт", "зорилго",
    "мэдлэг", "чадвар", "хандлага", "хичээл", "анги", "сэдэв",
}


def _xlsx_color(color: Any) -> str | None:
    if color is None:
        return None
    if color.type == "rgb" and color.rgb:
        return f"#{str(color.rgb)[-6:]}"
    if color.type == "theme":
        return _XLSX_THEME_COLORS.get(color.theme)
    if color.type == "indexed" and color.indexed == 64:
        return "#000000"
    if color.type == "indexed" and color.indexed == 9:
        return "#FFFFFF"
    return None


def _xlsx_cell_style(cell: Any) -> dict[str, Any]:
    font = cell.font
    fill = cell.fill
    alignment = cell.alignment
    border = cell.border
    return {
        "font": {
            "name": font.name,
            "size": font.sz,
            "bold": font.bold,
            "italic": font.italic,
            "underline": font.underline,
            "color": _xlsx_color(font.color),
        },
        "fill": _xlsx_color(fill.fgColor) if fill.fill_type == "solid" else None,
        "alignment": {
            "horizontal": alignment.horizontal,
            "vertical": alignment.vertical,
            "wrap_text": alignment.wrap_text,
            "text_rotation": alignment.text_rotation,
            "shrink_to_fit": alignment.shrink_to_fit,
            "indent": alignment.indent,
        },
        "border": {
            side_name: {
                "style": side.style,
                "color": _xlsx_color(side.color),
            }
            for side_name, side in (
                ("top", border.top),
                ("right", border.right),
                ("bottom", border.bottom),
                ("left", border.left),
            )
            if side.style
        },
    }


def curriculum_alignment_enabled() -> bool:
    return os.getenv("CURRICULUM_ALIGNMENT_ENABLED", "false").strip().casefold() in {
        "1", "true", "yes", "on",
    }


def curriculum_ai_enabled() -> bool:
    return os.getenv("CURRICULUM_AI_ENABLED", "true").strip().casefold() in {
        "1", "true", "yes", "on",
    }


def alignment_disabled_result() -> dict[str, Any]:
    return {"alignment_status": "disabled", "alignment_score": None, "matched_terms": []}


def read_xlsx(url: str, include_layout: bool = False) -> tuple[list[dict[str, Any]], str]:
    content = _download_cloudinary_asset(url, "xlsx")
    workbook = None
    try:
        with ZipFile(BytesIO(content)) as archive:
            if sum(item.file_size for item in archive.infolist()) > _MAX_WORKBOOK_UNCOMPRESSED_BYTES:
                raise HTTPException(status_code=413, detail="XLSX файлын задласан хэмжээ 100 MB-аас бага байх шаардлагатай.")
        workbook = load_workbook(BytesIO(content), read_only=not include_layout, data_only=True)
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
            column_count = worksheet.max_column or 0
            row_count = worksheet.max_row or 0
            merged_cells = [
                {
                    "min_row": item.min_row,
                    "max_row": item.max_row,
                    "min_col": item.min_col,
                    "max_col": item.max_col,
                }
                for item in worksheet.merged_cells.ranges
            ] if include_layout else []
            row_numbers = []
            row_heights = []
            cell_style_ids = []
            cell_styles = {}
            worksheet_rows = (
                worksheet.iter_rows(max_row=row_count, max_col=column_count, values_only=not include_layout)
                if row_count and column_count
                else []
            )
            for row_number, row in enumerate(worksheet_rows, start=1):
                cells = row if include_layout else []
                values = (
                    ["" if cell.value is None else str(cell.value).strip() for cell in cells]
                    if include_layout
                    else ["" if value is None else str(value).strip() for value in row]
                )
                row_text = " ".join(value for value in values if value)
                if row_text:
                    total_text_chars += len(row_text)
                    if total_text_chars > _MAX_EXTRACTED_TEXT_CHARS:
                        raise HTTPException(status_code=422, detail="XLSX файлын унших текст 1 сая тэмдэгтийн хязгаараас хэтэрсэн байна.")
                    text_rows.append(row_text)
                if not include_layout:
                    while values and not values[-1]:
                        values.pop()
                if include_layout or row_text:
                    rows.append(values)
                    if include_layout:
                        row_numbers.append(row_number)
                        row_heights.append(worksheet.row_dimensions[row_number].height)
                        style_row = []
                        for cell in cells:
                            style_id = cell.style_id
                            style_row.append(style_id)
                            if style_id not in cell_styles:
                                cell_styles[style_id] = _xlsx_cell_style(cell)
                        cell_style_ids.append(style_row)
            sheet_data = {"name": worksheet.title, "rows": rows}
            if include_layout:
                default_column_width = worksheet.sheet_format.defaultColWidth or 8.43
                sheet_data.update({
                    "column_widths": [
                        (
                            worksheet.column_dimensions[get_column_letter(index)].width
                            if worksheet.column_dimensions.get(get_column_letter(index)) is not None
                            and worksheet.column_dimensions[get_column_letter(index)].customWidth
                            else default_column_width
                        )
                        for index in range(1, column_count + 1)
                    ],
                    "row_heights": row_heights,
                    "row_numbers": row_numbers,
                    "cell_style_ids": cell_style_ids,
                    "styles": {str(style_id): style for style_id, style in cell_styles.items()},
                    "merged_cells": merged_cells,
                })
            sheets.append(sheet_data)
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
