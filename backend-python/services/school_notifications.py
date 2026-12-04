import math
import os
from typing import Any

from services.school_announcements import list_announcements
from services.school_chat import list_chat_conversations
from services.teacher_portal_storage import (
    get_portal_collection,
    list_school_surveys,
    list_survey_responses,
    list_teacher_portal_data_by_id,
    list_teacher_profiles,
)


_EVALUATION_LEVELS = {"VIII", "VII", "VI", "V", "IV", "III", "II", "I"}


def _is_valid_evaluation(record: dict[str, Any]) -> bool:
    try:
        grade = float(record.get("grade"))
        students_count = float(record.get("students_count"))
        average_score = float(record.get("average_score"))
    except (TypeError, ValueError):
        return False
    return (
        grade.is_integer()
        and grade > 0
        and bool(str(record.get("section", "")).strip())
        and bool(str(record.get("subject", "")).strip())
        and record.get("level") in _EVALUATION_LEVELS
        and math.isfinite(students_count)
        and students_count > 0
        and math.isfinite(average_score)
    )


def _append(items: list[dict[str, str]], item_id: Any, category: str) -> None:
    if item_id is not None and str(item_id):
        items.append({"id": str(item_id), "category": category})


def _manager_items(items: list[dict[str, str]], user) -> None:
    manageable_survey_ids: set[str] = set()
    for row in list_school_surveys():
        survey = row.get("payload") or {}
        survey_id = str(survey.get("id") or row.get("id") or "")
        if not survey_id:
            continue
        if str(survey.get("created_by", "")) == str(user.id) or "created_by" not in survey:
            manageable_survey_ids.add(survey_id)
        _append(items, survey_id, "Судалгаа")
    for row in list_survey_responses():
        response = row.get("payload") or {}
        survey_id = str(response.get("survey_id", ""))
        user_id = str(row.get("teacher_id", ""))
        if survey_id in manageable_survey_ids and user_id:
            _append(items, f"{survey_id}:{user_id}", "Судалгаа")

    collections = ("program_plan", "program_plans", "trainings", "evaluations", "activities")
    portal_data = list_teacher_portal_data_by_id(collections=collections)
    profiles = list_teacher_profiles()
    teacher_ids = {
        str(profile.get("user_id"))
        for profile in profiles
        if profile.get("role") == "teacher" and profile.get("user_id")
    }

    for user_id in teacher_ids:
        records = portal_data.get(user_id, {})
        for training in records.get("trainings", []):
            if training.get("id"):
                _append(items, f"{user_id}:{training['id']}", "Сургалт")
        for activity in records.get("activities", []):
            if activity.get("id"):
                _append(items, f"{user_id}:{activity['id']}", "Оролцоо")

        valid_evaluations = [
            record for record in records.get("evaluations", [])
            if _is_valid_evaluation(record)
        ]
        if valid_evaluations:
            latest = max(
                valid_evaluations,
                key=lambda record: str(
                    record.get("createdAt")
                    or record.get("evaluation_date")
                    or record.get("id")
                    or ""
                ),
            )
            updated_at = (
                latest.get("createdAt")
                or latest.get("evaluation_date")
                or latest.get("reviewedAt")
                or latest.get("updatedAt")
                or latest.get("id")
                or "existing"
            )
            _append(items, f"{user_id}:evaluations:{updated_at}", "Үнэлгээ")

        plans = records.get("program_plans", [])
        if not plans and isinstance(records.get("program_plan"), dict):
            plans = [records["program_plan"]]
        for index, plan in enumerate(plans):
            if plan.get("approved") or plan.get("returned") or plan.get("review_status") in {"returned", "approved"}:
                continue
            plan_id = str(plan.get("id") or f"legacy-{user_id}-{index}")
            submitted_at = plan.get("submittedAt")
            if submitted_at is None:
                submitted_at = plan_id or "pending"
            _append(items, f"{user_id}:program-plan:{submitted_at}", "Хянах")


def list_notification_items(user) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for announcement in list_announcements(user):
        category = "Мэдээлэл" if announcement.get("kind") == "Мэдээлэл" else "Зар"
        _append(items, announcement.get("id"), category)
    for conversation in list_chat_conversations(user):
        for message_id in conversation.get("unread_message_ids", []):
            _append(items, message_id, "Чат")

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
    elif role == "teacher":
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
