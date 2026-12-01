from datetime import datetime, timezone
from io import BytesIO
from types import SimpleNamespace
from typing import Any
from fastapi import HTTPException, UploadFile
from openpyxl import load_workbook
from services.school_schedule_common import _MAX_UPLOAD_BYTES, _SCHEDULE_TABLE, _YEAR_TABLE, _client, _execute
from services.school_schedule_year import _get_academic_year
from services.school_schedule_parse_normalized import _parse_normalized_schedule_rows
from services.school_schedule_parse_timetable import _parse_timetable_sheet
from services.teacher_portal_storage import list_teacher_profiles, replace_portal_collection

def _load_schedule_workbook(file: UploadFile):
    suffix = (file.filename or "").lower().rsplit(".", 1)[-1]
    if suffix != "xlsx":
        raise HTTPException(status_code=415, detail="Багшийн хуваарийг XLSX файлаар оруулна уу.")
    try:
        file.file.seek(0)
        content = file.file.read(_MAX_UPLOAD_BYTES + 1)
        if len(content) > _MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Хуваарийн файл 10 MB-аас бага байна.")
        return load_workbook(BytesIO(content), data_only=True, read_only=True)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=400, detail="XLSX файлыг уншиж чадсангүй.") from error


def _parse_schedule_file(
    file: UploadFile,
    profiles: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, list[dict[str, Any]]] | None, dict[str, dict[str, Any]]]:
    workbook = _load_schedule_workbook(file)
    for sheet in workbook.worksheets:
        lessons = _parse_normalized_schedule_rows(sheet, profiles)
        if lessons is not None:
            return lessons, None, {}

    candidates = []
    for sheet in workbook.worksheets:
        result = _parse_timetable_sheet(sheet, profiles)
        if result is not None:
            candidates.append(result)
    if not candidates:
        raise HTTPException(
            status_code=422,
            detail="XLSX-д стандарт хуваарийн баганууд эсвэл багшийн нэр, мэргэжил, даасан анги бүхий долоо хоногийн хуваарь олдсонгүй.",
        )
    selected = max(candidates, key=lambda item: (item["record_count"], len(item["lessons"])))
    if selected["failures"]:
        raise HTTPException(status_code=422, detail="\n".join(selected["failures"]))
    if not selected["lessons"]:
        raise HTTPException(status_code=422, detail="Файлд импортлох хуваарийн мөр алга.")
    return selected["lessons"], selected["homerooms"], selected["teacher_profiles"]


def _parse_schedule_rows(file: UploadFile, profiles: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return _parse_schedule_file(file, profiles)[0]


def import_teacher_schedule(academic_year: str, file: UploadFile, user: Any, term_id: str | None = None) -> dict[str, Any]:
    school_year = _get_academic_year(academic_year)
    profiles = list_teacher_profiles()
    lessons, homerooms, matched_profiles = _parse_schedule_file(file, profiles)
    if term_id:
        term_ids = {str(term.get("id") or "") for term in (school_year.get("terms") or [])}
        if term_id not in term_ids:
            raise HTTPException(status_code=422, detail="Сонгосон улирал хичээлийн жилд байхгүй байна.")
        for lesson in lessons:
            lesson["term_id"] = term_id

    if term_id:
        existing_result = _execute(
            _client().table(_SCHEDULE_TABLE).select("lessons")
            .eq("academic_year", academic_year),
            "Хадгалсан хуваарийг уншиж чадсангүй.",
        )
        existing_rows = existing_result.data or []
        existing_lessons = (existing_rows[0].get("lessons") or []) if existing_rows else []
        remaining_lessons = [
            item for item in existing_lessons
            if isinstance(item, dict) and item.get("term_id") not in (term_id, None)
        ]
        lessons = remaining_lessons + lessons
    _execute(
        _client().table(_SCHEDULE_TABLE).upsert(
            {
                "academic_year": academic_year,
                "lessons": lessons,
                "uploaded_by": str(user.id),
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
            on_conflict="academic_year",
        ),
        "Хуваарийг хадгалж чадсангүй.",
    )
    if homerooms is not None:
        now = datetime.now(timezone.utc).isoformat()
        for teacher_id, classes in homerooms.items():
            profile = matched_profiles[teacher_id]
            teacher_user = SimpleNamespace(
                id=teacher_id,
                email=profile.get("email") or "",
                user_metadata={
                    "last_name": profile.get("last_name") or "",
                    "first_name": profile.get("first_name") or "",
                    "unit": profile.get("unit") or "",
                },
            )
            replace_portal_collection(
                teacher_user,
                "teaching_classes",
                classes,
                updated_at=now,
            )
    return {
        "imported_lessons": len(lessons),
        "teachers": len({item["teacher_id"] for item in lessons}),
        "homeroom_teachers": len(homerooms or {}),
        "homeroom_classes": sum(len(items) for items in (homerooms or {}).values()),
    }


def get_schedule_status(academic_year: str, term_id: str | None = None) -> dict[str, Any]:
    result = _execute(
        _client().table(_SCHEDULE_TABLE).select(
            "lessons,updated_at"
        ).eq("academic_year", academic_year),
        "Хуваарийн төлөв уншигдсангүй.",
    )
    rows = result.data or []
    if not rows:
        return {"uploaded": False, "imported_lessons": 0, "teachers": 0, "updated_at": None}
    lessons = rows[0].get("lessons") or []
    source_term_id = term_id
    if term_id:
        exact = [
            item for item in lessons
            if isinstance(item, dict) and item.get("term_id") == term_id
        ]
        if exact:
            lessons = exact
            source_term_id = term_id
        else:
            legacy = [
                item for item in lessons
                if isinstance(item, dict) and not item.get("term_id")
            ]
            school_year = _get_academic_year(academic_year)
            ordered_terms = sorted(
                school_year.get("terms") or [],
                key=lambda term: str(term.get("start_date") or ""),
            )
            legacy_term_index = 1 if len(ordered_terms) > 1 else 0
            legacy_term_id = str(
                ordered_terms[legacy_term_index].get("id") or ""
            ) if ordered_terms else ""
            if legacy and term_id == legacy_term_id:
                lessons = legacy
                source_term_id = legacy_term_id
            else:
                lessons = []
                source_term_id = None
    preview_lessons = [
        {
            "grade": item.get("grade"),
            "section": item.get("section"),
            "subject": item.get("subject"),
            "weekday": item.get("weekday"),
            "week_type": item.get("week_type", "all"),
            "lesson_number": item.get("lesson_number"),
            "teacher_name": item.get("teacher_name", ""),
            "teacher_email": item.get("teacher_email", ""),
        }
        for item in lessons
        if isinstance(item, dict)
    ] if term_id else []
    return {
        "uploaded": bool(lessons),
        "imported_lessons": len(lessons),
        "teachers": len({item.get("teacher_id") for item in lessons}),
        "updated_at": rows[0].get("updated_at"),
        "source_term_id": source_term_id,
        "preview_lessons": preview_lessons,
    }
