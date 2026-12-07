from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from database import supabase
from services.curriculum_subjects import is_supported_curriculum_subject
from services.curriculum_alignment import read_xlsx
from services.mock_school_data import (
    get_mock_learning_objectives,
    mock_data_enabled,
    save_mock_learning_objectives,
)


def list_learning_objectives(
    include_text: bool = True,
    grades: set[int] | None = None,
) -> list[dict[str, Any]]:
    if mock_data_enabled():
        objectives = get_mock_learning_objectives()
        if grades is not None:
            objectives = [item for item in objectives if item.get("grade") in grades]
        if include_text:
            return objectives
        return [
            {
                key: item.get(key)
                for key in ("id", "grade", "subject", "document_url", "document_name", "uploaded_at")
            }
            for item in objectives
        ]
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        fields = "id,grade,subject,document_url,document_name,uploaded_at"
        if include_text:
            fields += ",objective_text"
        query = supabase.table("learning_objectives").select(fields)
        if grades is not None:
            if not grades:
                return []
            query = query.in_("grade", sorted(grades))
        result = query.order("grade").order("subject").execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Суралцахуйн зорилт уншигдсангүй.") from error
    return result.data or []


def get_learning_objective(objective_id: str) -> dict[str, Any] | None:
    if mock_data_enabled():
        return next(
            (item for item in get_mock_learning_objectives() if str(item.get("id")) == objective_id),
            None,
        )
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        result = (
            supabase.table("learning_objectives")
            .select("id,grade,subject,document_name,sheets,objective_text")
            .eq("id", objective_id)
            .execute()
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Суралцахуйн зорилт уншигдсангүй.") from error
    rows = result.data or []
    return rows[0] if rows else None


def save_learning_objective(
    user,
    grade: int,
    subject: str,
    document_url: str,
    document_name: str,
) -> dict[str, Any]:
    if not is_supported_curriculum_subject(grade, subject):
        raise HTTPException(status_code=422, detail="Энэ ангид тохирох хичээлийг сонгоно уу.")
    sheets, objective_text = read_xlsx(document_url)
    if not objective_text.strip():
        raise HTTPException(status_code=422, detail="XLSX файлд унших боломжтой суралцахуйн зорилтын мэдээлэл алга.")
    record = {
        "id": str(uuid4()),
        "grade": grade,
        "subject": subject.strip(),
        "document_url": document_url,
        "document_name": document_name.strip(),
        "sheets": sheets,
        "objective_text": objective_text,
        "uploaded_by": str(user.id),
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
    if mock_data_enabled():
        objectives = [
            item for item in get_mock_learning_objectives()
            if not (item.get("grade") == grade and item.get("subject") == subject.strip())
        ]
        objectives.append(record)
        save_mock_learning_objectives(objectives)
        return record
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        result = supabase.table("learning_objectives").upsert(
            record,
            on_conflict="grade,subject",
        ).execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Суралцахуйн зорилт хадгалагдсангүй.") from error
    rows = result.data or []
    return rows[0] if rows else record


def delete_learning_objective(objective_id: str) -> None:
    if mock_data_enabled():
        objectives = get_mock_learning_objectives()
        updated = [item for item in objectives if str(item.get("id")) != objective_id]
        if len(updated) == len(objectives):
            raise HTTPException(status_code=404, detail="Суралцахуйн зорилт олдсонгүй.")
        save_mock_learning_objectives(updated)
        return
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        result = supabase.table("learning_objectives").delete().eq("id", objective_id).select("id").execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Суралцахуйн зорилт устгагдсангүй.") from error
    if not result.data:
        raise HTTPException(status_code=404, detail="Суралцахуйн зорилт олдсонгүй.")
