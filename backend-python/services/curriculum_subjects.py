import unicodedata


_SUBJECTS_BY_BAND = {
    "primary": {
        "Монгол хэл",
        "Иргэний ёс зүйн боловсрол",
        "Математик",
        "Хүн ба байгаль",
        "Хүн ба нийгэм",
        "Дүрслэх урлаг технологи",
        "Хөгжим",
        "Биеийн тамир",
        "Эрүүл мэнд",
        "Англи хэл",
    },
    "middle": {
        "Монгол хэл",
        "Үндэсний бичиг",
        "Уран зохиол",
        "Математик",
        "Мэдээллийн технологи",
        "Биологи",
        "Физик",
        "Хими",
        "Монголын түүх",
        "Нийгэм судлал",
        "Иргэний ёс зүйн боловсрол",
        "Газар зүй",
        "Англи хэл",
        "Орос хэл",
        "Биеийн тамир",
        "Эрүүл мэнд",
        "Дүрслэх урлаг",
        "Дизайн зураг зүй, технологи",
    },
    "high": {
        "Монгол хэл",
        "Үндэсний бичиг",
        "Уран зохиол",
        "Математик",
        "Мэдээллийн технологи",
        "Биологи",
        "Физик",
        "Хими",
        "Монголын түүх",
        "Нийгэм судлал",
        "Иргэний ёс зүйн боловсрол",
        "Газар зүй",
        "Англи хэл",
        "Орос хэл",
        "Биеийн тамир",
        "Эрүүл мэнд",
        "Дизайн зураг зүй, технологи",
    },
}


def _normalize_subject(subject: str) -> str:
    return " ".join(unicodedata.normalize("NFC", subject).split()).casefold()


def is_supported_curriculum_subject(grade: int, subject: str) -> bool:
    band = "primary" if 1 <= grade <= 5 else "middle" if 6 <= grade <= 9 else "high" if 10 <= grade <= 12 else None
    if band is None:
        return False
    normalized_subject = _normalize_subject(subject)
    return any(_normalize_subject(allowed) == normalized_subject for allowed in _SUBJECTS_BY_BAND[band])
