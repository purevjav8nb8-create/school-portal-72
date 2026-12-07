from typing import Any

from fastapi import HTTPException

from services.curriculum_alignment import normalize_subject
from services.curriculum_subjects import is_supported_curriculum_subject
from services.school_schedule_assignments import validate_teacher_schedule_assignment
from services.teacher_portal_storage import get_portal_collection


_SECONDARY_SUBJECTS_BY_UNIT = {
    "НУЗАН": {
        "Монгол хэл",
        "Үндэсний бичиг",
        "Уран зохиол",
        "Монголын түүх",
        "Нийгэм судлал",
        "Иргэний ёс зүйн боловсрол",
        "Газар зүй",
        "Англи хэл",
        "Орос хэл",
    },
    "БУЗАН": {
        "Математик",
        "Мэдээллийн технологи",
        "Биологи",
        "Физик",
        "Хими",
        "Биеийн тамир",
        "Эрүүл мэнд",
        "Дүрслэх урлаг",
        "Дизайн зураг зүй, технологи",
    },
}


def validate_teacher_evaluation_access(user: Any, evaluation: Any) -> None:
    unit = str((getattr(user, "user_metadata", None) or {}).get("unit") or "").strip().upper()
    if unit == "БАЗАН":
        if not is_supported_curriculum_subject(evaluation.grade, evaluation.subject):
            raise HTTPException(status_code=422, detail="Бага ангийн үнэлгээнд зөв хичээл, анги сонгоно уу.")
        homeroom_classes = get_portal_collection(str(user.id), "teaching_classes") or []
        is_homeroom = any(
            item.get("homeroom")
            and item.get("grade") == evaluation.grade
            and str(item.get("section") or "").strip().upper() == evaluation.section.strip().upper()
            for item in homeroom_classes
        )
        if not is_homeroom:
            raise HTTPException(status_code=422, detail="Зөвхөн даасан ангидаа үнэлгээ оруулна.")
        return

    allowed_subjects = _SECONDARY_SUBJECTS_BY_UNIT.get(unit)
    if allowed_subjects is None:
        raise HTTPException(status_code=403, detail="Багшийн нэгж тохируулагдаагүй байна.")
    if not 6 <= evaluation.grade <= 12 or not any(
        normalize_subject(subject) == normalize_subject(evaluation.subject)
        for subject in allowed_subjects
    ):
        raise HTTPException(status_code=422, detail="Сонгосон анги, хичээл таны ЗАН-д тохирохгүй байна.")
    validate_teacher_schedule_assignment(
        str(user.id),
        evaluation.evaluation_date,
        evaluation.grade,
        evaluation.section,
        evaluation.subject,
    )
