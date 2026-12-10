from datetime import datetime, timezone
from typing import Any
from uuid import uuid4
from fastapi import HTTPException
from starlette.background import BackgroundTasks
from schemas.teacher_records import ActivityCreate, AwardCreate, ProfessionalDegreeCreate, ProgramPlanSubmit
from schemas.teachers import HomeroomClassesUpdate, TrainingCreate
from services.mock_school_data import get_mock_teacher_by_id, mock_data_enabled, update_mock_teacher_classes, update_mock_teacher_portal
from services.attendance_automation import school_today
from services.teacher_portal_common import validate_teacher_class
from services.teacher_portal_storage import (
    delete_program_plan,
    get_portal_collection,
    replace_teacher_homeroom_classes,
    replace_portal_collection,
    upsert_portal_record,
)
from services.curriculum_alignment import (
    assess_plan_alignment,
    curriculum_alignment_enabled,
    normalize_subject,
    read_plan_text,
)
from services.learning_objectives import list_learning_objectives
from services.curriculum_gemini_review import queue_curriculum_review


def add_my_award(user, submission: AwardCreate) -> dict[str, Any]:
    item = {**submission.model_dump(mode="json"), "id": str(uuid4()), "createdAt": datetime.now(timezone.utc).isoformat()}
    return upsert_portal_record(user, "awards", item)

def add_my_professional_degree(user, submission: ProfessionalDegreeCreate) -> dict[str, Any]:
    item = {**submission.model_dump(mode="json"), "id": str(uuid4()), "createdAt": datetime.now(timezone.utc).isoformat()}
    return upsert_portal_record(user, "professional_degrees", item)

def update_my_teaching_classes(user, submission: HomeroomClassesUpdate) -> list[dict[str, Any]]:
    classes = [
        {
            "grade": item.grade,
            "section": item.section,
            "weekly_hours": 0,
            "homeroom": True,
        }
        for item in submission.classes
    ]
    for item in submission.classes:
        validate_teacher_class(user, item.grade, item.section, "")
    if mock_data_enabled():
        try:
            return update_mock_teacher_classes(user.id, classes)
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.") from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error

    replace_teacher_homeroom_classes(
        user,
        classes,
    )
    return classes

def add_my_training(user, training: TrainingCreate) -> dict[str, Any]:
    new_training = {
        "id": str(uuid4()),
        "name": training.name,
        "startDate": training.startDate.isoformat(),
        "endDate": training.endDate.isoformat(),
        "trainingType": training.trainingType,
        "certificateUrl": training.certificateUrl,
        "imageUrl": training.imageUrl,
        "createdAt": school_today().isoformat(),
    }
    if mock_data_enabled():
        teacher = get_mock_teacher_by_id(user.id)
        if teacher is None:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.")
        trainings = [*teacher.get("trainings", []), new_training]
        try:
            update_mock_teacher_portal(user.id, {"trainings": trainings})
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return new_training
    return upsert_portal_record(user, "trainings", new_training)

def submit_program_plan(
    user,
    submission: ProgramPlanSubmit,
    background_tasks: BackgroundTasks | None = None,
) -> dict[str, Any]:
    validate_teacher_class(user, submission.grade, submission.section, submission.subject)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    if any(
        plan.get("grade") == submission.grade
        and normalize_subject(plan.get("subject", "")) == normalize_subject(submission.subject)
        for plan in plans
    ):
        raise HTTPException(
            status_code=409,
            detail="Энэ анги, хичээлийн төлөвлөгөө бүртгэлтэй байна. Өмнөхийг устгаад дахин оруулна уу.",
        )
    program_plan, plan_text = _build_program_plan(user, submission)
    upsert_portal_record(user, "program_plans", program_plan)
    if background_tasks is not None:
        queue_curriculum_review(
            background_tasks,
            str(user.id),
            program_plan["id"],
            submission.grade,
            submission.subject,
            plan_text,
        )
    return program_plan


