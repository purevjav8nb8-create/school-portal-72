import calendar
from collections import defaultdict
from datetime import date
from typing import Any
from fastapi import HTTPException
from services.school_schedule_common import _SCHEDULE_TABLE, _SUBSTITUTE_TABLE, _YEAR_TABLE, _client, _execute, _month_start, _lessons_for_term
from services.school_schedule_year import _get_academic_year
from services.school_schedule_overtime_math import _calculate_teacher_month
from services.teacher_portal_storage import list_teacher_profiles
from services.manager_access import manager_units

def calculate_my_monthly_overtime(user: Any, month: date) -> dict[str, Any]:
    month = _month_start(month)
    year_result = _execute(
        _client().table(_YEAR_TABLE).select(
            "academic_year,start_date,end_date"
        ).lte("start_date", month.isoformat())
        .gte("end_date", month.isoformat())
        .order("start_date", desc=True),
        "Хичээлийн жилийг уншиж чадсангүй.",
    )
    years = year_result.data or []
    if not years:
        raise HTTPException(status_code=409, detail="Сонгосон сар хичээлийн жилд бүртгэгдээгүй байна.")
    report = calculate_monthly_overtime(str(years[0]["academic_year"]), month, str(user.id))
    own = next(
        (item for item in report["teachers"] if item["teacher_id"] == str(user.id)),
        None,
    )
    if own is None:
        return {
            "academic_year": report["academic_year"],
            "month": report["month"],
            "first_week_type": "odd",
            "teachers": [],
        }
    return {
        "academic_year": report["academic_year"],
        "month": report["month"],
        "first_week_type": "odd",
        "teachers": [own],
    }


def calculate_monthly_overtime(
    academic_year: str,
    month: date,
    only_teacher_id: str | None = None,
    manager: Any = None,
) -> dict[str, Any]:
    month = _month_start(month)
    school_year = _get_academic_year(academic_year)
    year_start = date.fromisoformat(str(school_year["start_date"])[:10])
    year_end = date.fromisoformat(str(school_year["end_date"])[:10])
    month_end = date(month.year, month.month, calendar.monthrange(month.year, month.month)[1])
    if month > year_end or month_end < year_start:
        raise HTTPException(status_code=422, detail="Сонгосон сар хичээлийн жилийн гадна байна.")

    schedule_result = _execute(
        _client().table(_SCHEDULE_TABLE).select("lessons")
        .eq("academic_year", academic_year),
        "Багшийн хуваарь уншигдсангүй.",
    )
    schedule_rows = schedule_result.data or []
    if not schedule_rows:
        raise HTTPException(status_code=409, detail="Энэ хичээлийн жилийн хуваарийг эхлээд XLSX-ээр оруулна уу.")
    all_lessons = schedule_rows[0].get("lessons") or []
    lessons = all_lessons
    terms = school_year.get("terms") or []

    target_term = next(
        (
            term for term in terms
            if date.fromisoformat(str(term["start_date"])[:10]) <= month
            <= date.fromisoformat(str(term["end_date"])[:10])
        ),
        None,
    )
    if target_term:
        ordered_terms = sorted(terms, key=lambda term: str(term.get("start_date") or ""))
        term_index = next(
            (index for index, term in enumerate(ordered_terms) if term is target_term),
            -1,
        )
        if term_index >= 0:
            lessons, _ = _lessons_for_term(all_lessons, ordered_terms, term_index)

    holiday_result = _execute(
        _client().table("school_public_holidays").select("holiday_date")
        .gte("holiday_date", month.isoformat())
        .lte("holiday_date", month_end.isoformat()),
        "Бүх нийтийн амралтын өдрүүд уншигдсангүй.",
    )
    public_holidays = {
        date.fromisoformat(str(item["holiday_date"])[:10])
        for item in (holiday_result.data or [])
    }

    teacher_lessons: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for lesson in lessons:
        lesson_teacher_id = str(lesson["teacher_id"])
        if only_teacher_id and lesson_teacher_id != only_teacher_id:
            continue
        teacher_lessons[lesson_teacher_id].append(lesson)

    substitute_query = (
        _client().table(_SUBSTITUTE_TABLE).select("teacher_id,hours")
        .eq("academic_year", academic_year)
        .eq("work_month", month.isoformat())
    )
    if only_teacher_id:
        substitute_query = substitute_query.eq("teacher_id", only_teacher_id)
    substitute_result = _execute(substitute_query, "Орлон заасан цаг уншигдсангүй.")
    substitute_by_teacher = {
        str(item["teacher_id"]): float(item.get("hours") or 0)
        for item in (substitute_result.data or [])
    }

    report = []
    profiles = list_teacher_profiles()
    allowed_units = manager_units(manager) if manager and (manager.app_metadata or {}).get("role") == "manager" else None
    for teacher in profiles:
        if teacher.get("role") != "teacher":
            continue
        if allowed_units is not None and str(teacher.get("unit") or "") not in allowed_units:
            continue
        teacher_id = str(teacher.get("user_id") or "")
        if not teacher_id:
            continue
        if only_teacher_id and teacher_id != only_teacher_id:
            continue
        own_lessons = teacher_lessons.get(teacher_id, [])
        hours = _calculate_teacher_month(
            own_lessons,
            terms,
            public_holidays,
            month,
            year_start,
            substitute_by_teacher.get(teacher_id, 0),
        )
        report.append({
            "teacher_id": teacher_id,
            "teacher_name": " ".join(
                part for part in (str(teacher.get("last_name") or "").strip(), str(teacher.get("first_name") or "").strip())
                if part
            ),
            "email": str(teacher.get("email") or ""),
            "weekly_norm": 19,
            **hours,
        })

    report.sort(key=lambda item: (item["teacher_name"].casefold(), item["email"].casefold()))
    return {
        "academic_year": academic_year,
        "month": month.isoformat()[:7],
        "first_week_type": "odd",
        "teachers": report,
    }
