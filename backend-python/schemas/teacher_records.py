from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator
from schemas.survey_records import SurveyCreate, SurveyQuestion, SurveyResponseCreate, SurveySubmissionCreate
from schemas.teacher_awards import AwardCreate, ProfessionalDegreeCreate

__all__ = [
    "ActivityCategory",
    "ActivityCreate",
    "ActivityReview",
    "AnnouncementAttachment",
    "AnnouncementCreate",
    "AwardCreate",
    "EvaluationCreate",
    "GeminiAPIKeyUpdate",
    "LearningObjectiveSubmit",
    "ProfessionalDegreeCreate",
    "ProgramPlanReview",
    "ProgramPlanReturn",
    "ProgramPlanApprovalAssets",
    "ProgramPlanSubmit",
    "SurveyCreate",
    "SurveyQuestion",
    "SurveyResponseCreate",
    "SurveySubmissionCreate",
]

ActivityCategory = Literal[
    "Хичээлд суусан",
    "Сургалт, семинар",
    "Хурал, зөвлөгөөн",
]

class AnnouncementAttachment(BaseModel):
    name: str = Field(min_length=1)
    url: str = Field(min_length=1)
    file_type: Literal["image", "document"]

    @field_validator("name", "url")
    @classmethod
    def reject_blank_attachment_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Хавсралтын мэдээлэл дутуу байна.")
        return value

