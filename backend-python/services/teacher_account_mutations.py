from typing import Any
from fastapi import HTTPException
from supabase_auth.types import AdminUserAttributes
from database import supabase
from schemas.teachers import TeacherCreate, TeacherUpdate, VALID_UNITS
from services.external_login_credentials import encrypt_teacher_external_passwords
from services.teacher_portal_storage import save_teacher_profile

def create_teacher_account(teacher: TeacherCreate) -> dict[str, Any]:
    email = teacher.email.strip().lower()
    local_part, separator, domain = email.partition("@")
    if not local_part or not separator or email.count("@") != 1 or domain != "moes.edu.mn":
        raise HTTPException(status_code=422, detail="Багшийн @moes.edu.mn и-мэйл хаяг шаардлагатай.")
    if teacher.unit not in VALID_UNITS:
        raise HTTPException(status_code=422, detail=f"Нэгж буруу байна: {teacher.unit}")
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    encrypted_credentials = encrypt_teacher_external_passwords(teacher)

    metadata = {
        "first_name": teacher.first_name.strip(),
        "last_name": teacher.last_name.strip(),
        "unit": teacher.unit,
        "subject": teacher.subject.strip(),
        "role": "teacher",
    }
    try:
        if teacher.password:
            attributes: AdminUserAttributes = {
                "email": email,
                "password": teacher.password,
                "email_confirm": True,
                "user_metadata": metadata,
                "app_metadata": {"role": "teacher"},
            }
            created_user = supabase.auth.admin.create_user(attributes).user
        else:
            created_user = supabase.auth.admin.invite_user_by_email(
                email,
                {"data": metadata},
            ).user
    except Exception as error:
        if getattr(error, "status", None) in {401, 403}:
            raise HTTPException(
                status_code=503,
                detail="Supabase service-role key эрхгүй байна. SUPABASE_SERVICE_ROLE_KEY тохиргоог шалгана уу.",
            ) from error
        if getattr(error, "code", None) == "email_exists":
            raise HTTPException(status_code=409, detail=f"{email} хаягтай хэрэглэгч аль хэдийн байна.") from error
        raise HTTPException(status_code=409, detail=f"{email} хэрэглэгч үүссэнгүй.") from error
    save_teacher_profile(created_user, encrypted_credentials)
    return {
        **metadata,
        "auth_id": created_user.id,
        "email": email,
        "invitation_sent": teacher.password is None,
    }

def update_teacher_account(user_id: str, teacher: TeacherUpdate) -> dict[str, Any]:
    if teacher.unit not in VALID_UNITS:
        raise HTTPException(status_code=422, detail=f"Нэгж буруу байна: {teacher.unit}")
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        current_metadata = supabase.auth.admin.get_user_by_id(user_id).user.user_metadata or {}
        updated_metadata = {
            **current_metadata,
            "first_name": teacher.first_name.strip(),
            "last_name": teacher.last_name.strip(),
            "unit": teacher.unit,
            "subject": teacher.subject.strip(),
            "role": "teacher",
        }
        user = supabase.auth.admin.update_user_by_id(user_id, {
            "user_metadata": updated_metadata,
        }).user
        save_teacher_profile(user, profile_metadata=updated_metadata)
        supabase.table("teacher_profiles").upsert(
            {
                "user_id": str(user.id),
                "email": str(user.email or "").strip().lower(),
                "first_name": updated_metadata["first_name"],
                "last_name": updated_metadata["last_name"],
                "unit": updated_metadata["unit"],
                "subject": updated_metadata["subject"],
                "role": "teacher",
            },
            on_conflict="user_id",
        ).execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Багшийн мэдээллийг шинэчилж чадсангүй.") from error
    metadata = user.user_metadata or updated_metadata
    return {
        "auth_id": user.id,
        "first_name": metadata.get("first_name", ""),
        "last_name": metadata.get("last_name", ""),
        "email": user.email or "",
        "unit": metadata.get("unit", ""),
        "subject": metadata.get("subject", ""),
    }

def delete_teacher_account(user_id: str, allow_manager: bool = False) -> None:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        user = supabase.auth.admin.get_user_by_id(user_id).user
        role = (user.app_metadata or {}).get("role") or (user.user_metadata or {}).get("role")
        if role == "admin" or (role == "manager" and not allow_manager):
            raise HTTPException(status_code=403, detail="Энэ хэрэглэгчийг устгах эрхгүй байна.")
        supabase.auth.admin.delete_user(user_id)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail="Багшийг устгаж чадсангүй.") from error
