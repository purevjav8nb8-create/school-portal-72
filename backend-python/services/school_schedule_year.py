from datetime import datetime, timezone
from typing import Any
from fastapi import HTTPException
from schemas.teachers import AcademicYearUpdate
from services.school_schedule_common import _YEAR_TABLE, _SCHEDULE_TABLE, _client, _execute

def list_academic_years() -> list[dict[str, Any]]:
    result = _execute(
        _client().table(_YEAR_TABLE).select(
            "academic_year,start_date,end_date,terms,updated_at"
        ).order("start_date", desc=True),
        "Хичээлийн жилийн жагсаалтыг уншиж чадсангүй.",
    )
    return result.data or []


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


def save_academic_year(structure: AcademicYearUpdate, user: Any) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    previous_result = _execute(
        _client().table(_YEAR_TABLE).select("terms")
        .eq("academic_year", structure.academic_year),
        "Өмнөх хичээлийн жилийн бүтцийг уншиж чадсангүй.",
    )
    previous_terms = (previous_result.data or [{}])[0].get("terms") or []
    record = {
        "academic_year": structure.academic_year,
        "start_date": structure.start_date.isoformat(),
        "end_date": structure.end_date.isoformat(),
        "terms": [term.model_dump(mode="json") for term in structure.terms],
        "created_by": str(user.id),
        "updated_at": now,
    }
    _execute(
        _client().table(_YEAR_TABLE).upsert(record, on_conflict="academic_year"),
        "Хичээлийн жилийн бүтцийг хадгалж чадсангүй.",
    )
    removed_term_ids = {
        str(term.get("id") or "")
        for term in previous_terms
        if str(term.get("id") or "") not in {str(item.id) for item in structure.terms}
    }
    if removed_term_ids:
        schedule_result = _execute(
            _client().table(_SCHEDULE_TABLE).select("lessons")
            .eq("academic_year", structure.academic_year),
            "Хасагдсан улирлын хуваарийг уншиж чадсангүй.",
        )
        schedule_rows = schedule_result.data or []
        if schedule_rows:
            remaining_lessons = [
                lesson for lesson in (schedule_rows[0].get("lessons") or [])
                if isinstance(lesson, dict) and str(lesson.get("term_id") or "") not in removed_term_ids
            ]
            _execute(
                _client().table(_SCHEDULE_TABLE).upsert(
                    {
                        "academic_year": structure.academic_year,
                        "lessons": remaining_lessons,
                        "uploaded_by": str(user.id),
                        "updated_at": now,
                    },
                    on_conflict="academic_year",
                ),
                "Хасагдсан улирлын хуваарийг цэвэрлэж чадсангүй.",
            )
    return record


def delete_academic_year(academic_year: str) -> None:
    _get_academic_year(academic_year)
    _execute(
        _client().table(_YEAR_TABLE).delete().eq("academic_year", academic_year),
        "Хичээлийн жилийг устгаж чадсангүй.",
    )
