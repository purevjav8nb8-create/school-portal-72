from fastapi import APIRouter, Header

from schemas.teacher_records import GeminiAPIKeyUpdate, GeminiManagerAssignmentUpdate
from services.manager_gemini_credentials import (
    assign_teacher_gemini_manager,
    get_manager_gemini_settings,
    list_gemini_manager_assignments,
    remove_manager_gemini_key,
    save_manager_gemini_key,
)
from services.teacher_auth import require_admin, require_primary_admin

router = APIRouter()


@router.get("/review/gemini-settings")
def read_manager_gemini_settings(authorization: str | None = Header(default=None)):
    user = require_admin(authorization)
    return get_manager_gemini_settings(user)


@router.put("/review/gemini-settings")
def put_manager_gemini_key(
    settings: GeminiAPIKeyUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return save_manager_gemini_key(user, settings.api_key)


@router.delete("/review/gemini-settings")
def delete_manager_gemini_key(authorization: str | None = Header(default=None)):
    user = require_admin(authorization)
    return remove_manager_gemini_key(user)


@router.get("/users/gemini-assignments")
def read_gemini_manager_assignments(authorization: str | None = Header(default=None)):
    require_primary_admin(authorization)
    return list_gemini_manager_assignments()


@router.patch("/users/{teacher_id}/gemini-manager")
def put_gemini_manager_assignment(
    teacher_id: str,
    assignment: GeminiManagerAssignmentUpdate,
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    return assign_teacher_gemini_manager(teacher_id, assignment.manager_id)
