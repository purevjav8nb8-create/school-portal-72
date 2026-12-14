import os
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any

from fastapi import BackgroundTasks, HTTPException

from database import supabase
from schemas.teacher_records import ActivityReview, ProgramPlanReturn, ProgramPlanReview
from services.program_plan_approval import create_approved_pdf, get_approval_assets
from services.curriculum_alignment import (
    assess_plan_alignment,
    curriculum_ai_enabled,
    curriculum_alignment_enabled,
    normalize_subject,
    read_plan_text,
    read_xlsx,
)
from services.learning_objectives import list_learning_objectives
from services.curriculum_gemini_review import (
    list_curriculum_reviews,
    queue_curriculum_review,
)
from services.manager_access import (
    manager_can_review_grade,
    manager_can_view_evaluation_grade,
    manager_grades,
    manager_units,
    require_manager_plan,
    require_manager_unit,
)
from services.program_plan_documents import program_plan_source_documents
from services.mock_school_data import get_mock_teacher_by_id, load_mock_school_data, mock_data_enabled
from services.teacher_portal_storage import (
    delete_program_plan as delete_stored_program_plan,
    get_portal_collection,
    list_teacher_portal_data_by_id,
    list_teacher_profiles,
    upsert_portal_record,
)


def _get_teacher(user_id: str):
    if mock_data_enabled():
        teacher = get_mock_teacher_by_id(user_id)
        if teacher is None:
            raise HTTPException(status_code=404, detail="Багш олдсонгүй.")
        return SimpleNamespace(
            id=user_id,
            email=teacher.get("email", ""),
            user_metadata={"role": "teacher"},
            unit=teacher.get("unit", ""),
        )
    try:
        user = supabase.auth.admin.get_user_by_id(user_id).user
    except Exception as error:
        raise HTTPException(status_code=404, detail="Багш олдсонгүй.") from error
    email = (user.email or "").lower()
    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    is_teacher = (user.user_metadata or {}).get("role") == "teacher" or email.endswith("@moes.edu.mn")
    if email == admin_email or not is_teacher:
        raise HTTPException(status_code=404, detail="Багш олдсонгүй.")
    return user


def _require_manager_plan_access(reviewer: Any, teacher: Any, plan: dict[str, Any]) -> None:
    if (getattr(reviewer, "app_metadata", None) or {}).get("role") != "manager":
        return
    require_manager_unit(reviewer, _teacher_unit(teacher))
    require_manager_plan(reviewer, plan)


def _teacher_unit(teacher: Any) -> str:
    if mock_data_enabled():
        return str(getattr(teacher, "unit", "") or "")
    profile = next(
        (item for item in list_teacher_profiles() if str(item.get("user_id")) == str(teacher.id)),
        None,
    )
    return str(profile.get("unit", "") or "") if profile else ""


