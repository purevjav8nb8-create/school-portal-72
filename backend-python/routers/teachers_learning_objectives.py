from fastapi import APIRouter, Header, HTTPException, Query

from schemas.teacher_records import LearningObjectiveSubmit
from services.learning_objectives import (
    delete_learning_objective,
    get_learning_objective,
    list_learning_objectives,
    save_learning_objective,
)
from services.teacher_auth import require_admin
from services.manager_access import manager_can_review_grade, manager_grades

router = APIRouter()


@router.get("/review/learning-objectives")
def get_learning_objectives_for_review(authorization: str | None = Header(default=None)):
    user = require_admin(authorization)
    grades = manager_grades(user) if (user.app_metadata or {}).get("role") == "manager" else None
    return [
        {
            key: objective.get(key)
            for key in ("id", "grade", "subject", "document_url", "document_name", "uploaded_at")
        }
        for objective in list_learning_objectives(include_text=False, grades=grades)
    ]


@router.post("/review/learning-objectives")
def put_learning_objective(
    objective: LearningObjectiveSubmit,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    if (user.app_metadata or {}).get("role") == "manager" and not manager_can_review_grade(user, objective.grade):
        raise HTTPException(status_code=403, detail="Энэ ангийн суралцахуйн зорилтыг удирдах эрхгүй байна.")
    record = save_learning_objective(
        user,
        objective.grade,
        objective.subject,
        objective.document_url,
        objective.document_name,
    )
    return {
        "learning_objective": {
            key: record.get(key)
            for key in ("id", "grade", "subject", "document_name", "uploaded_at")
        }
    }


@router.delete("/review/learning-objectives/{objective_id}")
def remove_learning_objective(
    objective_id: str,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    objective = get_learning_objective(objective_id)
    if objective is None:
        raise HTTPException(status_code=404, detail="Суралцахуйн зорилт олдсонгүй.")
    if (user.app_metadata or {}).get("role") == "manager" and not manager_can_review_grade(user, objective.get("grade")):
        raise HTTPException(status_code=403, detail="Энэ ангийн суралцахуйн зорилтыг удирдах эрхгүй байна.")
    delete_learning_objective(objective_id)
    return {"deleted": True}


@router.get("/review/learning-objectives/{objective_id}/preview")
def preview_learning_objective(
    objective_id: str,
    sheet: int = Query(default=0, ge=0),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=100),
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    objective = get_learning_objective(objective_id)
    if objective is None:
        raise HTTPException(status_code=404, detail="Суралцахуйн зорилт олдсонгүй.")
    if (user.app_metadata or {}).get("role") == "manager" and not manager_can_review_grade(user, objective.get("grade")):
        raise HTTPException(status_code=403, detail="Энэ ангийн суралцахуйн зорилтыг харах эрхгүй байна.")
    sheets = objective.get("sheets", [])
    if sheet >= len(sheets):
        raise HTTPException(status_code=404, detail="XLSX sheet олдсонгүй.")
    workbook_sheet = sheets[sheet]
    rows = workbook_sheet.get("rows", [])
    return {
        "id": objective["id"],
        "grade": objective["grade"],
        "subject": objective["subject"],
        "document_name": objective["document_name"],
        "sheets": [
            {
                "name": item.get("name", ""),
                "row_count": len(item.get("rows", [])),
                "column_count": max((len(row) for row in item.get("rows", [])), default=0),
            }
            for item in sheets
        ],
        "sheet_index": sheet,
        "offset": offset,
        "limit": limit,
        "rows": rows[offset:offset + limit],
    }
