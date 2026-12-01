import calendar
from datetime import date
from typing import Any
from fastapi import HTTPException

def _grade_is_active(day: date, grade: int, terms: list[dict[str, Any]]) -> bool:
    return any(
        date.fromisoformat(str(term["start_date"])[:10]) <= day <= date.fromisoformat(str(term["end_date"])[:10])
        and (not term.get("grades") or grade in term["grades"])
        for term in terms
    )


def _calendar_days(month: date) -> list[date]:
    last_day = calendar.monthrange(month.year, month.month)[1]
    return [date(month.year, month.month, day) for day in range(1, last_day + 1)]


def _calculate_teacher_month(
    lessons: list[dict[str, Any]],
    terms: list[dict[str, Any]],
    public_holidays: set[date],
    month: date,
    year_start: date,
    substitute_hours: float,
) -> dict[str, Any]:
    grades = {int(lesson["grade"]) for lesson in lessons}
    active_days = [
        day for day in _calendar_days(month)
        if day.weekday() < 5
        and day not in public_holidays
        and any(_grade_is_active(day, grade, terms) for grade in grades)
    ]
    weekly_hours = {
        week_type: sum(1 for lesson in lessons if lesson["week_type"] == week_type)
        for week_type in ("all", "even", "odd")
    }
    scheduled_hours = 0
    for lesson in lessons:
        for day in active_days:
            if day.weekday() + 1 != int(lesson["weekday"]):
                continue
            if not _grade_is_active(day, int(lesson["grade"]), terms):
                continue
            week_number = ((day - year_start).days // 7) + 1
            week_type = "odd" if week_number % 2 else "even"
            if lesson["week_type"] == "all" or lesson["week_type"] == week_type:
                scheduled_hours += 1

    counted_substitute_hours = substitute_hours if active_days else 0
    norm_hours = (19 / 5) * len(active_days)
    actual_hours = scheduled_hours + counted_substitute_hours
    return {
        "weekly_base_hours": weekly_hours["all"],
        "weekly_even_hours": weekly_hours["even"],
        "weekly_odd_hours": weekly_hours["odd"],
        "active_workdays": len(active_days),
        "scheduled_hours": round(scheduled_hours, 2),
        "substitute_hours": round(substitute_hours, 2),
        "actual_hours": round(actual_hours, 2),
        "norm_hours": round(norm_hours, 2),
        "overtime_hours": round(max(0, actual_hours - norm_hours), 2),
    }
