from typing import Any
from fastapi import HTTPException
from database import supabase
from schemas.teachers import ManagerCreate, ManagerUnitUpdate, PasswordUpdate
from services.manager_access import manager_display_subject, manager_units, require_manager_unit
from services.mock_school_data import get_mock_teacher_by_id, load_mock_school_data, mock_data_enabled
from services.teacher_portal_storage import list_teacher_profiles, save_teacher_profile

def create_manager_account(manager: ManagerCreate) -> dict[str, Any]:
    email = manager.email.strip().lower()
    if not email.endswith("@moes.edu.mn") or email.count("@") != 1:
        raise HTTPException(status_code=422, detail="Менежерийн @moes.edu.mn и-мэйл хаяг шаардлагатай.")
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    metadata = {
        "first_name": manager.first_name.strip(),
        "last_name": manager.last_name.strip(),
        "role": "manager",
        "subject": manager_display_subject(manager.manager_bands),
        "manager_bands": manager.manager_bands,
        "manager_unit": manager.manager_unit,
        "unit": manager.manager_unit or "БАЗАН",
    }
    try:
        created_user = supabase.auth.admin.create_user({
            "email": email,
            "password": manager.password,
            "email_confirm": True,
            "user_metadata": metadata,
            "app_metadata": {
                "role": "manager",
                "manager_bands": manager.manager_bands,
                "manager_unit": manager.manager_unit,
            },
        }).user
    except Exception as error:
        if getattr(error, "status", None) in {401, 403}:
            raise HTTPException(status_code=503, detail="Supabase service-role key эрхгүй байна.") from error
        if getattr(error, "code", None) == "email_exists":
            raise HTTPException(status_code=409, detail=f"{email} хаягтай хэрэглэгч аль хэдийн байна.") from error
        raise HTTPException(status_code=409, detail=f"{email} менежерийн хэрэглэгч үүссэнгүй.") from error
    save_teacher_profile(created_user)
    return {**metadata, "auth_id": created_user.id, "email": email}

def update_account_password(user_id: str, password: PasswordUpdate) -> None:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        supabase.auth.admin.update_user_by_id(user_id, {"password": password.password})
    except Exception as error:
        raise HTTPException(status_code=503, detail="Нууц үгийг шинэчилж чадсангүй.") from error


def update_manager_unit(user_id: str, update: ManagerUnitUpdate) -> dict[str, str]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        target = supabase.auth.admin.get_user_by_id(user_id).user
        app_metadata = dict(target.app_metadata or {})
        if app_metadata.get("role") != "manager":
            raise HTTPException(status_code=404, detail="Сургалтын менежер олдсонгүй.")
        bands = app_metadata.get("manager_bands")
        if isinstance(bands, list) and not any(band in {"middle", "high"} for band in bands):
            raise HTTPException(status_code=422, detail="ЗАН-ийг зөвхөн дунд, ахлах ангийн менежерт тохируулна.")
        user_metadata = dict(target.user_metadata or {})
        user_metadata["subject"] = (
            manager_display_subject(app_metadata.get("manager_bands"))
            or str(user_metadata.get("subject") or "")
        )
        app_metadata["manager_unit"] = update.manager_unit
        user_metadata["manager_unit"] = update.manager_unit
        user_metadata["unit"] = update.manager_unit
        updated = supabase.auth.admin.update_user_by_id(user_id, {
            "app_metadata": app_metadata,
            "user_metadata": user_metadata,
        }).user
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail="Менежерийн хариуцах ЗАН-ийг хадгалж чадсангүй.") from error
    save_teacher_profile(updated)
    return {"user_id": user_id, "manager_unit": update.manager_unit}


def list_manageable_accounts(current_user_id: str, manager: Any = None) -> list[dict[str, str]]:
    is_manager = (getattr(manager, "app_metadata", None) or {}).get("role") == "manager"
    allowed_units = manager_units(manager) if is_manager else None
    if mock_data_enabled():
        return [
            {
                "id": str(teacher["auth_id"]),
                "email": str(teacher.get("email", "")),
                "first_name": str(teacher.get("first_name", "")),
                "last_name": str(teacher.get("last_name", "")),
                "role": "teacher",
            }
            for teacher in load_mock_school_data()["teachers"]
            if str(teacher.get("auth_id")) != current_user_id
            and (allowed_units is None or teacher.get("unit") in allowed_units)
        ]
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    return [
        {
            "id": str(profile["user_id"]),
            "email": str(profile.get("email", "")),
            "first_name": str(profile.get("first_name", "")),
            "last_name": str(profile.get("last_name", "")),
            "role": str(profile.get("role", "teacher")),
            "unit": str(profile.get("unit", "")),
        }
        for profile in list_teacher_profiles()
        if allowed_units is None
        or (
            profile.get("role") == "teacher"
            and str(profile.get("unit") or "") in allowed_units
        )
    ]


def require_manageable_teacher(manager: Any, user_id: str, updated_unit: str | None = None) -> None:
    if (getattr(manager, "app_metadata", None) or {}).get("role") != "manager":
        return

    if mock_data_enabled():
        target = get_mock_teacher_by_id(user_id)
        if target is None:
            raise HTTPException(status_code=404, detail="Багш олдсонгүй.")
        unit = str(target.get("unit") or "")
    else:
        if supabase is None:
            raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
        try:
            target = supabase.auth.admin.get_user_by_id(user_id).user
        except Exception as error:
            if getattr(error, "status", None) == 404:
                raise HTTPException(status_code=404, detail="Багш олдсонгүй.") from error
            raise HTTPException(status_code=503, detail="Багшийн мэдээллийг шалгаж чадсангүй.") from error
        role = (target.app_metadata or {}).get("role") or (target.user_metadata or {}).get("role")
        if role != "teacher":
            raise HTTPException(status_code=404, detail="Багш олдсонгүй.")
        unit = str((target.user_metadata or {}).get("unit") or "")

    require_manager_unit(manager, unit)
    if updated_unit is not None:
        require_manager_unit(manager, updated_unit)
