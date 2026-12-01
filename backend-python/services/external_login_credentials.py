import os
from typing import Any, Literal

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from schemas.teachers import TeacherCreate
from services import teacher_portal_storage_common as storage
from services.mock_school_data import get_mock_teacher_by_id, mock_data_enabled


ENCRYPTION_KEY_ENV = "EXTERNAL_CREDENTIALS_ENCRYPTION_KEY"
ExternalLoginProvider = Literal["gmail", "mozaik", "nuudel", "medle", "moes"]


def _cipher() -> Fernet:
    key = os.getenv(ENCRYPTION_KEY_ENV, "").strip()
    if not key:
        raise HTTPException(
            status_code=503,
            detail="Гадаад системийн нууц үгийн encryption key тохируулаагүй байна.",
        )
    try:
        return Fernet(key.encode("ascii"))
    except (ValueError, UnicodeEncodeError) as error:
        raise HTTPException(
            status_code=503,
            detail="Гадаад системийн нууц үгийн encryption key буруу байна.",
        ) from error


def encrypt_teacher_external_passwords(teacher: TeacherCreate) -> dict[str, str | None]:
    passwords = {
        "shared_login_pass": teacher.password,
        "esis_pass": teacher.esis_pass,
        "medle_pass": teacher.medle_pass,
        "moes_pass": teacher.moes_pass,
    }
    if not any(passwords.values()):
        return {
            "shared_login_pass": None,
            "esis_pass": None,
            "medle_pass": None,
            "moes_pass": None,
            "esis_id": teacher.esis_id,
            "medle_id": teacher.medle_id,
            "moes_id": teacher.moes_id,
        }

    cipher = _cipher()
    encrypted = {
        field: cipher.encrypt(value.encode("utf-8")).decode("ascii") if value else None
        for field, value in passwords.items()
    }
    return {
        **encrypted,
        "esis_id": teacher.esis_id,
        "medle_id": teacher.medle_id,
        "moes_id": teacher.moes_id,
    }


def decrypt_password(value: str | None, cipher: Fernet | None = None) -> str:
    if not value:
        return ""
    if cipher is None:
        cipher = _cipher()
    try:
        return cipher.decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeEncodeError, UnicodeDecodeError) as error:
        raise HTTPException(
            status_code=503,
            detail="Гадаад системийн нууц үгийг тайлж чадсангүй. Encryption key-гээ шалгана уу.",
        ) from error


def get_my_external_login_credentials(user: Any, provider: ExternalLoginProvider) -> dict[str, str]:
    email = str(getattr(user, "email", "") or "")
    provider_fields = {
        "gmail": ("shared_login_pass", None),
        "mozaik": ("shared_login_pass", None),
        "nuudel": ("esis_pass", "esis_id"),
        "medle": ("medle_pass", "medle_id"),
        "moes": ("moes_pass", "moes_id"),
    }
    password_field, username_field = provider_fields[provider]
    if mock_data_enabled():
        teacher = get_mock_teacher_by_id(str(user.id)) or {}
        profile: dict[str, Any] = teacher
    else:
        selected_fields = [password_field]
        if username_field:
            selected_fields.append(username_field)
        rows = storage._rows(storage._execute(
            storage._client().table("teacher_profiles")
            .select(",".join(selected_fields))
            .eq("user_id", str(user.id)),
            "Гадаад системийн нэвтрэх мэдээллийг Supabase-ээс уншиж чадсангүй.",
        ))
        profile = rows[0] if rows else {}

    username = email if username_field is None else str(profile.get(username_field) or "")
    return {
        "username": username,
        "password": decrypt_password(profile.get(password_field)),
    }
