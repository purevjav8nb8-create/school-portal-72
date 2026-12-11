from datetime import datetime, timezone
from typing import Any

from services import teacher_portal_storage_common as common


def list_teacher_profiles(
    include_external_login_ids: bool = False,
    units: set[str] | None = None,
) -> list[dict[str, Any]]:
    fields = "user_id,email,first_name,last_name,unit,subject,role,updated_at"
    if include_external_login_ids:
        fields += ",esis_id,medle_id,moes_id"
    if units is not None and not units:
        return []
    query = common._client().table("teacher_profiles").select(fields)
    if units is not None:
        query = query.in_("unit", sorted(units))
    return common._all_rows(
        query,
        "Багшийн бүртгэл уншигдсангүй.",
    )


def upsert_teacher_profile(
    user,
    external_credentials: dict[str, str | None] | None = None,
    profile_metadata: dict[str, Any] | None = None,
) -> None:
    metadata = profile_metadata if profile_metadata is not None else (user.user_metadata or {})
    app_metadata = user.app_metadata or {}
    email = (user.email or "").lower()
    role = app_metadata.get("role") or metadata.get("role")
    if role not in {"teacher", "manager", "admin"}:
        role = "teacher" if email.endswith("@moes.edu.mn") else None
    if role is None:
        raise HTTPException(status_code=422, detail="Хэрэглэгчийн эрхийн төрөл тодорхойгүй байна.")
    profile = {
        "user_id": str(user.id),
        "email": user.email or "",
        "first_name": str(metadata.get("first_name") or ""),
        "last_name": str(metadata.get("last_name") or ""),
        "unit": str(metadata.get("unit") or ""),
        "subject": str(metadata.get("subject") or ""),
        "role": role,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if external_credentials is not None:
        profile.update(external_credentials)
    common._execute(
        common._client().table("teacher_profiles").upsert(
            profile,
            on_conflict="user_id",
        ),
        "Хэрэглэгчийн бүртгэлийг Supabase-д хадгалж чадсангүй.",
    )
