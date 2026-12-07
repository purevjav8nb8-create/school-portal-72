import os
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from fastapi import HTTPException
from database import supabase
from schemas.teacher_records import EvaluationCreate
from schemas.teachers import AttendanceUpdate, VALID_ATTENDANCE
from services.mock_school_data import get_mock_teacher_by_id, mock_data_enabled, update_mock_teacher_attendance
from services.teacher_portal_common import save_teacher_attendance, teacher_attendance_records
from services.teacher_portal_storage import get_portal_collection, replace_portal_collection
from services.school_schedule import validate_teacher_schedule_assignment
from services.manager_access import require_manager_unit

def add_evaluation(user, evaluation: EvaluationCreate) -> dict[str, Any]:
    validate_teacher_schedule_assignment(
        str(user.id),
        evaluation.evaluation_date,
        evaluation.grade,
        evaluation.section,
        evaluation.subject,
    )
    item = {
        "id": str(uuid4()),
        **evaluation.model_dump(mode="json"),
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    replace_portal_collection(
        user,
        "evaluations",
        [*get_portal_collection(str(user.id), "evaluations"), item],
    )
    return item

def delete_evaluation(user, evaluation_id: str) -> None:
    evaluations = get_portal_collection(str(user.id), "evaluations")
    updated = [item for item in evaluations if str(item.get("id")) != evaluation_id]
    if len(updated) == len(evaluations):
        raise HTTPException(status_code=404, detail="Үнэлгээ олдсонгүй.")
    replace_portal_collection(user, "evaluations", updated)

def update_teacher_attendance(user_id: str, attendance: AttendanceUpdate, manager: Any = None) -> dict[str, str]:
    if attendance.status not in VALID_ATTENDANCE:
        raise HTTPException(status_code=422, detail="Ирцийн төлөв буруу байна.")
    if mock_data_enabled():
        teacher = get_mock_teacher_by_id(user_id)
        if teacher is None:
            raise HTTPException(status_code=404, detail="Туршилтын багш олдсонгүй.")
        require_manager_unit(manager, str(teacher.get("unit") or ""))
        try:
            return update_mock_teacher_attendance(
                user_id,
                {"date": attendance.date.isoformat(), "status": attendance.status},
            )
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Туршилтын багш олдсонгүй.") from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
    try:
        target = supabase.auth.admin.get_user_by_id(user_id).user
    except Exception as error:
        raise HTTPException(status_code=404, detail="Багш олдсонгүй.") from error

    target_email = (target.email or "").lower()
    require_manager_unit(manager, str((target.user_metadata or {}).get("unit") or ""))
    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    if target_email == admin_email or (
        (target.user_metadata or {}).get("role") != "teacher"
        and not target_email.endswith("@moes.edu.mn")
    ):
        raise HTTPException(status_code=404, detail="Багш олдсонгүй.")

    records = [item for item in teacher_attendance_records(target) if item.get("date") != attendance.date.isoformat()]
    records.append({"date": attendance.date.isoformat(), "status": attendance.status})
    save_teacher_attendance(target, records)
    return {"date": attendance.date.isoformat(), "status": attendance.status}
