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


def list_gemini_manager_assignments() -> dict[str, list[dict[str, Any]]]:
    profiles = _profile_rows("user_id,email,first_name,last_name,role,assigned_manager_id")
    manager_credentials = _profile_rows("user_id,gemini_api_key_encrypted,gemini_consent_at", role="manager")
    managers_by_id = {
        str(item["user_id"]): item
        for item in profiles
        if item.get("role") == "manager" and str(item.get("email", "")).lower().endswith("@moes.edu.mn")
    }
    credentials_by_id = {str(item["user_id"]): item for item in manager_credentials}
    teachers = []
    for profile in profiles:
        if profile.get("role") != "teacher":
            continue
        manager_id = str(profile.get("assigned_manager_id") or "")
        manager = managers_by_id.get(manager_id)
        teachers.append({
            "teacher_id": str(profile["user_id"]),
            "teacher_email": str(profile.get("email", "")),
            "teacher_name": f'{profile.get("last_name", "")} {profile.get("first_name", "")}'.strip(),
            "manager_id": manager_id or None,
            "manager_email": str(manager.get("email", "")) if manager else "",
        })
    managers = [
        {
            "manager_id": manager_id,
            "manager_email": str(profile.get("email", "")),
            "manager_name": f'{profile.get("last_name", "")} {profile.get("first_name", "")}'.strip(),
            "gemini_configured": bool(
                credentials_by_id.get(manager_id, {}).get("gemini_api_key_encrypted")
                and credentials_by_id.get(manager_id, {}).get("gemini_consent_at")
            ),
        }
        for manager_id, profile in managers_by_id.items()
    ]
    return {"teachers": teachers, "managers": managers}


def assign_teacher_gemini_manager(teacher_id: str, manager_id: str | None) -> dict[str, str | None]:
    profiles = _profile_rows("user_id,role,email")
    teacher = next(
        (item for item in profiles if str(item.get("user_id", "")) == teacher_id and item.get("role") == "teacher"),
        None,
    )
    if teacher is None:
        raise HTTPException(status_code=404, detail="Багшийн бүртгэл олдсонгүй.")
    if manager_id is not None:
        manager = next(
            (
                item for item in profiles
                if str(item.get("user_id", "")) == manager_id
                and item.get("role") == "manager"
                and str(item.get("email", "")).lower().endswith("@moes.edu.mn")
            ),
            None,
        )
        if manager is None:
            raise HTTPException(status_code=404, detail="MOES хаягтай менежер олдсонгүй.")
    result = storage._execute(
        storage._client().table("teacher_profiles")
        .update({"assigned_manager_id": manager_id})
        .eq("user_id", teacher_id)
        .eq("role", "teacher")
        .select("user_id"),
        "Багшийн хариуцсан менежер хадгалагдсангүй.",
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Багшийн бүртгэл олдсонгүй.")
    return {"teacher_id": teacher_id, "manager_id": manager_id}
