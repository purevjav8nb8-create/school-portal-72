import calendar
from datetime import date
from typing import Any
from fastapi import HTTPException
from database import supabase
from services.mock_school_data import mock_data_enabled
from services.teacher_portal_storage import (
    get_teacher_portal_data,
    save_teacher_portal_data as save_teacher_portal_records,
)

def teacher_portal_data(user) -> dict[str, Any]:
    return get_teacher_portal_data(user)

def teacher_attendance_records(user, months: set[str] | None = None) -> list[dict[str, str]]:
    if mock_data_enabled():
        records = (user.app_metadata or {}).get("teacher_attendance", [])
        if months is None:
            return records
        return [item for item in records if str(item.get("date", ""))[:7] in months]
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        rows = []
        if months is None:
            result = (
                supabase.table("teacher_attendance")
                .select("attendance_date,status")
                .eq("teacher_id", user.id)
                .order("attendance_date")
                .execute()
            )
            rows = result.data or []
        else:
            for month in sorted(months):
                month_start = date.fromisoformat(f"{month}-01")
                month_end = month_start.replace(
                    day=calendar.monthrange(month_start.year, month_start.month)[1]
                )
                result = (
                    supabase.table("teacher_attendance")
                    .select("attendance_date,status")
                    .eq("teacher_id", user.id)
                    .gte("attendance_date", month_start.isoformat())
                    .lte("attendance_date", month_end.isoformat())
                    .order("attendance_date")
                    .execute()
                )
                rows.extend(result.data or [])
    except Exception as error:
        raise HTTPException(status_code=503, detail="Ирцийг Supabase-ээс уншиж чадсангүй.") from error
    return [
        {"date": item["attendance_date"], "status": item["status"]}
        for item in rows
    ]

def validate_teacher_class(user, grade: int, section: str, subject: str) -> None:
    metadata = user.user_metadata or {}
    unit = str(metadata.get("unit") or "").strip().upper()
    if unit == "БАЗАН":
        valid_grades = range(1, 6)
    elif unit in {"БУЗАН", "НУЗАН"}:
        valid_grades = range(6, 13)
    else:
        valid_grades = range(1, 13)
    if grade not in valid_grades:
        raise HTTPException(status_code=422, detail="Сонгосон анги багшийн нэгжид тохирохгүй байна.")
    if section and section not in {"А", "Б", "В", "Г", "Д", "Е", "Ё", "Ж", "З", "С"}:
        raise HTTPException(status_code=422, detail="Бүлгийн сонголт буруу байна.")

def save_teacher_portal_data(user, portal_data: dict[str, Any]):
    return save_teacher_portal_records(user, portal_data)

def save_teacher_attendance(user, record: dict[str, str]):
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    row = {
        "teacher_id": user.id,
        "attendance_date": record["date"],
        "status": record["status"],
    }
    try:
        return supabase.table("teacher_attendance").upsert(
            row,
            on_conflict="teacher_id,attendance_date",
        ).execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Ирцийг Supabase-д хадгалж чадсангүй.") from error
