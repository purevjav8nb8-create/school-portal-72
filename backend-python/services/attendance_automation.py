import os
from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from database import supabase
from services import teacher_portal_storage_common as storage
from services.mock_school_data import (
    load_mock_school_data,
    mock_data_enabled,
    update_mock_teacher_attendance,
)

SCHOOL_TIMEZONE = ZoneInfo("Asia/Ulaanbaatar")


def school_today() -> date:
    return datetime.now(SCHOOL_TIMEZONE).date()


def next_attendance_run(now: datetime | None = None) -> datetime:
    current_time = now or datetime.now(SCHOOL_TIMEZONE)
    next_run = datetime.combine(current_time.date(), time(7)).replace(tzinfo=SCHOOL_TIMEZONE)
    if current_time >= next_run:
        next_run += timedelta(days=1)
    return next_run


def validate_attendance_edit_date(attendance_date: date, today: date | None = None) -> None:
    current_day = today or school_today()
    if not current_day - timedelta(days=30) <= attendance_date <= current_day:
        raise HTTPException(status_code=422, detail="Ирцийг зөвхөн сүүлийн 1 сарын хугацаанд засварлаж болно.")


def has_teacher_identity(user: Any) -> bool:
    if isinstance(user, dict):
        metadata = user
        email = user.get("email")
    else:
        metadata = user.user_metadata or {}
        email = user.email
    return any(str(value or "").strip() for value in (
        email,
        metadata.get("last_name"),
        metadata.get("first_name"),
    ))


def _is_teacher(user: Any, admin_email: str) -> bool:
    if isinstance(user, dict):
        return user.get("role") == "teacher"
    metadata = user.user_metadata or {}
    app_metadata = user.app_metadata or {}
    email = (user.email or "").lower()
    return (
        app_metadata.get("role") not in {"admin", "manager"}
        and email != admin_email
        and (metadata.get("role") == "teacher" or email.endswith("@moes.edu.mn"))
    )


def ensure_today_attendance(
    users: list[Any] | None = None,
    attendance_date: date | None = None,
) -> list[Any] | None:
    today = attendance_date or school_today()
    today_text = today.isoformat()
    if today.weekday() >= 5:
        return users

    if mock_data_enabled():
        try:
            for teacher in load_mock_school_data()["teachers"]:
                if not has_teacher_identity(teacher):
                    continue
                if any(str(item.get("date") or "")[:10] == today_text for item in teacher.get("attendance", [])):
                    continue
                update_mock_teacher_attendance(
                    teacher["auth_id"],
                    {"date": today_text, "status": "Ирсэн"},
                )
        except (KeyError, RuntimeError) as error:
            raise HTTPException(status_code=503, detail="Өнөөдрийн ирцийн бүртгэл үүсгэсэнгүй.") from error
        return None

    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    if users is None:
        try:
            from services.teacher_portal_storage import list_teacher_profiles

            users = list_teacher_profiles()
        except Exception as error:
            raise HTTPException(status_code=503, detail="Багшийн жагсаалтыг Supabase-ээс уншиж чадсангүй.") from error

    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    teacher_ids = [
        str(user.get("user_id") or user.get("id") or "") if isinstance(user, dict) else str(user.id)
        for user in users
        if _is_teacher(user, admin_email) and has_teacher_identity(user)
    ]
    teacher_ids = [teacher_id for teacher_id in teacher_ids if teacher_id]
    if not teacher_ids:
        return users

    try:
        holiday_result = (
            supabase.table("school_public_holidays")
            .select("holiday_date")
            .eq("holiday_date", today_text)
            .execute()
        )
        if holiday_result.data:
            return users

        existing_ids = {
            str(item["teacher_id"])
            for item in storage._all_rows(
                supabase.table("teacher_attendance")
                .select("teacher_id,attendance_date,status")
                .eq("attendance_date", today_text)
                .in_("teacher_id", teacher_ids),
                "Өнөөдрийн ирцийн бүртгэл шалгагдсангүй.",
            )
        }
        rows = [
            {
                "teacher_id": teacher_id,
                "attendance_date": today_text,
                "status": "Ирсэн",
            }
            for teacher_id in teacher_ids
            if teacher_id not in existing_ids
        ]
        if rows:
            supabase.table("teacher_attendance").upsert(
                rows,
                on_conflict="teacher_id,attendance_date",
                ignore_duplicates=True,
            ).execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Өнөөдрийн ирцийн бүртгэл үүсгэсэнгүй.") from error
    return users
