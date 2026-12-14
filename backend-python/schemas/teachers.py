from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, ValidationInfo, field_validator, model_validator
from schemas.teacher_records import AnnouncementAttachment
from schemas.teacher_schedule import (
    AcademicTerm,
    AcademicYearUpdate,
    HomeroomClass,
    HomeroomClassesUpdate,
    SubstituteHoursEntry,
    SubstituteHoursUpdate,
    TeachingClass,
    TeachingClassesUpdate,
    VALID_ATTENDANCE,
    VALID_UNITS,
)

TRAINING_TYPES = {"Үндсэн", "Төрөлжсөн", "Сонголтот", "Ажлын байран дээрх сургалт", "Бусад"}

class TeacherCreate(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    email: str = Field(min_length=3)
    unit: str
    subject: str = Field(min_length=1)
    password: str | None = Field(default=None, min_length=8)
    esis_id: str | None = None
    esis_pass: str | None = None
    medle_id: str | None = None
    medle_pass: str | None = None
    moes_id: str | None = None
    moes_pass: str | None = None

    @field_validator("first_name", "last_name", "email", "subject")
    @classmethod
    def reject_blank_values(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Энэ талбар хоосон байж болохгүй.")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if len(value) < 8:
            raise ValueError("Нууц үг дор хаяж 8 тэмдэгт байна.")
        return value

    @field_validator("esis_id", "medle_id", "moes_id")
    @classmethod
    def normalize_external_login_ids(cls, value: str | None) -> str | None:
        normalized = value.strip() if value else ""
        return normalized or None

    @field_validator("esis_pass", "medle_pass", "moes_pass")
    @classmethod
    def normalize_external_login_passwords(cls, value: str | None) -> str | None:
        return value if value and value.strip() else None


class TeacherUpdate(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    unit: str
    subject: str = Field(min_length=1)

    @field_validator("first_name", "last_name", "subject")
    @classmethod
    def reject_blank_update_values(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Энэ талбар хоосон байж болохгүй.")
        return value


class ManagerCreate(BaseModel):
    first_name: str = Field(min_length=1)
    last_name: str = Field(min_length=1)
    email: str = Field(min_length=3)
    password: str = Field(min_length=6)
    manager_bands: list[str] = Field(min_length=1)
    manager_unit: str | None = None

    @field_validator("manager_bands")
    @classmethod
    def validate_manager_bands(cls, value: list[str]) -> list[str]:
        allowed = {"primary", "middle", "high"}
        if len(set(value)) != len(value) or any(band not in allowed for band in value):
            raise ValueError("Менежерийн хариуцах анги буруу байна.")
        return value

    @field_validator("manager_unit")
    @classmethod
    def validate_manager_unit(cls, value: str | None) -> str | None:
        if value is not None and value not in {"БУЗАН", "НУЗАН"}:
            raise ValueError("Менежерийн хариуцах ЗАН буруу байна.")
        return value

    @model_validator(mode="after")
    def require_manager_unit_for_secondary_grades(self):
        needs_unit = any(band in {"middle", "high"} for band in self.manager_bands)
        if needs_unit != (self.manager_unit is not None):
            raise ValueError("Дунд, ахлах ангийн менежерт БУЗАН эсвэл НУЗАН-ы аль нэгийг сонгоно уу.")
        return self

    @field_validator("first_name", "last_name", "email")
    @classmethod
    def reject_blank_manager_values(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Энэ талбар хоосон байж болохгүй.")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 6:
            raise ValueError("Менежерийн нууц үг дор хаяж 6 тэмдэгт байна.")
        return value


class ManagerUnitUpdate(BaseModel):
    manager_unit: Literal["БУЗАН", "НУЗАН"]


class PasswordUpdate(BaseModel):
    password: str = Field(min_length=8)


class TrainingCreate(BaseModel):
    name: str = Field(min_length=1)
    startDate: date
    endDate: date
    trainingType: str = Field(default="Бусад", min_length=1)
    certificateUrl: str = Field(min_length=1)
    imageUrl: str | None = None
    attachments: list[AnnouncementAttachment] = Field(default_factory=list, max_length=10)

    @field_validator("name", "certificateUrl", "trainingType")
    @classmethod
    def reject_blank_values(cls, value: str, info: ValidationInfo) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Энэ талбар хоосон байж болохгүй.")
        if info.field_name == "trainingType" and value not in TRAINING_TYPES:
            raise ValueError("Сургалтын төрөл буруу байна.")
        return value


class AttendanceUpdate(BaseModel):
    date: date
    status: str


class PublicHolidayCreate(BaseModel):
    holiday_date: date
    name: str = Field(default="Бүх нийтийн амралт", min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def reject_blank_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Амралтын өдрийн нэр хоосон байж болохгүй.")
        return value
