import os
from typing import Any

from services import teacher_portal_storage_common as common
from services.teacher_portal_storage_writes import replace_portal_collection


def list_school_announcements() -> list[dict[str, Any]]:
    return common._all_rows(
        common._client().table("school_announcements").select("owner_id,payload"),
        "Зар уншигдсангүй.",
    )


def save_school_announcement(user, announcement: dict[str, Any]) -> None:
    metadata = user.app_metadata or {}
    owner_email = (user.email or "").lower()
    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    owner_type = "admin" if metadata.get("role") in {"admin", "manager"} or owner_email == admin_email else "teacher"
    common._execute(
        common._client().table("school_announcements").upsert({
            "id": str(announcement["id"]),
            "owner_id": str(user.id),
            "owner_type": owner_type,
            "payload": announcement,
        }, on_conflict="id"),
        "Зарыг хадгалж чадсангүй.",
    )


def list_school_surveys() -> list[dict[str, Any]]:
    return common._all_rows(
        common._client().table("school_surveys").select("id,owner_id,payload"),
        "Судалгаа уншигдсангүй.",
    )


def get_school_survey(survey_id: str) -> dict[str, Any] | None:
    rows = common._rows(common._execute(
        common._client().table("school_surveys").select("id,owner_id,payload").eq("id", survey_id),
        "Судалгаа уншигдсангүй.",
    ))
    return rows[0] if rows else None


def save_school_survey(user, survey: dict[str, Any]) -> None:
    common._execute(
        common._client().table("school_surveys").upsert({
            "id": str(survey["id"]),
            "owner_id": str(user.id),
            "created_by": str(survey.get("created_by", user.id)),
            "payload": survey,
        }, on_conflict="id"),
        "Судалгааг хадгалж чадсангүй.",
    )


def delete_school_survey(survey_id: str) -> None:
    common._execute(
        common._client().table("school_surveys").delete().eq("id", survey_id),
        "Судалгааг устгаж чадсангүй.",
    )


def save_survey_responses(user, responses: list[dict[str, Any]]) -> None:
    replace_portal_collection(user, "survey_responses", responses)


def list_survey_responses(survey_id: str | None = None) -> list[dict[str, Any]]:
    query = common._client().table("teacher_survey_responses").select(
        "teacher_id,payload,respondent_name"
    )
    if survey_id is not None:
        query = query.eq("survey_id", survey_id)
    return common._all_rows(query, "Судалгааны хариултыг уншиж чадсангүй.")
