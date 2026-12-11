import calendar
import os
from datetime import date, datetime
from typing import Any
from fastapi import HTTPException
from database import supabase
from services import teacher_portal_storage_common as storage
from services.attendance_automation import has_teacher_identity, school_today
from services.mock_school_data import load_mock_school_data, mock_data_enabled
from services.manager_access import manager_can_view_evaluation_grade, manager_units
from services.teacher_portal_storage import list_teacher_portal_data_by_id, list_teacher_profiles


def reconcile_teacher_profiles(profile_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if supabase is None or not profile_rows:
        return profile_rows

    reconciled: list[dict[str, Any]] = []
    admin_auth = getattr(getattr(supabase, "auth", None), "admin", None)
    if admin_auth is None:
        return profile_rows

    for profile in profile_rows:
        user_id = str(profile.get("user_id") or "")
        if not user_id:
            reconciled.append(profile)
            continue
        try:
            auth_user = admin_auth.get_user_by_id(user_id).user
            metadata = dict(auth_user.user_metadata or {})
            app_metadata = dict(auth_user.app_metadata or {})
            role = str(app_metadata.get("role") or metadata.get("role") or profile.get("role") or "")
            auth_values = {
                "email": str(auth_user.email or profile.get("email") or "").strip().lower(),
                "first_name": str(metadata.get("first_name") or profile.get("first_name") or "").strip(),
                "last_name": str(metadata.get("last_name") or profile.get("last_name") or "").strip(),
                "unit": str(metadata.get("unit") or profile.get("unit") or "").strip(),
                "subject": str(metadata.get("subject") or profile.get("subject") or "").strip(),
                "role": role,
            }
            profile_values = {
                "email": str(profile.get("email") or auth_values["email"]).strip().lower(),
                "first_name": str(profile.get("first_name") or auth_values["first_name"]).strip(),
                "last_name": str(profile.get("last_name") or auth_values["last_name"]).strip(),
                "unit": str(profile.get("unit") or auth_values["unit"]).strip(),
                "subject": str(profile.get("subject") or auth_values["subject"]).strip(),
                "role": str(profile.get("role") or auth_values["role"]),
            }

            def timestamp(value: Any) -> datetime | None:
                if not isinstance(value, str) or not value.strip():
                    return None
                try:
                    return datetime.fromisoformat(value.replace("Z", "+00:00"))
                except ValueError:
                    return None

            auth_updated = timestamp(getattr(auth_user, "updated_at", None))
            profile_updated = timestamp(profile.get("updated_at"))
            auth_is_newer = (
                auth_updated is not None
                and (profile_updated is None or auth_updated > profile_updated)
            )
            values = auth_values if auth_is_newer else profile_values
            changed = any(str(profile.get(key) or "") != value for key, value in values.items())
            if changed:
                if auth_is_newer:
                    upsert = {
                        "user_id": user_id,
                        **values,
                    }
                    supabase.table("teacher_profiles").upsert(upsert, on_conflict="user_id").execute()
                else:
                    updated_metadata = {
                        **metadata,
                        "first_name": values["first_name"],
                        "last_name": values["last_name"],
                        "unit": values["unit"],
                        "subject": values["subject"],
                        "role": values["role"],
                    }
                    admin_auth.update_user_by_id(user_id, {"user_metadata": updated_metadata})
            reconciled.append({
                **profile,
                **values,
            })
        except Exception:
            reconciled.append(profile)
    return reconciled


def list_teacher_accounts(
    include_records: bool = False,
    include_external_login_ids: bool = False,
    manager: Any = None,
    attendance_month: date | None = None,
    attendance_week_month: date | None = None,
) -> list[dict[str, Any]]:
    today = school_today()
    requested_months = [month for month in (attendance_month, attendance_week_month) if month is not None]
    attendance_months = (
        {month.strftime("%Y-%m") for month in requested_months} | {today.strftime("%Y-%m")}
        if requested_months
        else None
    )
    is_manager = manager is not None and (manager.app_metadata or {}).get("role") == "manager"
    allowed_units = manager_units(manager) if is_manager else None
    if is_manager and not allowed_units:
        return []
    if mock_data_enabled():
        accounts = []
        for index, teacher in enumerate(load_mock_school_data()["teachers"], start=1):
            if not has_teacher_identity(teacher):
                continue
            attendance_records = [
                item for item in teacher.get("attendance", [])
                if attendance_months is None or str(item.get("date", ""))[:7] in attendance_months
            ]
            current_month_records = [
                item for item in attendance_records
                if str(item.get("date", ""))[:7] == today.strftime("%Y-%m")
            ]
            accounts.append({
                "id": index,
                "auth_id": teacher["auth_id"],
                "last_name": teacher["last_name"],
                "first_name": teacher["first_name"],
                "email": teacher["email"],
                "unit": teacher["unit"],
                "subject": teacher["subject"],
                "attendance": max(
                    current_month_records,
                    key=lambda item: item.get("date", ""),
                    default={"status": "Бүртгэгдээгүй"},
                ).get("status", "Бүртгэгдээгүй"),
                "monthly_attendance_rate": 0,
                "training_status": "Хамрагдсан" if teacher.get("trainings") else "Хамрагдаагүй",
                "training_records": teacher.get("trainings", []) if include_records else [],
                "evaluation_records": [
                    evaluation
                    for evaluation in teacher.get("evaluations", [])
                    if not is_manager
                    or (
                        isinstance(evaluation, dict)
                        and manager_can_view_evaluation_grade(manager, evaluation.get("grade"))
                    )
                ] if include_records else [],
                "rating": 0,
                "monthly_login_count": 0,
                "teaching_classes": teacher.get("teaching_classes", []),
                "weekly_teaching_hours": sum(
                    item.get("weekly_hours", 0) for item in teacher.get("teaching_classes", [])
                ),
                "overtime_hours": max(
                    0,
                    sum(item.get("weekly_hours", 0) for item in teacher.get("teaching_classes", [])) - 19,
                ),
                "daily_records": attendance_records,
                **({
                    "esis_id": teacher.get("esis_id") or "",
                    "medle_id": teacher.get("medle_id") or "",
                    "moes_id": teacher.get("moes_id") or "",
                } if include_external_login_ids else {}),
            })
        return [account for account in accounts if allowed_units is None or account["unit"] in allowed_units]
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    if is_manager:
        profile_rows = list_teacher_profiles(
            include_external_login_ids=include_external_login_ids,
            units=allowed_units,
        )
    elif include_external_login_ids:
        profile_rows = list_teacher_profiles(include_external_login_ids=True)
    else:
        profile_rows = list_teacher_profiles()
    profile_rows = reconcile_teacher_profiles(profile_rows)
    profiles = [profile for profile in profile_rows if has_teacher_identity(profile)]
    if allowed_units is not None:
        profiles = [profile for profile in profiles if str(profile.get("unit") or "") in allowed_units]
    teacher_ids = [
        str(profile["user_id"])
        for profile in profiles
        if profile.get("role") == "teacher"
    ]
    portal_by_teacher = list_teacher_portal_data_by_id(
        ("trainings", "evaluations", "teaching_classes")
        if include_records
        else ("teaching_classes",),
        teacher_ids=set(teacher_ids) if allowed_units is not None else None,
    )
    try:
        attendance_rows = []
        if teacher_ids:
            month_starts = list(dict.fromkeys(month.replace(day=1) for month in requested_months))
            current_month_start = today.replace(day=1)
            if requested_months and current_month_start not in month_starts:
                month_starts.append(current_month_start)
            if not requested_months:
                month_starts = [None]
            for month_start in month_starts:
                query = (
                    supabase.table("teacher_attendance")
                    .select("teacher_id,attendance_date,status")
                    .in_("teacher_id", teacher_ids)
                )
                if month_start is not None:
                    month_end = month_start.replace(
                        day=calendar.monthrange(month_start.year, month_start.month)[1]
                    )
                    query = query.gte("attendance_date", month_start.isoformat()).lte(
                        "attendance_date", month_end.isoformat()
                    )
                attendance_rows.extend(
                    storage._all_rows(
                        query.order("attendance_date"),
                        "Багшийн ирцийг Supabase-ээс уншиж чадсангүй.",
                    )
                )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Багшийн ирцийг Supabase-ээс уншиж чадсангүй.") from error
    attendance_by_teacher: dict[str, list[dict[str, str]]] = {}
    seen_attendance = set()
    for row in attendance_rows:
        record_key = (str(row["teacher_id"]), str(row["attendance_date"])[:10])
        if record_key in seen_attendance:
            continue
        seen_attendance.add(record_key)
        attendance_by_teacher.setdefault(row["teacher_id"], []).append({
            "date": row["attendance_date"],
            "status": row["status"],
        })

    teachers = []
    admin_email = os.getenv("ADMIN_EMAIL", "admin@moes.edu.mn").lower()
    for profile in profiles:
        user_id = str(profile["user_id"])
        email = str(profile.get("email", "")).lower()
        if profile.get("role") in {"admin", "manager"} or email == admin_email:
            continue
        if profile.get("role") != "teacher":
            continue
        portal = portal_by_teacher.get(user_id, {})
        attendance_records = attendance_by_teacher.get(user_id, [])
        current_month_records = [
            item for item in attendance_records
            if str(item.get("date", ""))[:7] == today.strftime("%Y-%m")
        ]
        latest_attendance = max(
            current_month_records,
            key=lambda item: item.get("date", ""),
            default={},
        )
        weekly_hours = sum(item.get("weekly_hours", 0) for item in portal.get("teaching_classes", []))
        latest_month = max((item.get("date", "")[:7] for item in attendance_records), default="")
        month_records = [item for item in attendance_records if item.get("date", "").startswith(latest_month)]
        monthly_rate = round(
            sum(item.get("status") == "Ирсэн" for item in month_records) / len(month_records) * 100
        ) if month_records else 0
        teachers.append({
            "id": len(teachers) + 1,
            "auth_id": user_id,
            "last_name": profile.get("last_name", ""),
            "first_name": profile.get("first_name", ""),
            "email": profile.get("email", ""),
            "unit": profile.get("unit") or "БАЗАН",
            "subject": profile.get("subject", ""),
            "attendance": latest_attendance.get("status", "Бүртгэгдээгүй"),
            "monthly_attendance_rate": monthly_rate,
            "training_status": "Хамрагдсан" if portal.get("trainings") else "Хамрагдаагүй",
            "training_records": portal.get("trainings", []),
            "evaluation_records": [
                evaluation for evaluation in portal.get("evaluations", [])
                if manager is None
                or (manager.app_metadata or {}).get("role") != "manager"
                or (
                    isinstance(evaluation, dict)
                    and manager_can_view_evaluation_grade(manager, evaluation.get("grade"))
                )
            ],
            "rating": 0,
            "monthly_login_count": 0,
            "daily_records": attendance_records,
            "teaching_classes": portal.get("teaching_classes", []),
            "weekly_teaching_hours": weekly_hours,
            "overtime_hours": max(0, weekly_hours - 19),
            **({
                "esis_id": profile.get("esis_id") or "",
                "medle_id": profile.get("medle_id") or "",
                "moes_id": profile.get("moes_id") or "",
            } if include_external_login_ids else {}),
        })
    return teachers