def list_teacher_records(
    request_user: Any = None,
    plans_only: bool = False,
    view: str | None = None,
) -> list[dict[str, Any]]:
    selected_view = view or ("plans" if plans_only else "all")
    if selected_view not in {"all", "plans", "activities", "evaluations"}:
        raise ValueError(f"Unknown teacher records view: {selected_view}")
    include_plans = selected_view in {"all", "plans"}
    collections_by_view = {
        "all": (
            "program_plans",
            "trainings",
            "evaluations",
            "activities",
            "awards",
            "professional_degrees",
            "teaching_classes",
        ),
        "plans": ("program_plans",),
        "activities": ("activities",),
        "evaluations": ("evaluations",),
    }
    is_manager = (getattr(request_user, "app_metadata", None) or {}).get("role") == "manager"
    allowed_units = manager_units(request_user) if is_manager else None
    alignment_enabled = include_plans and curriculum_alignment_enabled()
    gemini_reviews = {}
    objectives = {}
    if include_plans and alignment_enabled:
        grades = None
        if is_manager:
            grades = manager_grades(request_user)
        objectives = {
            (item.get("grade"), normalize_subject(str(item.get("subject", "")))): item
            for item in list_learning_objectives(grades=grades)
        }

    def enrich_plans(plans, owner_id: str):
        enriched = []
        for index, plan in enumerate(plans):
            plan_id = str(plan.get("id") or f"legacy-{owner_id}-{index}")
            item = {
                **plan,
                "id": plan_id,
                **assess_plan_alignment(
                    plan.get("plan_text", ""),
                    objectives.get((plan.get("grade"), normalize_subject(str(plan.get("subject", "")))), {}).get("objective_text"),
                    alignment_enabled,
                ),
            }
            review = gemini_reviews.get((owner_id, plan_id))
            if review:
                item["gemini_review"] = {
                    "status": review.get("status", "needs_review"),
                    "summary": (review.get("result") or {}).get("summary", ""),
                    "evidence": (review.get("result") or {}).get("evidence", []),
                    "confidence": (review.get("result") or {}).get("confidence"),
                    "error_detail": (review.get("result") or {}).get("error_detail", ""),
                    "model": review.get("model", ""),
                    "error_code": review.get("error_code", ""),
                    "updated_at": review.get("updated_at"),
                }
            item.pop("plan_text", None)
            enriched.append(item)
        return enriched

    if mock_data_enabled():
        try:
            teachers = load_mock_school_data()["teachers"]
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail="Багшийн материал уншигдсангүй.") from error
        if is_manager:
            teachers = [
                teacher for teacher in teachers
                if str(teacher.get("unit") or "") in allowed_units
            ]
            for teacher in (teachers if include_plans else []):
                plans = teacher.get("program_plans") or (
                    [teacher["program_plan"]] if isinstance(teacher.get("program_plan"), dict) else []
                )
                teacher["program_plans"] = [
                    plan for plan in plans
                    if manager_can_review_grade(request_user, plan.get("grade"))
                ]
        return [
            {
                "user_id": teacher["auth_id"],
                "teacher": {
                    "name": f'{teacher.get("last_name", "")} {teacher.get("first_name", "")}'.strip() or teacher.get("email", ""),
                    "email": teacher.get("email", ""),
                    "unit": teacher.get("unit", ""),
                    "subject": teacher.get("subject", ""),
                },
                "program_plans": enrich_plans(
                    (
                        teacher.get("program_plans")
                        or ([teacher["program_plan"]] if isinstance(teacher.get("program_plan"), dict) else [])
                    ) if include_plans else [],
                    teacher["auth_id"],
                ),
                "trainings": teacher.get("trainings", []) if selected_view == "all" else [],
                "activities": teacher.get("activities", []) if selected_view in {"all", "activities"} else [],
                "evaluations": (
                    [
                        evaluation for evaluation in teacher.get("evaluations", [])
                        if not is_manager or (
                            isinstance(evaluation, dict)
                            and manager_can_view_evaluation_grade(request_user, evaluation.get("grade"))
                        )
                    ]
                    if selected_view in {"all", "evaluations"}
                    else []
                ),
                "awards": teacher.get("awards", []) if selected_view == "all" else [],
                "professional_degrees": teacher.get("professional_degrees", []) if selected_view == "all" else [],
                "teaching_classes_updated_at": teacher.get("teaching_classes_updated_at"),
            }
            for teacher in teachers
        ]

    profiles = list_teacher_profiles()
    if is_manager or selected_view != "all":
        profiles = [
            profile for profile in profiles
            if profile.get("role") == "teacher"
            and (not is_manager or str(profile.get("unit") or "") in allowed_units)
        ]
        teacher_ids = {str(profile["user_id"]) for profile in profiles if profile.get("user_id")}
    portal_data_by_id = list_teacher_portal_data_by_id(
        collections=collections_by_view[selected_view],
        teacher_ids=teacher_ids if is_manager or selected_view != "all" else None,
    )
    if include_plans:
        if is_manager or selected_view == "plans":
            gemini_reviews = list_curriculum_reviews(teacher_ids)
        else:
            gemini_reviews = list_curriculum_reviews()
    records = []
    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    for profile in profiles:
        user_id = str(profile["user_id"])
        email = str(profile.get("email", "")).lower()
        if email == admin_email or profile.get("role") in {"admin", "manager"} or profile.get("role") != "teacher":
            continue
        portal = portal_data_by_id.get(user_id, {})
        plans = portal.get("program_plans") or (
            [portal["program_plan"]] if isinstance(portal.get("program_plan"), dict) else []
        ) if include_plans else []
        if is_manager:
            plans = [plan for plan in plans if manager_can_review_grade(request_user, plan.get("grade"))]
        records.append({
            "user_id": user_id,
            "teacher": {
                "name": f"{profile.get('last_name', '')} {profile.get('first_name', '')}".strip() or profile.get("email", ""),
                "email": profile.get("email", ""),
                "unit": profile.get("unit", ""),
                "subject": profile.get("subject", ""),
            },
            "program_plans": enrich_plans(plans, user_id),
            "trainings": portal.get("trainings", []) if selected_view == "all" else [],
            "activities": portal.get("activities", []) if selected_view in {"all", "activities"} else [],
            "evaluations": (
                [
                    evaluation for evaluation in portal.get("evaluations", [])
                    if not is_manager or (
                        isinstance(evaluation, dict)
                        and manager_can_view_evaluation_grade(request_user, evaluation.get("grade"))
                    )
                ]
                if selected_view in {"all", "evaluations"}
                else []
            ),
            "awards": portal.get("awards", []) if selected_view == "all" else [],
            "professional_degrees": portal.get("professional_degrees", []) if selected_view == "all" else [],
            "teaching_classes_updated_at": portal.get("teaching_classes_updated_at"),
        })
    return records


