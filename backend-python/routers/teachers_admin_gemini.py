from fastapi import APIRouter, Header

from schemas.teacher_records import GeminiAPIKeyUpdate
from services.manager_gemini_credentials import (
    get_manager_gemini_settings,
    remove_manager_gemini_key,
    save_manager_gemini_key,
)
from services.teacher_auth import require_admin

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
