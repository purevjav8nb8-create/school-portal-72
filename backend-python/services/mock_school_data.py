from datetime import datetime, timezone
import json
import os
from pathlib import Path
from typing import Any


DEFAULT_DATA_PATH = Path(__file__).resolve().parents[1] / "seed" / "mock_school_data.json"


def mock_data_enabled() -> bool:
    enabled = os.getenv("USE_MOCK_DATA", "false").strip().lower() in {"1", "true", "yes"}
    environment = os.getenv("ENVIRONMENT", "").strip().lower()
    if enabled and environment in {"prod", "production"}:
        raise RuntimeError("USE_MOCK_DATA-г production орчинд идэвхжүүлэх боломжгүй.")
    if enabled and environment not in {"dev", "development", "test", "testing"}:
        raise RuntimeError("USE_MOCK_DATA-г зөвхөн development эсвэл test орчинд идэвхжүүлнэ.")
    return enabled


def validate_mock_configuration() -> None:
    mock_data_enabled()


def load_mock_school_data() -> dict[str, Any]:
    path = Path(os.getenv("MOCK_DATA_FILE", str(DEFAULT_DATA_PATH)))
    try:
        with path.open(encoding="utf-8") as file:
            data = json.load(file)
    except (OSError, json.JSONDecodeError) as error:
        raise RuntimeError(f"Туршилтын өгөгдлийн файл уншигдсангүй: {path}") from error
    if not isinstance(data, dict) or not isinstance(data.get("teachers"), list):
        raise RuntimeError("Туршилтын өгөгдлийн формат буруу байна.")
    return data


def get_mock_teacher_by_email(email: str) -> dict[str, Any] | None:
    normalized_email = email.strip().lower()
    return next(
        (
            teacher
            for teacher in load_mock_school_data()["teachers"]
            if teacher.get("email", "").lower() == normalized_email
        ),
        None,
    )


def get_mock_teacher_by_id(auth_id: str) -> dict[str, Any] | None:
    return next(
        (
            teacher
            for teacher in load_mock_school_data()["teachers"]
            if teacher.get("auth_id") == auth_id
        ),
        None,
    )


def update_mock_teacher_attendance(auth_id: str, record: dict[str, str]) -> dict[str, str]:
    data = load_mock_school_data()
    for teacher in data["teachers"]:
        if teacher.get("auth_id") == auth_id:
            records = [item for item in teacher.get("attendance", []) if item.get("date") != record["date"]]
            records.append(record)
            teacher["attendance"] = sorted(records, key=lambda item: item.get("date", ""))
            path = Path(os.getenv("MOCK_DATA_FILE", str(DEFAULT_DATA_PATH)))
            with path.open("w", encoding="utf-8") as file:
                json.dump(data, file, ensure_ascii=False, indent=2)
            return record
    raise KeyError(auth_id)


def update_mock_teacher_classes(auth_id: str, classes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    data = load_mock_school_data()
    for teacher in data["teachers"]:
        if teacher.get("auth_id") == auth_id:
            current_classes = teacher.get("teaching_classes", [])
            non_homeroom_classes = [
                item for item in current_classes
                if not item.get("homeroom")
            ]
            teacher["teaching_classes"] = [*non_homeroom_classes, *classes]
            teacher["teaching_classes_updated_at"] = datetime.now(timezone.utc).isoformat()
            path = Path(os.getenv("MOCK_DATA_FILE", str(DEFAULT_DATA_PATH)))
            with path.open("w", encoding="utf-8") as file:
                json.dump(data, file, ensure_ascii=False, indent=2)
            return classes
    raise KeyError(auth_id)


def update_mock_teacher_portal(auth_id: str, updates: dict[str, Any]) -> dict[str, Any]:
    data = load_mock_school_data()
    for teacher in data["teachers"]:
        if teacher.get("auth_id") == auth_id:
            for key, value in updates.items():
                teacher[key] = value
            path = Path(os.getenv("MOCK_DATA_FILE", str(DEFAULT_DATA_PATH)))
            with path.open("w", encoding="utf-8") as file:
                json.dump(data, file, ensure_ascii=False, indent=2)
            return teacher
    raise KeyError(auth_id)


def get_mock_learning_objectives() -> list[dict[str, Any]]:
    return load_mock_school_data().get("learning_objectives", [])


def save_mock_learning_objectives(objectives: list[dict[str, Any]]) -> None:
    data = load_mock_school_data()
    data["learning_objectives"] = objectives
    path = Path(os.getenv("MOCK_DATA_FILE", str(DEFAULT_DATA_PATH)))
    with path.open("w", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, indent=2)
