from typing import Any

from fastapi import HTTPException


_ALL_BANDS = {"primary", "middle", "high"}
_BAND_GRADES = {
    "primary": range(1, 6),
    "middle": range(6, 10),
    "high": range(10, 13),
}
_BAND_SUBJECTS = {
    "primary": "Бага ангийн менежер",
    "middle": "Дунд ангийн менежер",
    "high": "Ахлах ангийн менежер",
}


def manager_display_subject(bands: Any) -> str:
    if not isinstance(bands, list):
        return ""
    return ", ".join(_BAND_SUBJECTS[band] for band in ("primary", "middle", "high") if band in bands)


def manager_bands(user: Any) -> set[str]:
    metadata = getattr(user, "app_metadata", None) or {}
    configured = metadata.get("manager_bands")
    if configured is None:
        return set(_ALL_BANDS)
    if not isinstance(configured, list):
        return set()
    return {band for band in configured if band in _ALL_BANDS}


def manager_units(user: Any) -> set[str]:
    metadata = getattr(user, "app_metadata", None) or {}
    assigned_unit = metadata.get("manager_unit")
    if assigned_unit in {"БУЗАН", "НУЗАН"}:
        return {assigned_unit}

    bands = manager_bands(user)
    if "primary" in bands:
        return {"БАЗАН"}
    return set()


def manager_grades(user: Any) -> set[int]:
    return {
        grade
        for band in manager_bands(user)
        for grade in _BAND_GRADES[band]
    }


def manager_evaluation_grades(user: Any) -> set[int]:
    bands = manager_bands(user)
    grades = set(_BAND_GRADES["primary"]) if "primary" in bands else set()
    if bands.intersection({"middle", "high"}):
        grades.update(range(6, 13))
    return grades


def manager_can_review_grade(user: Any, grade: Any) -> bool:
    try:
        numeric_grade = float(grade)
    except (TypeError, ValueError):
        return False
    if not numeric_grade.is_integer():
        return False
    grade_number = int(numeric_grade)
    return any(grade_number in _BAND_GRADES[band] for band in manager_bands(user))


def manager_can_view_evaluation_grade(user: Any, grade: Any) -> bool:
    try:
        numeric_grade = float(grade)
    except (TypeError, ValueError):
        return False
    return numeric_grade.is_integer() and int(numeric_grade) in manager_evaluation_grades(user)


def require_manager_unit(user: Any, unit: str) -> None:
    if (getattr(user, "app_metadata", None) or {}).get("role") != "manager":
        return
    if unit not in manager_units(user):
        raise HTTPException(status_code=403, detail="Энэ нэгжийн багшид хандах эрхгүй байна.")


def require_manager_plan(user: Any, plan: dict[str, Any]) -> None:
    if (getattr(user, "app_metadata", None) or {}).get("role") != "manager":
        return
    if not manager_can_review_grade(user, plan.get("grade")):
        raise HTTPException(status_code=403, detail="Энэ ангийн хөтөлбөр, төлөвлөгөөг хянах эрхгүй байна.")
