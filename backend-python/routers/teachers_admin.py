import os
import secrets
from datetime import timedelta

from fastapi import APIRouter, Header, HTTPException

from services.attendance_automation import ensure_today_attendance, school_today
from routers.teachers_admin_accounts import (
    add_manager,
    bulk_add_teachers,
    edit_teacher,
    get_manageable_users,
    remove_teacher,
    router as accounts_router,
    set_teacher_attendance,
    update_user_password,
)
from routers.teachers_admin_reviews import (
    create_program_plan_approval_composite,
    get_manager_program_plan_approval_assets,
    get_program_plan_approval_assets,
    get_program_plan_approval_pdf,
    get_teacher_records_for_review,
    remove_program_plan,
    return_teacher_program_plan,
    set_activity_review,
    set_program_plan_approval_assets,
    set_program_plan_review,
    router as reviews_router,
)
from routers.teachers_admin_gemini import router as gemini_router
from routers.teachers_admin_schedule import (
    MockLoginRequest,
    add_public_holiday,
    add_public_holidays,
    export_teacher_schedule,
    get_academic_years,
    get_monthly_overtime,
    get_public_holidays,
    get_teacher_schedule_status,
    get_teacher_schedule_template,
    mock_login,
    remove_academic_year,
    remove_public_holiday,
    set_academic_year,
    set_monthly_substitute_hours,
    upload_teacher_schedule,
    router as schedule_router,
)

router = APIRouter()


@router.post("/admin/attendance/auto-fill")
def run_scheduled_attendance(
    x_attendance_cron_secret: str | None = Header(default=None),
):
    expected_secret = os.getenv("ATTENDANCE_CRON_SECRET", "")
    if not expected_secret:
        raise HTTPException(status_code=503, detail="Attendance scheduler secret is not configured.")
    if not x_attendance_cron_secret or not secrets.compare_digest(
        x_attendance_cron_secret, expected_secret
    ):
        raise HTTPException(status_code=401, detail="Invalid attendance scheduler secret.")

    ensure_today_attendance()
    return {"status": "ok", "date": school_today().isoformat()}


@router.post("/admin/attendance/backfill-yesterday")
def backfill_yesterday_attendance(
    x_attendance_cron_secret: str | None = Header(default=None),
):
    expected_secret = os.getenv("ATTENDANCE_CRON_SECRET", "")
    if not expected_secret:
        raise HTTPException(status_code=503, detail="Attendance scheduler secret is not configured.")
    if not x_attendance_cron_secret or not secrets.compare_digest(
        x_attendance_cron_secret, expected_secret
    ):
        raise HTTPException(status_code=401, detail="Invalid attendance scheduler secret.")

    yesterday = school_today() - timedelta(days=1)
    ensure_today_attendance(attendance_date=yesterday)
    return {"status": "ok", "date": yesterday.isoformat()}


router.include_router(schedule_router)
router.include_router(reviews_router)
router.include_router(gemini_router)
router.include_router(accounts_router)

__all__ = [
    "MockLoginRequest",
    "add_manager",
    "add_public_holiday",
    "add_public_holidays",
    "bulk_add_teachers",
    "create_program_plan_approval_composite",
    "edit_teacher",
    "export_teacher_schedule",
    "get_academic_years",
    "get_manageable_users",
    "get_manager_program_plan_approval_assets",
    "get_monthly_overtime",
    "get_program_plan_approval_assets",
    "get_program_plan_approval_pdf",
    "get_public_holidays",
    "get_teacher_records_for_review",
    "get_teacher_schedule_status",
    "get_teacher_schedule_template",
    "mock_login",
    "remove_academic_year",
    "remove_program_plan",
    "remove_public_holiday",
    "remove_teacher",
    "router",
    "return_teacher_program_plan",
    "set_academic_year",
    "set_activity_review",
    "set_monthly_substitute_hours",
    "set_program_plan_approval_assets",
    "set_program_plan_review",
    "set_teacher_attendance",
    "upload_teacher_schedule",
    "update_user_password",
]