def _selected_plan(plans: list[dict[str, Any]], plan_id: str | None) -> dict[str, Any]:
    if plan_id is None and len(plans) == 1:
        return plans[0]
    plan = next((item for item in plans if str(item.get("id")) == plan_id), None)
    if plan is None:
        raise HTTPException(status_code=404, detail="Хөтөлбөр, төлөвлөгөө олдсонгүй.")
    return plan


def _program_plan_ai_context(
    program_plan: dict[str, Any],
    plans: list[dict[str, Any]],
) -> dict[str, Any]:
    grade = program_plan.get("grade")
    subject = normalize_subject(str(program_plan.get("subject", "")))
    related_plans = [
        plan for plan in plans
        if str(plan.get("id")) != str(program_plan.get("id"))
        and plan.get("grade") == grade
        and normalize_subject(str(plan.get("subject", ""))) == subject
    ]
    required_references = []
    if program_plan.get("record_type") == "curriculum":
        required_references.append(("plan", None, "Төлөвлөгөө"))
        if program_plan.get("curriculum_type") == "lesson":
            required_references.append(("curriculum", "unit", "Нэгж хөтөлбөр"))
    reference_materials = []
    missing_materials = []
    for required_type, required_subtype, label in required_references:
        reference = next((
            item for item in related_plans
            if item.get("record_type", "plan") == required_type
            and item.get("curriculum_type") == required_subtype
            and (
                required_subtype != "unit"
                or str(item.get("id") or "") == str(program_plan.get("unit_plan_id") or "")
            )
        ), None)
        if not reference:
            missing_materials.append(label)
            continue
        text = "\n\n".join(
            read_plan_text(document["documentUrl"], document["documentName"])
            for document in program_plan_source_documents(reference)
        )
        reference_materials.append({"label": label, "text": text})
    objective = next((
        item for item in list_learning_objectives()
        if item.get("grade") == grade
        and normalize_subject(str(item.get("subject", ""))) == subject
    ), None)
    if not objective:
        missing_materials.insert(0, "Суралцахуйн зорилт")
    return {
        "record_type": program_plan.get("record_type", "plan"),
        "curriculum_type": program_plan.get("curriculum_type"),
        "objective_text": str(objective.get("objective_text") or "") if objective else "",
        "reference_materials": reference_materials,
        "missing_materials": missing_materials,
    }


