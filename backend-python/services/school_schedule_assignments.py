from datetime import date, datetime, timezone
from typing import Any
from fastapi import HTTPException
from schemas.teachers import SubstituteHoursUpdate
from services.school_schedule_common import _SCHEDULE_TABLE, _SUBSTITUTE_TABLE, _VALID_SECTIONS, _YEAR_TABLE, _client, _execute, _lessons_for_term, _month_start
from services.school_schedule_year import _get_academic_year
from services.mock_school_data import get_mock_teacher_by_id, mock_data_enabled
from services.teacher_portal_storage import list_teacher_profiles
from services.manager_access import manager_units

def get_teacher_schedule_assignments(teacher_id: str) -> list[dict[str, Any]]:
    if mock_data_enabled():
        teacher = get_mock_teacher_by_id(str(teacher_id))
        return list((teacher or {}).get("teaching_schedule") or [])

    client = _client()
    years_result = _execute(
        client.table(_YEAR_TABLE).select("academic_year,start_date,end_date,terms"),
        "Хичээлийн жилийн жагсаалтыг уншиж чадсангүй.",
    )
    schedules_result = _execute(
        client.table(_SCHEDULE_TABLE).select("academic_year,lessons"),
        "Багшийн хуваарь уншигдсангүй.",
    )
    years = years_result.data or []
    schedules = schedules_result.data or []
    year_by_id = {str(item["academic_year"]): item for item in years}
    assignments: dict[tuple[Any, ...], dict[str, Any]] = {}
    schedule_by_year = {
        str(schedule.get("academic_year") or ""): schedule
        for schedule in schedules
        if schedule.get("academic_year")
    }
    for academic_year, year in year_by_id.items():
        schedule = schedule_by_year.get(academic_year)
        if not schedule:
            continue
        lessons = schedule.get("lessons") or []
        if not isinstance(lessons, list):
            raise HTTPException(status_code=503, detail="Хуваарийн өгөгдлийн формат буруу байна.")
        terms = sorted(year.get("terms") or [], key=lambda term: str(term.get("start_date") or ""))
        term_scopes: list[tuple[str, str, list[Any]]] = []
        if terms:
            for term_index, term in enumerate(terms):
                term_lessons, _ = _lessons_for_term(lessons, terms, term_index)
                term_scopes.append((
                    str(term.get("start_date") or "")[:10],
                    str(term.get("end_date") or "")[:10],
                    term_lessons,
                ))
        else:
            term_scopes.append((
                str(year.get("start_date") or "")[:10],
                str(year.get("end_date") or "")[:10],
                lessons,
            ))
        for start_date, end_date, scoped_lessons in term_scopes:
            for lesson in scoped_lessons:
                if not isinstance(lesson, dict) or str(lesson.get("teacher_id") or "") != str(teacher_id):
                    continue
                try:
                    grade = int(lesson["grade"])
                except (KeyError, TypeError, ValueError) as error:
                    raise HTTPException(status_code=503, detail="Хуваарийн ангийн өгөгдөл буруу байна.") from error
                subject = str(lesson.get("subject") or "").strip()
                section_value = str(lesson.get("section") or "").strip().upper()
                if not subject or not section_value or any(section not in _VALID_SECTIONS for section in section_value):
                    raise HTTPException(status_code=503, detail="Хуваарийн анги, хичээлийн өгөгдөл буруу байна.")
                for section in section_value:
                    assignment = {
                        "academic_year": academic_year,
                        "academic_year_start_date": str(year.get("start_date") or "")[:10],
                        "start_date": start_date,
                        "end_date": end_date,
                        "grade": grade,
                        "section": section,
                        "subject": subject,
                        "weekday": lesson.get("weekday"),
                        "week_type": lesson.get("week_type", "all"),
                        "lesson_number": lesson.get("lesson_number"),
                    }
                    key = (
                        academic_year,
                        start_date,
                        end_date,
                        grade,
                        section,
                        subject,
                        assignment["weekday"],
                        assignment["week_type"],
                        assignment["lesson_number"],
                    )
                    assignments[key] = assignment
    return list(assignments.values())


def validate_teacher_schedule_assignment(
    teacher_id: str,
    evaluation_date: date,
    grade: int,
    section: str,
    subject: str,
) -> None:
    normalized_subject = subject.strip().casefold()
    for assignment in get_teacher_schedule_assignments(teacher_id):
        if (
            assignment["start_date"] <= evaluation_date.isoformat() <= assignment["end_date"]
            and assignment["grade"] == grade
            and assignment["section"] == section
            and assignment["subject"].strip().casefold() == normalized_subject
        ):
            return
    raise HTTPException(
        status_code=422,
        detail="Сонгосон огноо, анги, хичээл таны хуваарьт байхгүй байна.",
    )


def save_substitute_hours(
    academic_year: str,
    month: date,
    submission: SubstituteHoursUpdate,
    user: Any,
) -> dict[str, int]:
    month = _month_start(month)
    school_year = _get_academic_year(academic_year)
    year_start = date.fromisoformat(str(school_year["start_date"])[:10])
    year_end = date.fromisoformat(str(school_year["end_date"])[:10])
    month_end = date(month.year, month.month, calendar.monthrange(month.year, month.month)[1])
    if month > year_end or month_end < year_start:
        raise HTTPException(status_code=422, detail="Сонгосон сар хичээлийн жилийн гадна байна.")

    profiles = [
        profile for profile in list_teacher_profiles()
        if profile.get("role") == "teacher" and profile.get("user_id")
    ]
    allowed_units = manager_units(user) if (user.app_metadata or {}).get("role") == "manager" else None
    permitted_profiles = [
        profile for profile in profiles
        if allowed_units is None or str(profile.get("unit") or "") in allowed_units
    ]
    teacher_ids = {str(profile["user_id"]) for profile in permitted_profiles}
    entries = [item for item in submission.entries if str(item.teacher_id) in teacher_ids]
    if len(entries) != len(submission.entries):
        raise HTTPException(status_code=422, detail="Зөвхөн бүртгэлтэй багшийн орлон цагийг оруулна уу.")
    now = datetime.now(timezone.utc).isoformat()
    records = [
        {
            "academic_year": academic_year,
            "work_month": month.isoformat(),
            "teacher_id": str(item.teacher_id),
            "hours": float(item.hours),
            "updated_by": str(user.id),
            "updated_at": now,
        }
        for item in entries
    ]
    if records:
        _execute(
            _client().table(_SUBSTITUTE_TABLE).upsert(
                records,
                on_conflict="academic_year,work_month,teacher_id",
            ),
            "Орлон заасан цагийг хадгалж чадсангүй.",
        )
    return {"saved": len(records)}
