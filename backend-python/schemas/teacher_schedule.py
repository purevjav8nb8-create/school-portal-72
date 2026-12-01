from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field, model_validator, field_validator


class TeachingClass(BaseModel):
    grade: int = Field(ge=1, le=12)
    section: str = Field(min_length=1, max_length=1)
    weekly_hours: int = Field(ge=0)
    homeroom: bool = False

    @model_validator(mode="after")
    def validate_zero_hours(self):
        if self.weekly_hours == 0 and not self.homeroom:
            raise ValueError("0 цагтай анги зөвхөн АУБ анги байж болно.")
        return self


class TeachingClassesUpdate(BaseModel):
    classes: list[TeachingClass]


class HomeroomClass(BaseModel):
    grade: int = Field(ge=1, le=12)
    section: str = Field(min_length=1, max_length=1)


class HomeroomClassesUpdate(BaseModel):
    classes: list[HomeroomClass] = Field(max_length=5)

    @model_validator(mode="after")
    def reject_duplicate_classes(self):
        keys = [(item.grade, item.section) for item in self.classes]
        if len(keys) != len(set(keys)):
            raise ValueError("Даасан анги давхардаж болохгүй.")
        return self


class AcademicTerm(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    name: str = Field(min_length=1, max_length=120)
    start_date: date
    end_date: date
    grades: list[int] = Field(default_factory=list, max_length=12)
    modality: Literal["in_person", "online"] = "in_person"

    @field_validator("name")
    @classmethod
    def reject_blank_term_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Улирлын нэр хоосон байж болохгүй.")
        return value

    @field_validator("grades")
    @classmethod
    def validate_term_grades(cls, value: list[int]) -> list[int]:
        if any(grade < 1 or grade > 12 for grade in value):
            raise ValueError("Анги 1-12-ын хооронд байна.")
        if len(value) != len(set(value)):
            raise ValueError("Улирлын анги давхардаж болохгүй.")
        return sorted(value)

    @model_validator(mode="after")
    def validate_term_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Улирлын дуусах өдөр эхлэх өдрөөс өмнө байж болохгүй.")
        return self


class AcademicYearUpdate(BaseModel):
    academic_year: str = Field(pattern=r"^\d{4}-\d{4}$")
    start_date: date
    end_date: date
    terms: list[AcademicTerm] = Field(min_length=1, max_length=24)

    @field_validator("academic_year")
    @classmethod
    def validate_academic_year_range(cls, value: str) -> str:
        start, end = (int(part) for part in value.split("-"))
        if end != start + 1:
            raise ValueError("Хичээлийн жил дараалсан хоёр он байна.")
        return value

    @model_validator(mode="after")
    def validate_year_structure(self):
        start_year, end_year = (int(part) for part in self.academic_year.split("-"))
        if self.start_date.year != start_year or self.end_date.year != end_year:
            raise ValueError("Хичээлийн жилийн огноо сонгосон онтой таарах ёстой.")
        if self.end_date < self.start_date:
            raise ValueError("Хичээлийн жил дуусах өдөр эхлэх өдрөөс өмнө байж болохгүй.")
        term_ids = [term.id for term in self.terms]
        if len(term_ids) != len(set(term_ids)):
            raise ValueError("Улирлын дугаар давхардаж болохгүй.")
        for term in self.terms:
            if term.start_date < self.start_date or term.end_date > self.end_date:
                raise ValueError("Улирлын огноо хичээлийн жилийн хүрээнээс хэтэрч болохгүй.")
        for index, term in enumerate(self.terms):
            for other in self.terms[index + 1:]:
                overlapping_grades = not term.grades or not other.grades or bool(set(term.grades) & set(other.grades))
                dates_overlap = term.start_date <= other.end_date and other.start_date <= term.end_date
                if overlapping_grades and dates_overlap:
                    raise ValueError(f"{term.name} болон {other.name} улирлын огноо давхцаж байна.")
        return self


class SubstituteHoursEntry(BaseModel):
    teacher_id: UUID
    hours: Decimal = Field(ge=0, le=400)


class SubstituteHoursUpdate(BaseModel):
    entries: list[SubstituteHoursEntry] = Field(max_length=1000)

    @model_validator(mode="after")
    def reject_duplicate_teachers(self):
        teacher_ids = [item.teacher_id for item in self.entries]
        if len(teacher_ids) != len(set(teacher_ids)):
            raise ValueError("Нэг багшийг орлон заасан цагт давхар оруулж болохгүй.")
        return self


VALID_UNITS = {"БАЗАН", "БУЗАН", "НУЗАН"}
VALID_ATTENDANCE = {"Ирсэн", "Хоцорсон", "Чөлөөтэй", "Өвчтэй", "Тасалсан"}