def preview_program_plan_workbook(
    user_id: str,
    plan_id: str,
    reviewer: Any,
    sheet: int = 0,
    offset: int = 0,
    limit: int = 100,
) -> dict[str, Any]:
    user = _get_teacher(user_id)
    plan = _selected_plan(get_portal_collection(str(user.id), "program_plans") or [], plan_id)
    _require_manager_plan_access(reviewer, user, plan)
    document_name = str(plan.get("documentName") or "")
    if not document_name.lower().endswith(".xlsx"):
        raise HTTPException(status_code=422, detail="Зөвхөн XLSX файлыг хүснэгтээр харах боломжтой.")
    sheets, _ = read_xlsx(str(plan.get("documentUrl") or ""), include_layout=True)
    if sheet >= len(sheets):
        raise HTTPException(status_code=404, detail="XLSX sheet олдсонгүй.")
    workbook_sheet = sheets[sheet]
    rows = workbook_sheet.get("rows", [])
    return {
        "document_name": document_name,
        "sheets": [
            {
                "name": item.get("name", ""),
                "row_count": len(item.get("rows", [])),
                "column_count": max((len(row) for row in item.get("rows", [])), default=0),
                "column_widths": item.get("column_widths", []),
                "row_heights": item.get("row_heights", []),
                "row_numbers": item.get("row_numbers", []),
                "cell_style_ids": item.get("cell_style_ids", [])[offset:offset + limit],
                "styles": item.get("styles", {}),
                "merged_cells": item.get("merged_cells", []),
            }
            for item in sheets
        ],
        "sheet_index": sheet,
        "offset": offset,
        "limit": limit,
        "rows": rows[offset:offset + limit],
    }


def review_program_plan(
    user_id: str,
    review: ProgramPlanReview,
    plan_id: str | None = None,
    reviewer: Any = None,
) -> dict[str, Any]:
    user = _get_teacher(user_id)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    program_plan = _selected_plan(plans, plan_id)
    _require_manager_plan_access(reviewer, user, program_plan)
    if not program_plan:
        raise HTTPException(status_code=404, detail="Хөтөлбөр, төлөвлөгөө ирээгүй байна.")
    documents = program_plan_source_documents(program_plan)
    is_pdf = bool(documents) and all(
        item["documentName"].lower().endswith(".pdf")
        for item in documents
    )
    signed_urls = review.signed_document_urls or (
        [review.signed_document_url]
        if review.signed_document_url and len(documents) == 1
        else []
    )
    if review.approved and is_pdf and len(signed_urls) != len(documents):
        raise HTTPException(status_code=422, detail="Гарын үсэг, тамгатай PDF шаардлагатай.")
    if review.approved and is_pdf:
        signed_documents = [
            {**document, "documentUrl": signed_url}
            for document, signed_url in zip(documents, signed_urls)
        ]
        program_plan["original_documents"] = documents
        program_plan["documents"] = signed_documents
        program_plan["documentUrl"] = signed_documents[0]["documentUrl"]
        program_plan["documentName"] = signed_documents[0]["documentName"]
    program_plan.pop("originalDocumentUrl", None)
    program_plan.update({
        "approved": review.approved,
        "returned": False if review.approved else program_plan.get("returned", False),
        "review_status": "approved" if review.approved else "pending",
        "reviewedAt": datetime.now(timezone.utc).isoformat(),
    })
    if review.approved:
        program_plan.pop("return_reason", None)
    upsert_portal_record(user, "program_plans", program_plan)
    return program_plan


def delete_program_plan(user_id: str, plan_id: str | None = None, reviewer: Any = None) -> None:
    user = _get_teacher(user_id)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    plan = _selected_plan(plans, plan_id)
    _require_manager_plan_access(reviewer, user, plan)
    delete_stored_program_plan(user, str(plan.get("id")))


