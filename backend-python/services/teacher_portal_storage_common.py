from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from database import supabase
from services.mock_school_data import (
    get_mock_teacher_by_id,
    mock_data_enabled,
    update_mock_teacher_portal,
)


_PORTAL_TABLES = {
    "trainings": "teacher_trainings",
    "evaluations": "teacher_evaluations",
    "activities": "teacher_activities",
    "awards": "teacher_awards",
    "professional_degrees": "teacher_professional_degrees",
    "teaching_classes": "teacher_teaching_classes",
}
_PORTAL_COLLECTIONS = (
    "program_plan",
    "program_plans",
    "trainings",
    "evaluations",
    "activities",
    "awards",
    "professional_degrees",
    "teaching_classes",
    "survey_responses",
)


def _client():
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    return supabase


def _execute(query, detail: str):
    try:
        return query.execute()
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail=detail) from error


def _rows(result) -> list[dict[str, Any]]:
    data = result.data or []
    return data if isinstance(data, list) else [data]


def _all_rows(query, detail: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        page = _rows(_execute(query.range(offset, offset + 999), detail))
        rows.extend(page)
        if len(page) < 1000:
            return rows
        offset += len(page)


def _teacher_details(user) -> tuple[str, str]:
    metadata = user.user_metadata or {}
    name = f'{metadata.get("last_name", "")} {metadata.get("first_name", "")}'.strip()
    return name or user.email or "", user.email or ""
