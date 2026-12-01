from collections import defaultdict
from io import BytesIO
from typing import Any
from fastapi import HTTPException
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from services.school_schedule_common import _YEAR_TABLE, _SCHEDULE_TABLE, _execute, _client, _lessons_for_term
from services.teacher_portal_storage import list_teacher_profiles


def _get_academic_year(academic_year: str) -> dict[str, Any]:
    result = _execute(
        _client().table(_YEAR_TABLE).select(
            "academic_year,start_date,end_date,terms"
        ).eq("academic_year", academic_year),
        "Хичээлийн жилийн бүтцийг уншиж чадсангүй.",
    )
    rows = result.data or []
    if not rows:
        raise HTTPException(status_code=404, detail="Хичээлийн жил бүртгэгдээгүй байна.")
    return rows[0]


def create_saved_schedule_export(academic_year: str, term_id: str | None = None) -> bytes:
    school_year = _get_academic_year(academic_year)
    schedule_result = _execute(
        _client().table(_SCHEDULE_TABLE).select("lessons")
        .eq("academic_year", academic_year),
        "Хадгалагдсан хуваарийг уншиж чадсангүй.",
    )
    schedule_rows = schedule_result.data or []
    lessons = (schedule_rows[0].get("lessons") or []) if schedule_rows else []

    if term_id:
        terms = sorted(
            school_year.get("terms") or [],
            key=lambda term: str(term.get("start_date") or ""),
        )
        term_index = next(
            (index for index, term in enumerate(terms) if str(term.get("id") or "") == term_id),
            -1,
        )
        if term_index >= 0:
            lessons, _ = _lessons_for_term(lessons, terms, term_index)

    profiles = list_teacher_profiles()
    profile_by_id = {
        str(profile.get("user_id") or ""): profile
        for profile in profiles
        if profile.get("role") == "teacher"
    }
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Хуваарь"
    sheet["A1"] = "БАГШИЙН ХИЧЭЭЛИЙН ХУВААРЬ"
    sheet["A2"] = f"Хичээлийн жил: {academic_year}"
    if term_id:
        term = next(
            (item for item in (school_year.get("terms") or []) if str(item.get("id") or "") == term_id),
            None,
        )
        if term:
            sheet["A3"] = f"Улирал: {term.get('name') or ''}"
    day_starts = [8, 22, 36, 50, 64]
    weekday_names = ["Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан"]
    sheet["B5"] = "№"
    sheet["C5"] = "Мэргэжил"
    sheet["D5"] = "Багш нарын нэр"
    sheet["G5"] = "Даасан анги"
    for start, weekday_name in zip(day_starts, weekday_names):
        sheet.cell(row=5, column=start, value=weekday_name)
        sheet.merge_cells(start_row=6, start_column=start, end_row=6, end_column=start + 6)
        sheet.merge_cells(start_row=6, start_column=start + 7, end_row=6, end_column=start + 13)
        sheet.cell(row=6, column=start, value="I ээлж")
        sheet.cell(row=6, column=start + 7, value="II ээлж")
        for period in range(1, 15):
            display_period = period if period <= 7 else period - 7
            sheet.cell(row=7, column=start + period - 1, value=display_period)
    for column in range(1, 78):
        sheet.cell(row=5, column=column).font = Font(bold=True)
        sheet.cell(row=7, column=column).font = Font(bold=True)

    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for lesson in lessons:
        if not isinstance(lesson, dict):
            continue
        teacher_id = str(lesson.get("teacher_id") or "")
        subject = str(lesson.get("subject") or "").strip()
        if not subject:
            continue
        profile = profile_by_id.get(teacher_id, {})
        teacher_name = " ".join(part for part in (
            str(profile.get("last_name") or lesson.get("teacher_name") or "").strip(),
            str(profile.get("first_name") or "").strip(),
        ) if part)
        if not teacher_name:
            teacher_name = str(lesson.get("teacher_name") or "").strip()
        if not teacher_name:
            teacher_name = str(profile.get("email") or lesson.get("teacher_email") or "").strip()
        grouped[(subject, teacher_name)].append(lesson)

    previous_subject = ""
    row_number = 8
    for (subject, teacher_name), teacher_lessons in sorted(
        grouped.items(),
        key=lambda item: (item[0][0], item[0][1]),
    ):
        sheet.cell(row=row_number, column=2, value=row_number - 7)
        sheet.cell(row=row_number, column=3, value=subject if subject != previous_subject else "")
        sheet.cell(row=row_number, column=4, value=teacher_name)
        previous_subject = subject
        slot_values: dict[tuple[int, int], list[str]] = defaultdict(list)
        for lesson in teacher_lessons:
            try:
                weekday = int(lesson["weekday"])
                lesson_number = int(lesson["lesson_number"])
                grade = int(lesson["grade"])
            except (KeyError, TypeError, ValueError):
                continue
            if weekday < 1 or weekday > 5 or lesson_number < 1 or lesson_number > 14:
                continue
            section = str(lesson.get("section") or "").strip().upper()
            value = f"{grade}{section}"
            if value not in slot_values[(weekday, lesson_number)]:
                slot_values[(weekday, lesson_number)].append(value)
        for (weekday, lesson_number), values in slot_values.items():
            column = day_starts[weekday - 1] + lesson_number - 1
            sheet.cell(row=row_number, column=column, value=" ".join(values))
        row_number += 1

    sheet.freeze_panes = "H8"
    sheet.auto_filter.ref = f"B5:BL{max(7, row_number - 1)}"
    for column in range(1, 78):
        header = sheet.cell(row=5, column=column).value
        header_width = len(str(header or "").strip()) if header else 0
        content_width = max(
            (len(str(sheet.cell(row=row, column=column).value or "").strip()) for row in range(7, row_number)),
            default=0,
        )
        sheet.column_dimensions[get_column_letter(column)].width = max(4, header_width, content_width)
    sheet.column_dimensions["B"].width = 5
    sheet.column_dimensions["C"].width = 22
    sheet.column_dimensions["D"].width = 22
    sheet.column_dimensions["G"].width = 14
    sheet.row_dimensions[5].height = 24
    sheet.row_dimensions[7].height = 22
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()
