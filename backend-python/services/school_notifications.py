import os
from typing import Any

from services.school_announcements import list_announcements
from services.school_chat import list_chat_conversations
from services.teacher_portal_storage import (
    get_portal_collection,
    list_teacher_portal_data_by_id,
    list_teacher_profiles,
)
from services.manager_access import manager_can_review_grade, manager_units
from services.school_survey_listing import list_surveys


def _append(items: list[dict[str, str]], item_id: Any, category: str) -> None:
    if item_id is not None and str(item_id):
        items.append({"id": str(item_id), "category": category})


def _manager_items(items: list[dict[str, str]], user) -> None:
    profiles = list_teacher_profiles()
    allowed_units = manager_units(user)
    teacher_ids = {
        str(profile.get("user_id"))
        for profile in profiles
        if profile.get("role") == "teacher"
        and profile.get("user_id")
        and str(profile.get("unit") or "") in allowed_units
    }
    if not teacher_ids:
        return
    portal_data = list_teacher_portal_data_by_id(
        collections=("program_plans",),
        teacher_ids=teacher_ids,
    )

    for user_id in teacher_ids:
        records = portal_data.get(user_id, {})
        plans = records.get("program_plans", [])
        if not plans and isinstance(records.get("program_plan"), dict):
            plans = [records["program_plan"]]
        for index, plan in enumerate(plans):
            if not manager_can_review_grade(user, plan.get("grade")):
                continue
            if plan.get("approved") or plan.get("returned") or plan.get("review_status") in {"returned", "approved"}:
                continue
            plan_id = str(plan.get("id") or f"legacy-{user_id}-{index}")
            submitted_at = plan.get("submittedAt")
            if submitted_at is None:
                submitted_at = plan_id or "pending"
            _append(items, f"{user_id}:program-plan:{submitted_at}", "Хянах")


def list_notification_items(user) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    role = (user.app_metadata or {}).get("role") or (user.user_metadata or {}).get("role")
    if not role:
        email = str(getattr(user, "email", "")).lower()
        admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
        if email == admin_email:
            role = "admin"
        elif email.endswith("@moes.edu.mn"):
            role = "teacher"
    if role == "manager":
        _manager_items(items, user)
    if role == "admin":
        for survey in list_surveys(user):
            survey_id = str(survey.get("id") or "")
            _append(items, survey_id, "Судалгаа")
            for respondent_id in survey.get("response_ids", []):
                _append(items, f"{survey_id}:{respondent_id}", "Судалгаа")
    for announcement in list_announcements(user):
        category = "Мэдээлэл" if announcement.get("kind") == "Мэдээлэл" else "Зар"
        _append(items, announcement.get("id"), category)
    for conversation in list_chat_conversations(user):
        for message_id in conversation.get("unread_message_ids", []):
            _append(items, message_id, "Чат")
    if role == "teacher":
        for index, plan in enumerate(get_portal_collection(str(user.id), "program_plans") or []):
            if not (plan.get("returned") or plan.get("review_status") == "returned"):
                continue
            submitted_at = plan.get("submittedAt")
            if submitted_at is None:
                submitted_at = "undefined"
            reviewed_at = plan.get("reviewedAt")
            if reviewed_at is None:
                reviewed_at = "returned"
            _append(items, f"returned-program-plan:{submitted_at}:{reviewed_at}", "Хөтөлбөр")

    return list({(item["category"], item["id"]): item for item in items}.values())