def return_program_plan(
    user_id: str,
    plan_id: str | None = None,
    reason: str = "",
    reviewer: Any = None,
) -> dict[str, Any]:
    reason = reason.strip()
    if not reason:
        raise HTTPException(status_code=422, detail="Буцаах шалтгаанаа бичнэ үү.")
    user = _get_teacher(user_id)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    program_plan = _selected_plan(plans, plan_id)
    _require_manager_plan_access(reviewer, user, program_plan)
    if program_plan.get("approved"):
        raise HTTPException(status_code=409, detail="Батлагдсан төлөвлөгөөг багшид буцаах боломжгүй.")
    program_plan["returned"] = True
    program_plan["review_status"] = "returned"
    program_plan["return_reason"] = reason
    program_plan["reviewedAt"] = datetime.now(timezone.utc).isoformat()
    saved_plan = upsert_portal_record(user, "program_plans", program_plan)
    return saved_plan


def queue_existing_program_plan_review(
    user_id: str,
    plan_id: str,
    background_tasks: BackgroundTasks,
    reviewer: Any = None,
) -> dict[str, str]:
    if not curriculum_ai_enabled():
        raise HTTPException(status_code=503, detail="Gemini AI шалгалт системийн тохиргоогоор идэвхгүй байна.")
    user = _get_teacher(user_id)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    program_plan = _selected_plan(plans, plan_id)
    _require_manager_plan_access(reviewer, user, program_plan)
    documents = program_plan_source_documents(program_plan)
    plan_text = "\n\n".join(
        read_plan_text(item["documentUrl"], item["documentName"])
        for item in documents
    )
    review_context = _program_plan_ai_context(program_plan, plans)
    queue_curriculum_review(
        background_tasks,
        str(user.id),
        plan_id,
        int(program_plan.get("grade") or 0),
        str(program_plan.get("subject") or ""),
        plan_text,
        **review_context,
    )
    return {"status": "pending"}


def create_program_plan_approval_pdf(
    user_id: str,
    approver: Any,
    plan_id: str | None = None,
    document_index: int = 0,
) -> bytes:
    user = _get_teacher(user_id)
    plans = get_portal_collection(str(user.id), "program_plans") or []
    program_plan = _selected_plan(plans, plan_id)
    _require_manager_plan_access(approver, user, program_plan)
    documents = program_plan_source_documents(program_plan)
    if document_index < 0 or document_index >= len(documents):
        raise HTTPException(status_code=404, detail="PDF файл олдсонгүй.")
    document = documents[document_index]
    if not document["documentName"].lower().endswith(".pdf"):
        raise HTTPException(status_code=422, detail="XLSX файлд PDF гарын үсэг нэгтгэх боломжгүй.")
    assets = get_approval_assets(approver)
    if not assets["signature_url"] or not assets["stamp_url"] or not assets["composite_url"]:
        raise HTTPException(status_code=422, detail="Батлахын өмнө гарын үсэг, тамгаа оруулж нийлмэл зургийг хадгална уу.")
    return create_approved_pdf(document["documentUrl"], assets["composite_url"])


def review_activity(
    user_id: str,
    activity_id: str,
    review: ActivityReview,
    reviewer: Any = None,
) -> dict[str, Any]:
    user = _get_teacher(user_id)
    if (getattr(reviewer, "app_metadata", None) or {}).get("role") == "manager":
        require_manager_unit(reviewer, _teacher_unit(user))
    activities = get_portal_collection(str(user.id), "activities")
    activity = next((item for item in activities if item.get("id") == activity_id), None)
    if activity is None:
        raise HTTPException(status_code=404, detail="Тэмдэглэл олдсонгүй.")
    activity.update({
        "review_status": review.status,
        "admin_note": review.admin_note,
        "reviewedAt": datetime.now(timezone.utc).isoformat(),
    })
    return upsert_portal_record(user, "activities", activity)
