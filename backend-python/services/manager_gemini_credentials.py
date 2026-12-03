import os
from datetime import datetime, timezone
from typing import Any

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from services import teacher_portal_storage_common as storage
from services.curriculum_alignment import curriculum_ai_enabled
from services.mock_school_data import mock_data_enabled

_KEY_ENCRYPTION_ENV = "GEMINI_KEYS_ENCRYPTION_KEY"


def _cipher() -> Fernet:
    key = os.getenv(_KEY_ENCRYPTION_ENV, "").strip()
    if not key:
        raise HTTPException(status_code=503, detail="Gemini түлхүүрийн encryption key тохируулаагүй байна.")
    try:
        return Fernet(key.encode("ascii"))
    except (ValueError, UnicodeEncodeError) as error:
        raise HTTPException(status_code=503, detail="Gemini түлхүүрийн encryption key буруу байна.") from error


def _require_manager(user: Any) -> str:
    email = str(getattr(user, "email", "") or "").strip().lower()
    role = (getattr(user, "app_metadata", None) or {}).get("role")
    if role != "manager" or not email.endswith("@moes.edu.mn"):
        raise HTTPException(status_code=403, detail="MOES хаягтай сургалтын менежерийн эрх шаардлагатай.")
    return str(user.id)


def _profile_rows(
    fields: str,
    user_id: str | None = None,
    role: str | None = None,
) -> list[dict[str, Any]]:
    if mock_data_enabled():
        raise HTTPException(status_code=503, detail="Gemini-ийн тохиргоонд бодит Supabase бүртгэл шаардлагатай.")
    query = storage._client().table("teacher_profiles").select(fields)
    if user_id:
        query = query.eq("user_id", user_id)
    if role:
        query = query.eq("role", role)
    return storage._all_rows(
        query,
        "Gemini тохиргооны хэрэглэгчийн мэдээлэл уншигдсангүй.",
    )


def get_manager_gemini_settings(user: Any) -> dict[str, bool]:
    manager_id = _require_manager(user)
    rows = _profile_rows("user_id,gemini_api_key_encrypted,gemini_consent_at", manager_id, "manager")
    profile = rows[0] if rows else {}
    configured = bool(profile.get("gemini_api_key_encrypted") and profile.get("gemini_consent_at"))
    return {
        "configured": configured,
        "consented": bool(profile.get("gemini_consent_at")),
        "ai_enabled": curriculum_ai_enabled(),
    }


def save_manager_gemini_key(user: Any, api_key: str) -> dict[str, bool]:
    manager_id = _require_manager(user)
    encrypted_key = _cipher().encrypt(api_key.strip().encode("utf-8")).decode("ascii")
    try:
        result = storage._execute(
            storage._client().table("teacher_profiles").update({
                "gemini_api_key_encrypted": encrypted_key,
                "gemini_consent_at": datetime.now(timezone.utc).isoformat(),
            }).eq("user_id", manager_id).eq("role", "manager").select("user_id"),
            "Gemini түлхүүр хадгалагдсангүй.",
        )
    except HTTPException:
        raise
    if not result.data:
        raise HTTPException(status_code=404, detail="Менежерийн бүртгэл олдсонгүй.")
    return {"configured": True, "consented": True}


def remove_manager_gemini_key(user: Any) -> dict[str, bool]:
    manager_id = _require_manager(user)
    result = storage._execute(
        storage._client().table("teacher_profiles").update({
            "gemini_api_key_encrypted": None,
            "gemini_consent_at": None,
        }).eq("user_id", manager_id).eq("role", "manager").select("user_id"),
        "Gemini түлхүүр устгагдсангүй.",
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Менежерийн бүртгэл олдсонгүй.")
    return {"configured": False, "consented": False}


def get_manager_gemini_api_key(manager_id: str) -> str | None:
    rows = _profile_rows("user_id,role,gemini_api_key_encrypted,gemini_consent_at", manager_id, "manager")
    profile = next(
        (row for row in rows if str(row.get("user_id", "")) == manager_id and row.get("role") == "manager"),
        None,
    )
    if profile is None or not profile.get("gemini_api_key_encrypted") or not profile.get("gemini_consent_at"):
        return None
    try:
        return _cipher().decrypt(profile["gemini_api_key_encrypted"].encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeEncodeError, UnicodeDecodeError) as error:
        raise HTTPException(status_code=503, detail="Менежерийн Gemini түлхүүрийг тайлж чадсангүй.") from error


def resolve_teacher_gemini_manager_id(teacher_id: str) -> str | None:
    teacher_rows = _profile_rows("user_id,assigned_manager_id", teacher_id, "teacher")
    if not teacher_rows:
        return None

    assigned_id = str(teacher_rows[0].get("assigned_manager_id") or "")
    managers = _profile_rows("user_id,email", role="manager")
    eligible = [
        row for row in managers
        if str(row.get("email", "")).strip().lower().endswith("@moes.edu.mn")
    ]
    if assigned_id:
        return assigned_id if any(str(row.get("user_id", "")) == assigned_id for row in eligible) else None
    if len(eligible) == 1:
        return str(eligible[0]["user_id"])
    return None
