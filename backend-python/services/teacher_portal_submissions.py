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
    curriculum_ai_enabled,
    curriculum_alignment_enabled,
    normalize_subject,
    read_plan_text,
)
from services.learning_objectives import list_learning_objectives
from services.curriculum_gemini_review import queue_curriculum_review
from services.program_plan_documents import program_plan_source_documents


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
        "attachments": [attachment.model_dump() for attachment in training.attachments],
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
    _validate_curriculum_unit(plans, submission)
    existing_plan = next((
        plan for plan in plans if _same_program_plan_identity(plan, submission)
    ), None)
    if existing_plan and submission.record_type == "plan":
        raise HTTPException(
            status_code=409,
            detail="Энэ төрөл анги, хичээлд бүртгэлтэй байна. Өмнөх материалыг сольж оруулна уу.",
        )
    program_plan, plan_text, review_context = _build_program_plan(
        user,
        submission,
        plan_id=str(existing_plan.get("id")) if existing_plan else None,
        existing_plans=plans,
        existing_plan=existing_plan,
    )
    upsert_portal_record(user, "program_plans", program_plan)
    if background_tasks is not None:
        queue_curriculum_review(
            background_tasks,
            str(user.id),
            program_plan["id"],
            submission.grade,
            submission.subject,
            plan_text,
            **review_context,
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
    _validate_curriculum_unit(plans, submission)
    if any(
        str(plan.get("id")) != plan_id
        and _same_program_plan_identity(plan, submission)
        for plan in plans
    ):
        raise HTTPException(
            status_code=409,
            detail="Энэ төрөл анги, хичээлд өөр материал бүртгэлтэй байна.",
        )
    program_plan, plan_text, review_context = _build_program_plan(
        user,
        submission,
        plan_id,
        plans,
    )
    upsert_portal_record(user, "program_plans", program_plan)
    if background_tasks is not None:
        queue_curriculum_review(
            background_tasks,
            str(user.id),
            plan_id,
            submission.grade,
            submission.subject,
            plan_text,
            **review_context,
        )
    return program_plan


def _same_program_plan_identity(plan: dict[str, Any], submission: ProgramPlanSubmit) -> bool:
    if (
        plan.get("grade") != submission.grade
        or normalize_subject(plan.get("subject", "")) != normalize_subject(submission.subject)
        or plan.get("record_type", "plan") != submission.record_type
        or plan.get("curriculum_type") != submission.curriculum_type
    ):
        return False
    if submission.record_type == "plan":
        return True
    if str(plan.get("curriculum_name", "")).strip().casefold() != submission.curriculum_name.casefold():
        if not (submission.curriculum_type == "unit" and submission.unit_plan_id):
            return False
    if submission.curriculum_type == "unit":
        return (
            str(plan.get("id") or "") == str(submission.unit_plan_id)
            if submission.unit_plan_id
            else str(plan.get("curriculum_name", "")).strip().casefold() == submission.curriculum_name.casefold()
        )
    return str(plan.get("unit_plan_id") or "") == str(submission.unit_plan_id or "")


def _validate_curriculum_unit(plans: list[dict[str, Any]], submission: ProgramPlanSubmit) -> None:
    if submission.record_type != "curriculum":
        return
    if submission.curriculum_type == "unit" and not submission.unit_plan_id:
        return
    unit_plan = next((
        plan for plan in plans
        if str(plan.get("id") or "") == submission.unit_plan_id
        and plan.get("record_type") == "curriculum"
        and plan.get("curriculum_type") == "unit"
        and plan.get("grade") == submission.grade
        and normalize_subject(plan.get("subject", "")) == normalize_subject(submission.subject)
    ), None)
    if unit_plan is None:
        message = (
            "Нэмэхээр сонгосон нэгж хөтөлбөр олдсонгүй."
            if submission.curriculum_type == "unit"
            else "Сонгосон анги, хичээлийн нэгж хөтөлбөр олдсонгүй."
        )
        raise HTTPException(status_code=422, detail=message)


def _build_program_plan(
    user,
    submission: ProgramPlanSubmit,
    plan_id: str | None = None,
    existing_plans: list[dict[str, Any]] | None = None,
    existing_plan: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], str, dict[str, Any]]:
    alignment_enabled = curriculum_alignment_enabled()
    objective = None
    if alignment_enabled or curriculum_ai_enabled():
        objective = next(
            (
                item for item in list_learning_objectives()
                if item.get("grade") == submission.grade
                and normalize_subject(str(item.get("subject", ""))) == normalize_subject(submission.subject)
            ),
            None,
        )
    objective_text = str(objective.get("objective_text") or "") if objective else ""
    uploaded_documents = [
        {
            "documentUrl": item.documentUrl,
            "documentName": item.documentName,
        }
        for item in submission.documents
    ]
    existing_documents = program_plan_source_documents(existing_plan) if existing_plan else []
    existing_urls = {document["documentUrl"] for document in existing_documents}
    documents = [
        *existing_documents,
        *(
            item for item in uploaded_documents
            if item["documentUrl"] not in existing_urls
        ),
    ]
    plan_text = "\n\n".join(
        read_plan_text(item["documentUrl"], item["documentName"])
        for item in documents
    )
    reference_materials = []
    missing_materials = []
    if curriculum_ai_enabled() and not objective_text:
        missing_materials.append("Суралцахуйн зорилт")
    related_plans = [
        plan for plan in (existing_plans or [])
        if str(plan.get("id")) != str(plan_id or "")
        and plan.get("grade") == submission.grade
        and normalize_subject(str(plan.get("subject", ""))) == normalize_subject(submission.subject)
    ]
    required_references = []
    if submission.record_type == "curriculum":
        required_references.append(("plan", None, "Төлөвлөгөө"))
        if submission.curriculum_type == "lesson":
            required_references.append(("curriculum", "unit", "Нэгж хөтөлбөр"))
    for required_type, required_subtype, label in (
        required_references if curriculum_ai_enabled() else []
    ):
        reference = next((
            plan for plan in related_plans
            if plan.get("record_type", "plan") == required_type
            and plan.get("curriculum_type") == required_subtype
            and (
                required_subtype != "unit"
                or str(plan.get("id") or "") == str(submission.unit_plan_id or "")
            )
        ), None)
        if not reference:
            missing_materials.append(label)
            continue
        reference_text = "\n\n".join(
            read_plan_text(item["documentUrl"], item["documentName"])
            for item in program_plan_source_documents(reference)
        )
        reference_materials.append({"label": label, "text": reference_text})
    alignment = assess_plan_alignment(
        plan_text,
        objective.get("objective_text") if objective else None,
        alignment_enabled,
    )
    return (
        {
            "id": plan_id or str(uuid4()),
            "documentUrl": documents[0]["documentUrl"],
            "documentName": documents[0]["documentName"],
            "documents": documents,
            "record_type": submission.record_type,
            "curriculum_type": submission.curriculum_type,
            "curriculum_name": submission.curriculum_name,
            "unit_plan_id": submission.unit_plan_id if submission.curriculum_type == "lesson" else None,
            "grade": submission.grade,
            "section": submission.section,
            "subject": submission.subject,
            "note": "\n".join(filter(None, [
                str(existing_plan.get("note") or "").strip() if existing_plan else "",
                submission.note,
            ])),
            "approved": False,
            "returned": False,
            "review_status": "pending",
            "submittedAt": datetime.now(timezone.utc).isoformat(),
            **({"plan_text": plan_text} if alignment_enabled else {}),
            **alignment,
        },
        plan_text,
        {
            "record_type": submission.record_type,
            "curriculum_type": submission.curriculum_type,
            "objective_text": objective_text,
            "reference_materials": reference_materials,
            "missing_materials": missing_materials,
        },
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
