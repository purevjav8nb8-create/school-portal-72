from fastapi import APIRouter, File, Header, UploadFile

from schemas.teachers import (
    AttendanceUpdate,
    ManagerCreate,
    ManagerUnitUpdate,
    PasswordUpdate,
    TeacherUpdate,
)
from services.teacher_accounts import (
    create_manager_account,
    delete_teacher_account,
    list_manageable_accounts,
    require_manageable_teacher,
    update_account_password,
    update_manager_unit,
    update_teacher_account,
)
from services.teacher_auth import require_admin, require_primary_admin
from services.teacher_import import import_teacher_file, preview_teacher_import_file
from services.teacher_portal import update_teacher_attendance

router = APIRouter()


@router.put("/{user_id}/attendance")
def set_teacher_attendance(
    user_id: str,
    attendance: AttendanceUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return update_teacher_attendance(user_id, attendance, user)


@router.post("/managers")
def add_manager(
    manager: ManagerCreate,
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    return {"manager": create_manager_account(manager)}


@router.put("/managers/{user_id}/unit")
def update_manager_responsible_unit(
    user_id: str,
    update: ManagerUnitUpdate,
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    return update_manager_unit(user_id, update)


@router.get("/users")
def get_manageable_users(authorization: str | None = Header(default=None)):
    user = require_admin(authorization)
    return list_manageable_accounts(str(user.id), manager=user)


@router.put("/users/{user_id}/password")
def update_user_password(
    user_id: str,
    password: PasswordUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    require_manageable_teacher(user, user_id)
    update_account_password(user_id, password)
    return {"updated": True}


@router.patch("/{user_id}")
def edit_teacher(
    user_id: str,
    teacher: TeacherUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    require_manageable_teacher(user, user_id, updated_unit=teacher.unit)
    return {"teacher": update_teacher_account(user_id, teacher)}


@router.delete("/{user_id}")
def remove_teacher(
    user_id: str,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    require_manageable_teacher(user, user_id)
    is_primary_admin = (
        (user.app_metadata or {}).get("role") == "admin"
        or (user.email or "").lower() == "admin@moes.edu.mn"
    )
    delete_teacher_account(user_id, allow_manager=is_primary_admin)
    return {"deleted": True}


@router.post("/bulk-upload")
def bulk_add_teachers(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return import_teacher_file(file, manager=user)


@router.post("/bulk-upload/preview")
def preview_bulk_teacher_upload(
    file: UploadFile = File(...),
    authorization: str | None = Header(default=None),
):
    require_admin(authorization)
    return preview_teacher_import_file(file)
