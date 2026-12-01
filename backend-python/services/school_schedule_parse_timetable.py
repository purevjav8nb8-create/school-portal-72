from collections import defaultdict
from typing import Any
from services.school_schedule_common import _TIMETABLE_PERIODS_PER_SHIFT, _TIMETABLE_SHIFTS, _as_integer
from services.school_schedule_timetable_helpers import _find_timetable_header, _parse_timetable_class, _teacher_name_index, _teacher_name_key

def _parse_timetable_sheet(
    sheet,
    profiles: list[dict[str, Any]],
) -> dict[str, Any] | None:
    header = _find_timetable_header(sheet)
    if header is None:
        return None
    header_row, subject_column, teacher_column, homeroom_column, row_number_column, day_columns = header
    teacher_index = _teacher_name_index(profiles)
    failures: list[str] = []
    lessons: list[dict[str, Any]] = []
    homerooms: dict[str, list[dict[str, Any]]] = {}
    teacher_profiles: dict[str, dict[str, Any]] = {}
    occupied_slots: set[tuple[str, int, int]] = set()
    previous_subject = ""
    record_count = 0
    first_data_row = header_row + 3

    for row_number, row in enumerate(sheet.iter_rows(min_row=first_data_row, values_only=True), start=first_data_row):
        raw_row_number = row[row_number_column] if row_number_column < len(row) else None
        if raw_row_number is None or not str(raw_row_number).strip():
            break
        try:
            _as_integer(raw_row_number, "Дугаар", row_number, 1, 10000)
        except ValueError:
            break
        raw_name = row[teacher_column] if teacher_column < len(row) else None
        teacher_name = str(raw_name or "").strip()
        raw_subject = row[subject_column] if subject_column < len(row) else None
        if raw_subject is not None and str(raw_subject).strip():
            previous_subject = str(raw_subject).strip()
        raw_homeroom = row[homeroom_column] if homeroom_column < len(row) else None
        slot_values = [
            (weekday, period_index + 1, row[start + period_index])
            for weekday, start in day_columns
            for period_index in range(_TIMETABLE_PERIODS_PER_SHIFT * _TIMETABLE_SHIFTS)
            if start + period_index < len(row)
            and row[start + period_index] is not None
            and str(row[start + period_index]).strip()
        ]
        if not teacher_name and not slot_values and not (raw_homeroom and str(raw_homeroom).strip()):
            continue
        record_count += 1
        if not teacher_name:
            failures.append(f"{row_number}-р мөр: багшийн нэр хоосон байна.")
            if len(failures) >= 30:
                failures.append("Алдааны эхний 30 мөрийг харуулав.")
                break
            continue

        candidates = teacher_index.get(_teacher_name_key(teacher_name), [])
        unique_candidates = {str(item.get("user_id") or ""): item for item in candidates}
        if len(unique_candidates) != 1 or not next(iter(unique_candidates), ""):
            detail = (
                "багшийн нэр хэд хэдэн бүртгэлтэй таарлаа."
                if unique_candidates
                else "багшийн нэр бүртгэлтэй багштай таарахгүй байна."
            )
            failures.append(f"{row_number}-р мөр: {detail}")
            if len(failures) >= 30:
                failures.append("Алдааны эхний 30 мөрийг харуулав.")
                break
            continue

        teacher_id, teacher = next(iter(unique_candidates.items()))
        teacher_profiles[teacher_id] = teacher
        homerooms.setdefault(teacher_id, [])
        if raw_homeroom is not None and str(raw_homeroom).strip():
            try:
                grade, section = _parse_timetable_class(raw_homeroom)
                homeroom = {"grade": grade, "section": section, "weekly_hours": 0, "homeroom": True}
                if homeroom not in homerooms[teacher_id]:
                    homerooms[teacher_id].append(homeroom)
                if len(homerooms[teacher_id]) > 5:
                    raise ValueError("Даасан анги 5-аас их байж болохгүй.")
            except Exception as error:
                failures.append(f"{row_number}-р мөр: {error}")
                continue

        subject = previous_subject
        if slot_values and (not subject or len(subject) > 120):
            failures.append(f"{row_number}-р мөр: багшийн заах хичээл тодорхойгүй байна.")
            continue
        for weekday, lesson_number, class_value in slot_values:
            try:
                grade, section = _parse_timetable_class(class_value, allow_combined_sections=True)
                slot_key = (teacher_id, weekday, lesson_number)
                if slot_key in occupied_slots:
                    raise ValueError("Багш нэг цагт давхар хуваарьтай байна.")
                occupied_slots.add(slot_key)
                lessons.append({
                    "teacher_id": teacher_id,
                    "teacher_email": str(teacher.get("email") or "").strip().casefold(),
                    "teacher_name": " ".join(
                        part for part in (
                            str(teacher.get("last_name") or "").strip(),
                            str(teacher.get("first_name") or "").strip(),
                        ) if part
                    ),
                    "grade": grade,
                    "section": section,
                    "subject": subject,
                    "weekday": weekday,
                    "week_type": "all",
                    "lesson_number": lesson_number,
                })
            except Exception as error:
                failures.append(f"{row_number}-р мөр: {error}")
                if len(failures) >= 30:
                    failures.append("Алдааны эхний 30 мөрийг харуулав.")
                    break
        if len(failures) >= 30:
            break

    return {
        "record_count": record_count,
        "lessons": lessons,
        "homerooms": homerooms,
        "teacher_profiles": teacher_profiles,
        "failures": failures,
    }
