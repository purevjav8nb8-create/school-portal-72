import calendar
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from typing import Any
from fastapi import HTTPException
from database import supabase
from services import teacher_portal_storage_common as storage
from services.attendance_automation import has_teacher_identity, school_today
from services.mock_school_data import load_mock_school_data, mock_data_enabled
from services.manager_access import manager_can_view_evaluation_grade, manager_display_subject, manager_units
from services.teacher_portal_storage import list_teacher_portal_data_by_id, list_teacher_profiles


def reconcile_teacher_profiles(profile_rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if supabase is None or not profile_rows:
        return profile_rows

    admin_auth = getattr(getattr(supabase, "auth", None), "admin", None)
    if admin_auth is None:
        return profile_rows

    def get_auth_user(profile: dict[str, Any]):
        user_id = str(profile.get("user_id") or "")
        if not user_id:
            return None
        try:
            return admin_auth.get_user_by_id(user_id).user
        except Exception:
            return None

    workers = min(8, len(profile_rows))
    with ThreadPoolExecutor(max_workers=workers) as executor:
        auth_users = list(executor.map(get_auth_user, profile_rows))

    reconciled: list[dict[str, Any]] = []
    for profile, auth_user in zip(profile_rows, auth_users):
        if auth_user is None:
            reconciled.append(profile)
            continue
        user_id = str(profile["user_id"])
        metadata = dict(auth_user.user_metadata or {})
        app_metadata = dict(auth_user.app_metadata or {})
        role = str(app_metadata.get("role") or metadata.get("role") or profile.get("role") or "")
        subject = str(metadata.get("subject") or profile.get("subject") or "").strip()
        if role == "manager":
            subject = manager_display_subject(
                app_metadata.get("manager_bands") or metadata.get("manager_bands")
            ) or subject
        values = {
            "email": str(auth_user.email or profile.get("email") or "").strip().lower(),
            "first_name": str(metadata.get("first_name") or profile.get("first_name") or "").strip(),
            "last_name": str(metadata.get("last_name") or profile.get("last_name") or "").strip(),
            "unit": str(metadata.get("unit") or profile.get("unit") or "").strip(),
            "subject": subject,
            "role": role,
        }
        changed = any(str(profile.get(key) or "") != value for key, value in values.items())
        if changed:
            supabase.table("teacher_profiles").upsert(
                {"user_id": user_id, **values},
                on_conflict="user_id",
            ).execute()
        reconciled.append({**profile, **values})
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
                "role": "teacher",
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
    if not is_manager:
        profile_rows = reconcile_teacher_profiles(profile_rows)
    profiles = [profile for profile in profile_rows if has_teacher_identity(profile)]
    if allowed_units is not None:
        profiles = [profile for profile in profiles if str(profile.get("unit") or "") in allowed_units]
    teacher_ids = [
        str(profile["user_id"])
        for profile in profiles
        if (
            profile.get("role") == "teacher"
            or (not is_manager and profile.get("role") == "manager")
        )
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
        role = str(profile.get("role") or "")
        if role == "admin" or email == admin_email:
            continue
        if role not in {"teacher", "manager"}:
            continue
        if is_manager and role != "teacher":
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
            "role": role,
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
