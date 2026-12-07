from datetime import date

from fastapi import APIRouter, File, Header, HTTPException, Path, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from schemas.teachers import AcademicYearUpdate, PublicHolidayCreate, SubstituteHoursUpdate
from services.mock_school_data import get_mock_teacher_by_email, mock_data_enabled
from services.school_public_holidays import (
    delete_public_holiday,
    list_public_holidays,
    save_public_holiday,
    save_public_holidays,
)
from services.school_schedule import (
    calculate_monthly_overtime,
    create_saved_schedule_export,
    create_schedule_template,
    delete_academic_year,
    get_schedule_status,
    import_teacher_schedule,
    list_academic_years,
    save_academic_year,
    save_substitute_hours,
)
from services.teacher_auth import (
    get_authenticated_user,
    require_admin,
    require_primary_admin,
)

router = APIRouter()


class MockLoginRequest(BaseModel):
    email: str
    password: str


@router.get("/academic-years")
def get_academic_years(authorization: str | None = Header(default=None)):
    require_admin(authorization)
    return list_academic_years()


@router.put("/academic-years")
def set_academic_year(
    structure: AcademicYearUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_primary_admin(authorization)
    return save_academic_year(structure, user)


@router.delete("/academic-years/{academic_year}")
def remove_academic_year(
    academic_year: str = Path(pattern=r"^\d{4}-\d{4}$"),
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    delete_academic_year(academic_year)
    return {"deleted": True}


@router.get("/academic-years/{academic_year}/schedule-template")
def get_teacher_schedule_template(
    academic_year: str = Path(pattern=r"^\d{4}-\d{4}$"),
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    return Response(
        content=create_schedule_template(academic_year),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="teacher_schedule_template.xlsx"'},
    )


@router.get("/academic-years/{academic_year}/schedule-export")
def export_teacher_schedule(
    academic_year: str = Path(pattern=r"^\d{4}-\d{4}$"),
    term_id: str | None = None,
    authorization: str | None = Header(default=None),
):
    require_primary_admin(authorization)
    return Response(
        content=create_saved_schedule_export(academic_year, term_id),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="teacher_schedule.xlsx"'},
    )


@router.get("/academic-years/{academic_year}/schedule")
def get_teacher_schedule_status(
    academic_year: str,
    term_id: str | None = None,
    authorization: str | None = Header(default=None),
):
    require_admin(authorization)
    return get_schedule_status(academic_year, term_id)


@router.post("/academic-years/{academic_year}/schedule")
def upload_teacher_schedule(
    academic_year: str,
    file: UploadFile = File(...),
    term_id: str | None = None,
    authorization: str | None = Header(default=None),
):
    user = require_primary_admin(authorization)
    return import_teacher_schedule(academic_year, file, user, term_id)


@router.get("/academic-years/{academic_year}/overtime")
def get_monthly_overtime(
    academic_year: str,
    month: date,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return calculate_monthly_overtime(academic_year, month, manager=user)


@router.put("/academic-years/{academic_year}/substitute-hours")
def set_monthly_substitute_hours(
    academic_year: str,
    month: date,
    entries: SubstituteHoursUpdate,
    authorization: str | None = Header(default=None),
):
    user = require_admin(authorization)
    return save_substitute_hours(academic_year, month, entries, user)


@router.get("/public-holidays/{year}")
def get_public_holidays(
    year: int = Path(ge=1900, le=2200),
    authorization: str | None = Header(default=None),
):
    get_authenticated_user(authorization)
    return list_public_holidays(year)


@router.post("/public-holidays/{year}")
def add_public_holiday(
    holiday: PublicHolidayCreate,
    authorization: str | None = Header(default=None),
    year: int = Path(ge=1900, le=2200),
):
    user = require_primary_admin(authorization)
    return save_public_holiday(year, holiday, user)


@router.post("/public-holidays/{year}/bulk")
def add_public_holidays(
    holidays: list[PublicHolidayCreate],
    authorization: str | None = Header(default=None),
    year: int = Path(ge=1900, le=2200),
):
    user = require_primary_admin(authorization)
    return save_public_holidays(year, holidays, user)


@router.delete("/public-holidays/{year}/{holiday_date}")
def remove_public_holiday(
    holiday_date: date,
    authorization: str | None = Header(default=None),
    year: int = Path(ge=1900, le=2200),
):
    require_primary_admin(authorization)
    delete_public_holiday(year, holiday_date)
    return {"deleted": True}


@router.post("/mock-login")
def mock_login(credentials: MockLoginRequest):
    if not mock_data_enabled():
        raise HTTPException(status_code=404, detail="Mock нэвтрэлт идэвхгүй байна.")
    teacher = get_mock_teacher_by_email(credentials.email)
    if teacher is None or credentials.password != "12345678":
        raise HTTPException(status_code=401, detail="Загвар багшийн нэвтрэх нэр эсвэл нууц үг буруу байна.")
    return {
        "access_token": f"mock:{teacher['auth_id']}",
        "token_type": "bearer",
        "profile": {
            "last_name": teacher["last_name"],
            "first_name": teacher["first_name"],
            "email": teacher["email"],
            "unit": teacher["unit"],
            "subject": teacher["subject"],
            "role": "teacher",
            "teaching_classes": teacher.get("teaching_classes", []),
        },
    }
