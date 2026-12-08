from typing import Any
from fastapi import HTTPException
from services.school_announcements import _is_admin
from services.school_surveys_common import _survey_is_open
from services.school_announcements import _is_manager
from services.manager_access import manager_units
from services.teacher_portal_storage import list_school_surveys, list_survey_responses, list_teacher_profiles

def list_surveys(current_user) -> list[dict[str, Any]]:
    try:
        surveys = [row.get("payload") or {} for row in list_school_surveys()]
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail="Судалгаа уншигдсангүй.") from error
    surveys.sort(key=lambda item: item.get("createdAt", ""), reverse=True)
    unit = str((current_user.user_metadata or {}).get("unit", "")).strip().upper()
    is_manager = _is_manager(current_user)
    allowed_units = manager_units(current_user) if is_manager else set()
    if is_manager:
        surveys = [
            item for item in surveys
            if str(item.get("created_by", "")) == str(current_user.id)
            or not item.get("target_units")
            or bool(allowed_units.intersection(item.get("target_units", [])))
        ]
    elif not _is_admin(current_user):
        surveys = [
            item for item in surveys
            if str(item.get("created_by", "")) == str(current_user.id)
            or not item.get("target_units")
            or unit in item["target_units"]
        ]
    manager_teacher_ids = set()
    if is_manager:
        manager_teacher_ids = {
            str(profile.get("user_id"))
            for profile in list_teacher_profiles()
            if profile.get("role") == "teacher"
            and profile.get("user_id")
            and str(profile.get("unit") or "").strip().upper() in allowed_units
        }
    manageable_survey_ids = {
        str(item.get("id"))
        for item in surveys
        if (
            str(item.get("created_by", "")) == str(current_user.id)
            or _is_admin(current_user)
            or is_manager
        )
    }
    visible_survey_ids = {str(item.get("id") or "") for item in surveys}
    manageable = visible_survey_ids.intersection(manageable_survey_ids)
    own_id = str(current_user.id)
    all_responses = list_survey_responses(survey_ids=manageable) if manageable else []
    own_only_survey_ids = visible_survey_ids - manageable
    if own_only_survey_ids:
        all_responses.extend(list_survey_responses(
            survey_ids=own_only_survey_ids,
            teacher_id=own_id,
        ))
    own_responses = {}
    response_users: dict[str, dict[str, str]] = {}
    response_summary: dict[str, dict[str, dict[str, int]]] = {}
    for row in all_responses:
        response = row.get("payload") or {}
        survey_id = str(response.get("survey_id", ""))
        user_id = str(row.get("teacher_id", ""))
        if is_manager and user_id not in manager_teacher_ids:
            continue
        question_index = str(response.get("question_index", 0))
        answer = response.get("option", response.get("answer"))
        if user_id == own_id:
            own_responses[f"{survey_id}:{question_index}"] = answer
        if survey_id not in manageable:
            continue
        response_users.setdefault(survey_id, {})[user_id] = (
            row.get("respondent_name") or "Нэргүй багш"
        )
        response_summary.setdefault(survey_id, {}).setdefault(question_index, {})
        question_counts = response_summary[survey_id][question_index]
        answers = answer if isinstance(answer, list) else [answer]
        for option in answers:
            option = str(option)
            question_counts[option] = question_counts.get(option, 0) + 1
    return [{
        **item,
        "responses": {str(index): option for key, option in own_responses.items() if key.startswith(f'{item["id"]}:') for index in [key.split(":", 1)[1]]},
        "response_ids": sorted(response_users.get(str(item["id"]), {})),
        "respondent_names": sorted(set(response_users.get(str(item["id"]), {}).values())),
        "response_summary": response_summary.get(str(item["id"]), {}),
        "accepts_responses": _survey_is_open(item),
        "can_view_results": str(item.get("id")) in manageable_survey_ids,
        "can_delete": (
            str(item.get("created_by", "")) == str(current_user.id)
            or _is_admin(current_user)
        ),
    } for item in surveys]
