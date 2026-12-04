import re
from datetime import date
from decimal import Decimal
from typing import Any
from fastapi import HTTPException
from database import supabase
from services.supabase_common import execute_supabase_query, require_supabase

_YEAR_TABLE = "school_academic_years"
_SCHEDULE_TABLE = "school_teacher_schedules"
_SUBSTITUTE_TABLE = "school_substitute_hours"
_MAX_UPLOAD_BYTES = 10 * 1024 * 1024
_WEEKDAYS = {
    "1": 1, "monday": 1, "mon": 1, "даваа": 1, "да": 1,
    "2": 2, "tuesday": 2, "tue": 2, "мягмар": 2, "мя": 2,
    "3": 3, "wednesday": 3, "wed": 3, "лхагва": 3, "лх": 3,
    "4": 4, "thursday": 4, "thu": 4, "пүрэв": 4, "пү": 4,
    "5": 5, "friday": 5, "fri": 5, "баасан": 5, "ба": 5,
}
_WEEK_TYPES = {
    "all": "all", "every": "all", "бүх": "all", "бүгд": "all", "тогтмол": "all",
    "even": "even", "тэгш": "even",
    "odd": "odd", "сондгой": "odd",
}
_COLUMN_ALIASES = {
    "teacher_email": {"teacheremail", "email", "moesemail", "багшийнmoesимэйл", "багшийнмэйл", "имэйл"},
    "grade": {"grade", "анги", "ангийндугаар"},
    "section": {"section", "бүлэг"},
    "subject": {"subject", "хичээл", "судлагдахуун", "мэргэжил"},
    "weekday": {"weekday", "day", "гараг", "өдөр"},
    "week_type": {"weektype", "parity", "долоохоногийнтөрөл", "7хоногийнтөрөл"},
    "lesson_number": {"lessonnumber", "period", "periodnumber", "цагийндугаар", "хичээлийнцаг"},
}
_TEACHER_NAME_HEADERS = {"teachername", "fullname", "багш", "багшнарыннэр"}
_HOMEROOM_HEADERS = {"homeroom", "даасанг", "даасананги"}
_MATRIX_DAY_HEADERS = {
    "даваа": 1,
    "мягмар": 2,
    "лхагва": 3,
    "пүрэв": 4,
    "баасан": 5,
}
_REQUIRED_COLUMNS = set(_COLUMN_ALIASES)
_VALID_SECTIONS = {"А", "Б", "В", "Г", "Д", "Е", "Ё", "Ж", "З", "С"}
_TIMETABLE_PERIODS_PER_SHIFT = 7
_TIMETABLE_SHIFTS = 2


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


def _client():
    return require_supabase(supabase)


_execute = execute_supabase_query


def _normalized_header(value: Any) -> str:
    return re.sub(r"[\W_]+", "", str(value or "").strip().casefold(), flags=re.UNICODE)


def _lessons_for_term(
    lessons: list[Any],
    terms: list[dict[str, Any]],
    term_index: int,
) -> tuple[list[dict[str, Any]], str | None]:
    term_id = str(terms[term_index].get("id") or "")
    selected = [
        item for item in lessons
        if isinstance(item, dict) and item.get("term_id") == term_id
    ]
    if selected:
        return selected, term_id
    legacy_term_index = 1 if len(terms) > 1 else 0
    if term_index < legacy_term_index:
        return [], None
    for previous_term in reversed(terms[:term_index]):
        previous_id = str(previous_term.get("id") or "")
        selected = [
            item for item in lessons
            if isinstance(item, dict) and item.get("term_id") == previous_id
        ]
        if selected:
            return selected, previous_id

    legacy = [
        item for item in lessons
        if isinstance(item, dict) and not item.get("term_id")
    ]
    if legacy:
        return legacy, str(terms[legacy_term_index].get("id") or "")
    return [], None


def _as_integer(value: Any, label: str, row_number: int, minimum: int, maximum: int) -> int:
    if isinstance(value, bool):
        raise ValueError(f"{label} бүхэл тоо байх ёстой.")
    try:
        number = Decimal(str(value).strip())
    except Exception as error:
        raise ValueError(f"{label} бүхэл тоо байх ёстой.") from error
    if not number.is_finite() or number != number.to_integral_value() or number < minimum or number > maximum:
        raise ValueError(f"{label} {minimum}-{maximum}-ын хооронд бүхэл тоо байна.")
    return int(number)


def _month_start(month: date) -> date:
    if month.day != 1:
        raise HTTPException(status_code=422, detail="Сарын эхний өдрийг сонгоно уу.")
    return month
