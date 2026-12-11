from typing import Any

from database import supabase
from services import teacher_portal_storage_common as _common
from services import teacher_portal_storage_profiles as _profiles
from services import teacher_portal_storage_reads as _reads
from services import teacher_portal_storage_school as _school
from services import teacher_portal_storage_writes as _writes
from services.mock_school_data import (
    get_mock_teacher_by_id,
    mock_data_enabled,
    update_mock_teacher_portal,
)

_PORTAL_TABLES = _common._PORTAL_TABLES
_PORTAL_COLLECTIONS = _common._PORTAL_COLLECTIONS


def _sync_dependencies() -> None:
    _common.supabase = supabase
    _common.get_mock_teacher_by_id = get_mock_teacher_by_id
    _common.mock_data_enabled = mock_data_enabled
    _common.update_mock_teacher_portal = update_mock_teacher_portal


def list_teacher_profiles(
    include_external_login_ids: bool = False,
    units: set[str] | None = None,
) -> list[dict[str, Any]]:
    _sync_dependencies()
    return _profiles.list_teacher_profiles(include_external_login_ids, units)


def save_teacher_profile(
    user,
    external_credentials: dict[str, str | None] | None = None,
    profile_metadata: dict[str, Any] | None = None,
) -> None:
    _sync_dependencies()
    return _profiles.upsert_teacher_profile(user, external_credentials, profile_metadata)


def get_portal_collection(user_id: str, collection: str) -> Any:
    _sync_dependencies()
    return _reads.get_portal_collection(user_id, collection)


def get_teacher_portal_data(user) -> dict[str, Any]:
    _sync_dependencies()
    return _reads.get_teacher_portal_data(user)


def list_teacher_portal_data_by_id(
    collections: tuple[str, ...] | None = None,
    teacher_ids: set[str] | None = None,
) -> dict[str, dict[str, Any]]:
    _sync_dependencies()
    return _reads.list_teacher_portal_data_by_id(collections, teacher_ids)


def replace_portal_collection(
    user,
    collection: str,
    values: Any,
    updated_at: str | None = None,
) -> None:
    _sync_dependencies()
    return _writes.replace_portal_collection(user, collection, values, updated_at)


def replace_teacher_homeroom_classes(
    user,
    values: list[dict[str, Any]],
) -> None:
    _sync_dependencies()
    return _writes.replace_teacher_homeroom_classes(user, values)


def upsert_portal_record(user, collection: str, value: dict[str, Any]) -> dict[str, Any]:
    _sync_dependencies()
    return _writes.upsert_portal_record(user, collection, value)


def delete_portal_record(user, collection: str, record_id: str) -> None:
    _sync_dependencies()
    return _writes.delete_portal_record(user, collection, record_id)


def delete_program_plan(user, plan_id: str) -> None:
    _sync_dependencies()
    return _writes.delete_program_plan(user, plan_id)


def save_teacher_portal_data(user, portal_data: dict[str, Any]):
    _sync_dependencies()
    return _writes.save_teacher_portal_data(user, portal_data)


def list_portal_records(collection: str, teacher_ids: set[str] | None = None) -> list[dict[str, Any]]:
    _sync_dependencies()
    return _reads.list_portal_records(collection, teacher_ids)


def list_school_announcements() -> list[dict[str, Any]]:
    _sync_dependencies()
    return _school.list_school_announcements()


def save_school_announcement(user, announcement: dict[str, Any]) -> None:
    _sync_dependencies()
    return _school.save_school_announcement(user, announcement)


def list_school_surveys() -> list[dict[str, Any]]:
    _sync_dependencies()
    return _school.list_school_surveys()


def get_school_survey(survey_id: str) -> dict[str, Any] | None:
    _sync_dependencies()
    return _school.get_school_survey(survey_id)


def save_school_survey(user, survey: dict[str, Any]) -> None:
    _sync_dependencies()
    return _school.save_school_survey(user, survey)


def delete_school_survey(survey_id: str) -> None:
    _sync_dependencies()
    return _school.delete_school_survey(survey_id)


def save_survey_responses(user, responses: list[dict[str, Any]]) -> None:
    _sync_dependencies()
    return _school.save_survey_responses(user, responses)


def list_survey_responses(
    survey_id: str | None = None,
    *,
    survey_ids: set[str] | None = None,
    teacher_id: str | None = None,
) -> list[dict[str, Any]]:
    _sync_dependencies()
    return _school.list_survey_responses(
        survey_id,
        survey_ids=survey_ids,
        teacher_id=teacher_id,
    )