def replace_my_program_plan(
    user,
    plan_id: str,
    submission: ProgramPlanSubmit,
    background_tasks: BackgroundTasks | None = None,
) -> dict[str, Any]:
    plans = get_portal_collection(str(user.id), "program_plans") or []
    current_plan = next((plan for plan in plans if str(plan.get("id")) == plan_id), None)
    if current_plan is None:
        raise HTTPException(status_code=404, detail="Хөтөлбөр, төлөвлөгөө олдсонгүй.")
    validate_teacher_class(user, submission.grade, submission.section, submission.subject)
    if any(
        str(plan.get("id")) != plan_id
        and plan.get("grade") == submission.grade
        and normalize_subject(plan.get("subject", "")) == normalize_subject(submission.subject)
        for plan in plans
    ):
        raise HTTPException(
            status_code=409,
            detail="Энэ анги, хичээлийн өөр төлөвлөгөө бүртгэлтэй байна.",
        )
    program_plan, plan_text = _build_program_plan(user, submission, plan_id)
    upsert_portal_record(user, "program_plans", program_plan)
    if background_tasks is not None:
        queue_curriculum_review(
            background_tasks,
            str(user.id),
            plan_id,
            submission.grade,
            submission.subject,
            plan_text,
        )
    return program_plan


def _build_program_plan(
    user,
    submission: ProgramPlanSubmit,
    plan_id: str | None = None,
) -> tuple[dict[str, Any], str]:
    alignment_enabled = curriculum_alignment_enabled()
    objective = None
    if alignment_enabled:
        objective = next(
            (
                item for item in list_learning_objectives()
                if item.get("grade") == submission.grade
                and normalize_subject(str(item.get("subject", ""))) == normalize_subject(submission.subject)
            ),
            None,
        )
    plan_text = read_plan_text(submission.documentUrl, submission.documentName)
    alignment = assess_plan_alignment(
        plan_text,
        objective.get("objective_text") if objective else None,
        alignment_enabled,
    )
    return (
        {
            "id": plan_id or str(uuid4()),
            "documentUrl": submission.documentUrl,
            "documentName": submission.documentName,
            "grade": submission.grade,
            "section": submission.section,
            "subject": submission.subject,
            "note": submission.note,
            "approved": False,
            "returned": False,
            "review_status": "pending",
            "submittedAt": datetime.now(timezone.utc).isoformat(),
            **({"plan_text": plan_text} if alignment_enabled else {}),
            **alignment,
        },
        plan_text,
    )

def delete_my_program_plan(user, plan_id: str | None = None) -> None:
    if mock_data_enabled():
        plans = get_portal_collection(str(user.id), "program_plans") or []
        target_id = plan_id
        if target_id is None and len(plans) == 1:
            target_id = str(plans[0].get("id", ""))
        if target_id is None:
            raise HTTPException(status_code=409, detail="Устгах төлөвлөгөөг сонгоно уу.")
        updated = [plan for plan in plans if str(plan.get("id")) != target_id]
        if len(updated) == len(plans):
            raise HTTPException(status_code=404, detail="Хөтөлбөр, төлөвлөгөө олдсонгүй.")
        replace_portal_collection(user, "program_plans", updated)
        return

    target_id = plan_id
    if target_id is None:
        plans = get_portal_collection(str(user.id), "program_plans") or []
        if len(plans) != 1:
            raise HTTPException(status_code=409, detail="Устгах төлөвлөгөөг сонгоно уу.")
        target_id = str(plans[0].get("id", ""))
    delete_program_plan(user, target_id)

def add_my_activity(user, submission: ActivityCreate) -> dict[str, Any]:
    if submission.category == "Хичээлд суусан":
        validate_teacher_class(user, submission.grade, submission.section, submission.subject)
    activity = {
        "id": str(uuid4()),
        "category": submission.category,
        "title": submission.title,
        "date": submission.date.isoformat(),
        "note": submission.note,
        "images": submission.images,
        "attachments": [attachment.model_dump() for attachment in submission.attachments],
        "grade": submission.grade,
        "section": submission.section,
        "subject": submission.subject,
        "review_status": "pending",
        "admin_note": "",
        "submittedAt": datetime.now(timezone.utc).isoformat(),
    }
    return upsert_portal_record(user, "activities", activity)