class ActivityCreate(BaseModel):
    category: ActivityCategory
    title: str = ""
    date: date
    note: str = ""
    images: list[str] = Field(default_factory=list)
    attachments: list[AnnouncementAttachment] = Field(default_factory=list)
    grade: int | None = Field(default=None, ge=1, le=12)
    section: str | None = None
    subject: str | None = None

    @field_validator("title", "section", "subject")
    @classmethod
    def trim_optional_fields(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("note")
    @classmethod
    def trim_note(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def validate_lesson_class(self):
        if self.category == "Хичээлд суусан":
            if not self.grade or not self.section or not self.subject:
                raise ValueError("Хичээлийн анги, бүлэг, хичээлийг сонгоно уу.")
            if not self.title:
                self.title = self.subject
        elif not self.title:
            raise ValueError("Гарчиг хоосон байж болохгүй.")
        return self

class ProgramPlanDocument(BaseModel):
    documentUrl: str = Field(min_length=1)
    documentName: str = Field(min_length=1)

    @field_validator("documentUrl", "documentName")
    @classmethod
    def trim_required_document_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("PDF файлын мэдээлэл дутуу байна.")
        return value

    @field_validator("documentName")
    @classmethod
    def require_pdf_document(cls, value: str) -> str:
        if not value.lower().endswith(".pdf"):
            raise ValueError("Зөвхөн PDF файл оруулна уу.")
        return value


class ProgramPlanSubmit(BaseModel):
    documentUrl: str | None = None
    documentName: str = ""
    documents: list[ProgramPlanDocument] = Field(default_factory=list)
    record_type: Literal["plan", "curriculum"] = "plan"
    curriculum_type: Literal["unit", "lesson"] | None = None
    curriculum_name: str = ""
    unit_plan_id: str | None = None
    grade: int = Field(ge=1, le=12)
    section: str = ""
    subject: str = Field(min_length=1)
    note: str = ""

    @field_validator("documentUrl")
    @classmethod
    def trim_document_url(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("documentName")
    @classmethod
    def trim_document_name(cls, value: str) -> str:
        value = value.strip()
        if value and not value.lower().endswith(".pdf"):
            raise ValueError("Зөвхөн PDF файл оруулна уу.")
        return value

    @field_validator("section")
    @classmethod
    def trim_section(cls, value: str) -> str:
        return value.strip()

    @field_validator("curriculum_name")
    @classmethod
    def trim_curriculum_name(cls, value: str) -> str:
        return value.strip()

    @field_validator("unit_plan_id")
    @classmethod
    def trim_unit_plan_id(cls, value: str | None) -> str | None:
        value = value.strip() if value is not None else None
        return value or None

    @field_validator("subject")
    @classmethod
    def trim_required_subject(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Хичээл сонгоно уу.")
        return value

    @field_validator("note")
    @classmethod
    def trim_note(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def validate_program_documents(self):
        if not self.documents and self.documentUrl:
            if not self.documentName:
                raise ValueError("PDF файлын нэр шаардлагатай.")
            self.documents = [
                ProgramPlanDocument(documentUrl=self.documentUrl, documentName=self.documentName)
            ]
        if not self.documents:
            raise ValueError("PDF файл хавсаргана уу.")
        if len(self.documents) != 1:
            raise ValueError("Төлөвлөгөө, нэгж эсвэл ээлжит хөтөлбөрт нэг PDF файл хавсаргана.")
        if len({item.documentUrl for item in self.documents}) != len(self.documents):
            raise ValueError("Ижил PDF файлыг давхар хавсаргаж болохгүй.")
        if self.record_type == "plan":
            if len(self.documents) != 1:
                raise ValueError("Төлөвлөгөөнд яг нэг PDF файл хавсаргана.")
            if self.curriculum_type is not None or self.curriculum_name or self.unit_plan_id:
                raise ValueError("Төлөвлөгөөнд хөтөлбөрийн мэдээлэл оруулахгүй.")
        else:
            if self.curriculum_type is None:
                raise ValueError("Нэгж эсвэл ээлжит хөтөлбөрийн төрлийг сонгоно уу.")
            if not self.curriculum_name:
                raise ValueError("Нэгж эсвэл ээлжит хөтөлбөрийн нэр оруулна уу.")
            if self.curriculum_type == "lesson" and not self.unit_plan_id:
                raise ValueError("Ээлжит хөтөлбөрт нэгж сонгоно уу.")
        self.documentUrl = self.documents[0].documentUrl
        self.documentName = self.documents[0].documentName
        return self


class LearningObjectiveSubmit(BaseModel):
    grade: int = Field(ge=1, le=12)
    subject: str = Field(min_length=1)
    document_url: str = Field(min_length=1)
    document_name: str = Field(min_length=1)

    @field_validator("subject", "document_url", "document_name")
    @classmethod
    def trim_required_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Шаардлагатай мэдээлэл дутуу байна.")
        return value


class GeminiAPIKeyUpdate(BaseModel):
    api_key: str = Field(min_length=16, max_length=512)
    unpaid_terms_acknowledged: bool

    @field_validator("api_key")
    @classmethod
    def normalize_api_key(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Gemini API key оруулна уу.")
        return value

    @model_validator(mode="after")
    def require_terms_acknowledgement(self):
        if not self.unpaid_terms_acknowledged:
            raise ValueError("Gemini-ийн үнэгүй үйлчилгээний өгөгдөл ашиглах нөхцөлийг зөвшөөрнө үү.")
        return self


class ProgramPlanReview(BaseModel):
    approved: bool
    signed_document_url: str | None = None
    signed_document_urls: list[str] = Field(default_factory=list)

    @field_validator("signed_document_url", mode="before")
    @classmethod
    def trim_signed_document_url(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value

    @field_validator("signed_document_urls")
    @classmethod
    def trim_signed_document_urls(cls, value: list[str]) -> list[str]:
        urls = [url.strip() for url in value]
        if any(not url for url in urls):
            raise ValueError("Гарын үсэгтэй PDF файлын холбоос дутуу байна.")
        return urls


class ProgramPlanReturn(BaseModel):
    reason: str = Field(min_length=1, max_length=2000)

    @field_validator("reason")
    @classmethod
    def require_nonblank_reason(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Буцаах шалтгаанаа бичнэ үү.")
        return value


class ProgramPlanApprovalAssets(BaseModel):
    signature_url: str = Field(min_length=1)
    stamp_url: str = Field(min_length=1)
    composite_url: str | None = None

    @field_validator("signature_url", "stamp_url", "composite_url")
    @classmethod
    def require_nonblank_asset_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Гарын үсэг, тамганы зураг шаардлагатай.")
        return value

class EvaluationCreate(BaseModel):
    grade: int = Field(ge=1, le=12)
    section: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    level: Literal["VIII", "VII", "VI", "V", "IV", "III", "II", "I"]
    students_count: int = Field(ge=1)
    average_score: float = Field(ge=0, le=100)
    evaluation_date: date

    @field_validator("section", "subject")
    @classmethod
    def require_nonblank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Анги, хичээл хоосон байж болохгүй.")
        return value

class ActivityReview(BaseModel):
    status: Literal["approved", "rejected"]
    admin_note: str = ""

    @field_validator("admin_note")
    @classmethod
    def trim_note(cls, value: str) -> str:
        return value.strip()

class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=1)
    body: str = Field(min_length=1)
    attachments: list[AnnouncementAttachment] = Field(default_factory=list)
    target_units: list[Literal["БАЗАН", "БУЗАН", "НУЗАН"]] = Field(default_factory=list)
    kind: Literal["Мэдээлэл", "Зар"] = "Зар"
    info_type: Literal["Амжилт", "Оролцоо", "Олимпиад", "Уралдаан, тэмцээн"] | None = None

    @field_validator("title", "body")
    @classmethod
    def trim_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Энэ талбар хоосон байж болохгүй.")
        return value
