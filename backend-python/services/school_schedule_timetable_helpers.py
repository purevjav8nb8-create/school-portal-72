import re
from collections import defaultdict
from typing import Any
from services.school_schedule_common import _COLUMN_ALIASES, _HOMEROOM_HEADERS, _MATRIX_DAY_HEADERS, _TEACHER_NAME_HEADERS, _TIMETABLE_PERIODS_PER_SHIFT, _TIMETABLE_SHIFTS, _VALID_SECTIONS, _as_integer, _normalized_header

def _teacher_name_key(value: Any) -> str:
    return re.sub(r"[\W_]+", "", str(value or "").strip().casefold(), flags=re.UNICODE)


def _teacher_name_index(profiles: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    index: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for profile in profiles:
        if profile.get("role") != "teacher":
            continue
        last_name = str(profile.get("last_name") or "").strip()
        first_name = str(profile.get("first_name") or "").strip()
        variants = {
            f"{last_name} {first_name}",
            f"{last_name[:1]} {first_name}" if last_name else "",
            f"{first_name} {last_name}",
        }
        for variant in variants:
            key = _teacher_name_key(variant)
            if key and profile not in index[key]:
                index[key].append(profile)
    return index


def _find_timetable_header(
    sheet,
) -> tuple[int, int, int, int, int, list[tuple[int, int]]] | None:
    for row_number, row in enumerate(sheet.iter_rows(min_row=1, max_row=10, values_only=True), start=1):
        headers = {_normalized_header(value): index for index, value in enumerate(row)}
        subject_column = next(
            (headers[alias] for alias in _COLUMN_ALIASES["subject"] if alias in headers),
            None,
        )
        teacher_column = next(
            (headers[alias] for alias in _TEACHER_NAME_HEADERS if alias in headers),
            None,
        )
        homeroom_column = next(
            (headers[alias] for alias in _HOMEROOM_HEADERS if alias in headers),
            None,
        )
        row_number_column = next(
            (
                index for index, value in enumerate(row)
                if str(value or "").strip() == "№"
                or _normalized_header(value) in {"no", "number", "дугаар"}
            ),
            None,
        )
        day_columns: dict[int, int] = {}
        for column, value in enumerate(row):
            weekday = _MATRIX_DAY_HEADERS.get(_normalized_header(value))
            if weekday and weekday not in day_columns:
                day_columns[weekday] = column
        if (
            subject_column is None
            or teacher_column is None
            or homeroom_column is None
            or row_number_column is None
            or sorted(day_columns) != [1, 2, 3, 4, 5]
        ):
            continue
        ordered_days = sorted(day_columns.items())
        period_count = _TIMETABLE_PERIODS_PER_SHIFT * _TIMETABLE_SHIFTS
        if any(
            ordered_days[index + 1][1] - start != period_count
            for index, (_, start) in enumerate(ordered_days[:-1])
        ):
            continue
        return (
            row_number,
            int(subject_column),
            int(teacher_column),
            int(homeroom_column),
            int(row_number_column),
            ordered_days,
        )
    return None


def _parse_timetable_class(value: Any, allow_combined_sections: bool = False) -> tuple[int, str]:
    match = re.fullmatch(r"\s*(1[0-2]|[1-9])\s*([А-ЯӨҮЁ]+)\s*", str(value or "").strip().upper())
    if not match:
        raise ValueError("Анги, бүлгийн утга буруу байна.")
    grade = int(match.group(1))
    section = match.group(2)
    if any(letter not in _VALID_SECTIONS for letter in section):
        raise ValueError("Бүлгийн утга буруу байна.")
    if not allow_combined_sections and len(section) != 1:
        raise ValueError("Даасан ангийн бүлэг нэг үсэг байна.")
    return grade, section
