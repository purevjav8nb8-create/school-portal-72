from io import BytesIO
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


TEACHER_COLUMNS = (
    ("Овог", "last_name"),
    ("Нэр", "first_name"),
    ("Имэйл", "email"),
    ("Нэгж", "unit"),
    ("Заах хичээл", "subject"),
    ("ESIS ID", "esis_id"),
    ("Medle ID", "medle_id"),
    ("MOES ID", "moes_id"),
)
UNIT_ORDER = ("БАЗАН", "БУЗАН", "НУЗАН")


def _append_text_row(worksheet, values: list[str]) -> None:
    worksheet.append(values)
    for cell in worksheet[worksheet.max_row]:
        cell.data_type = "s"


def _style_sheet(worksheet) -> None:
    worksheet.freeze_panes = "A2"
    worksheet.auto_filter.ref = worksheet.dimensions
    for cell in worksheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill(fill_type="solid", fgColor="0F766E")
    for column in worksheet.columns:
        width = max(len(str(cell.value or "")) for cell in column) + 2
        worksheet.column_dimensions[get_column_letter(column[0].column)].width = min(max(width, 12), 40)


def create_teacher_directory_workbook(teachers: list[dict[str, Any]]) -> BytesIO:
    workbook = Workbook()
    directory = workbook.active
    directory.title = "Багш нар"
    _append_text_row(directory, [label for label, _ in TEACHER_COLUMNS])

    for teacher in teachers:
        _append_text_row(directory, [
            str(teacher.get(field) or "")
            for _, field in TEACHER_COLUMNS
        ])
    _style_sheet(directory)

    summary = workbook.create_sheet("Нэгжийн нэгтгэл")
    _append_text_row(summary, ["Нэгж", "Багшийн тоо"])
    unit_counts: dict[str, int] = {}
    for teacher in teachers:
        unit = str(teacher.get("unit") or "")
        unit_counts[unit] = unit_counts.get(unit, 0) + 1

    units = list(UNIT_ORDER) + sorted(set(unit_counts) - set(UNIT_ORDER))
    for unit in units:
        _append_text_row(summary, [unit, str(unit_counts.get(unit, 0))])
    _style_sheet(summary)

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output
