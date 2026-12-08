from datetime import date
from fastapi import APIRouter, Header
from fastapi.responses import StreamingResponse
from routers.teachers_admin import MockLoginRequest, add_manager, bulk_add_teachers, edit_teacher, get_manageable_users, get_teacher_records_for_review, mock_login, remove_teacher, set_activity_review, set_program_plan_review, set_teacher_attendance, update_user_password
from routers.teachers_admin import router as admin_router
from routers.teachers_communication import download_survey_xlsx, get_announcements, get_chat_conversations, get_chat_messages, get_chat_users, get_notification_items, get_surveys, post_chat_message, publish_announcement, publish_survey, read_chat_messages, submit_survey_answers, submit_survey_response
from routers.teachers_communication import router as communication_router
from routers.data_usage import router as data_usage_router
from routers.teachers_profile import create_my_activity, create_my_award, create_my_evaluation, create_my_professional_degree, create_my_training, get_my_profile, remove_my_evaluation, submit_my_program_plan, update_my_classes
from routers.teachers_profile import router as profile_router
from schemas.teachers import TeacherCreate
from services.teacher_accounts import create_teacher_account, list_teacher_accounts
from services.manager_access import require_manager_unit
from services.attendance_automation import school_today
from services.teacher_auth import require_admin
from services.teacher_directory_export import create_teacher_directory_workbook

__all__ = [
    "MockLoginRequest",
    "add_manager",
    "add_teacher",
    "bulk_add_teachers",
    "create_my_activity",
    "create_my_award",
    "create_my_evaluation",
    "create_my_professional_degree",
    "create_my_training",
    "download_survey_xlsx",
    "edit_teacher",
    "export_teacher_directory",
    "get_announcements",
    "get_chat_conversations",
    "get_chat_messages",
    "get_chat_users",
    "get_manageable_users",
    "get_my_profile",
    "get_notification_items",
    "get_surveys",
    "get_teacher_records_for_review",
    "get_teachers",
    "mock_login",
    "post_chat_message",
    "publish_announcement",
    "publish_survey",
    "read_chat_messages",
    "remove_my_evaluation",
    "remove_teacher",
    "router",
    "set_activity_review",
    "set_program_plan_review",
    "set_teacher_attendance",
    "submit_my_program_plan",
    "submit_survey_answers",
    "submit_survey_response",
    "update_my_classes",
    "update_user_password",
]

router = APIRouter(prefix="/api/teachers", tags=["Teachers"])


@router.get("")
def get_teachers(
    include: str = "",
    month: date | None = None,
    week: date | None = None,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    is_manager = (user.app_metadata or {}).get("role") == "manager"
    return list_teacher_accounts(
        include_records=include == "records" and not is_manager,
        manager=user,
        attendance_month=month or school_today(),
        attendance_week_month=week,
    )


@router.get("/export/excel")
def export_teacher_directory(
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    workbook = create_teacher_directory_workbook(
        list_teacher_accounts(include_external_login_ids=True, manager=user)
    )
    return StreamingResponse(
        workbook,
        headers={"Content-Disposition": 'attachment; filename="teacher-directory.xlsx"'},
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@router.post("")
def add_teacher(
    teacher: TeacherCreate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    require_manager_unit(user, teacher.unit)
    return {"teacher": create_teacher_account(teacher)}


router.include_router(profile_router)
router.include_router(communication_router)
router.include_router(admin_router)
router.include_router(data_usage_router, prefix="/admin")
