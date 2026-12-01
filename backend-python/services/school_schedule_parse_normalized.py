from collections import defaultdict
from typing import Any
from fastapi import HTTPException
from services.school_schedule_common import _COLUMN_ALIASES, _VALID_SECTIONS, _WEEKDAYS, _WEEK_TYPES, _normalized_header, _as_integer

def _parse_normalized_schedule_rows(
    sheet,
    profiles: list[dict[str, Any]],
) -> list[dict[str, Any]] | None:
    header_row = None
    column_map: dict[str, int] = {}
    for row_number, row in enumerate(sheet.iter_rows(min_row=1, max_row=10, values_only=True), start=1):
        headers = {_normalized_header(value): index for index, value in enumerate(row)}
        found = {
            field: next((headers[alias] for alias in aliases if alias in headers), None)
            for field, aliases in _COLUMN_ALIASES.items()
        }
        if all(index is not None for index in found.values()):
            header_row = row_number
            column_map = {field: int(index) for field, index in found.items() if index is not None}
            break
    if header_row is None:
        return None

    teacher_by_email = {
        str(profile.get("email", "")).strip().casefold(): profile
        for profile in profiles
        if profile.get("role") == "teacher" and profile.get("email")
    }
    lessons: list[dict[str, Any]] = []
    failures: list[str] = []
    occupied_slots: dict[tuple[str, int, int], set[str]] = defaultdict(set)
    for row_number, row in enumerate(
        sheet.iter_rows(min_row=header_row + 1, values_only=True),
        start=header_row + 1,
    ):
        if not any(value is not None and str(value).strip() for value in row):
            continue
        try:
            values = {
                field: row[index] if index < len(row) else None
                for field, index in column_map.items()
            }
            email = str(values["teacher_email"] or "").strip().casefold()
            teacher = teacher_by_email.get(email)
            if teacher is None:
                raise ValueError("MOES имэйл бүртгэлтэй багштай таарахгүй байна.")
            grade = _as_integer(values["grade"], "Анги", row_number, 1, 12)
            section = str(values["section"] or "").strip().upper()
            if section not in _VALID_SECTIONS:
                raise ValueError("Бүлгийн утга буруу байна.")
            subject = str(values["subject"] or "").strip()
            if not subject or len(subject) > 120:
                raise ValueError("Хичээлийн нэр хоосон эсвэл 120 тэмдэгтээс урт байна.")
            weekday_key = str(values["weekday"] or "").strip().casefold()
            weekday = _WEEKDAYS.get(weekday_key)
            if weekday is None:
                raise ValueError("Гараг Даваа-Баасан байх ёстой.")
            week_key = str(values["week_type"] or "").strip().casefold()
            week_type = _WEEK_TYPES.get(week_key)
            if week_type is None:
                raise ValueError("Долоо хоногийн төрөл Бүх, Тэгш эсвэл Сондгой байна.")
            lesson_number = _as_integer(values["lesson_number"], "Цагийн дугаар", row_number, 1, 14)
            teacher_id = str(teacher["user_id"])
            slot_key = (teacher_id, weekday, lesson_number)
            existing_types = occupied_slots[slot_key]
            if "all" in existing_types or (week_type == "all" and existing_types) or week_type in existing_types:
                raise ValueError("Багш нэг цагт давхар хуваарьтай байна.")
            existing_types.add(week_type)
            lessons.append({
                "teacher_id": teacher_id,
                "teacher_email": email,
                "teacher_name": " ".join(
                    part for part in (str(teacher.get("last_name") or "").strip(), str(teacher.get("first_name") or "").strip())
                    if part
                ),
                "grade": grade,
                "section": section,
                "subject": subject,
                "weekday": weekday,
                "week_type": week_type,
                "lesson_number": lesson_number,
            })
        except Exception as error:
            failures.append(f"{row_number}-р мөр: {error}")
            if len(failures) >= 30:
                failures.append("Алдааны эхний 30 мөрийг харуулав.")
                break

    if failures:
        raise HTTPException(status_code=422, detail="\n".join(failures))
    if not lessons:
        raise HTTPException(status_code=422, detail="Файлд импортлох хуваарийн мөр алга.")
    return lessons
