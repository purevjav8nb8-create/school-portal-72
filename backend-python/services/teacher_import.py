from typing import Any
from concurrent.futures import ThreadPoolExecutor, as_completed

import pandas as pd
from fastapi import HTTPException, UploadFile

from schemas.teachers import TeacherCreate
from services.manager_access import require_manager_unit
from services.teacher_accounts import create_teacher_account


REQUIRED_COLUMNS = {"first_name", "last_name", "email", "unit", "subject"}
COLUMN_ALIASES = {
    "first_name": ("first name", "given name", "нэр"),
    "last_name": ("last name", "family name", "овог"),
    "email": ("moes", "moes email", "moes address", "moes хаяг"),
    "password": ("pass", "moes pass", "moes password", "moes нууц үг"),
    "esis_id": ("esis id", "их нүүдэл id"),
    "esis_pass": ("esis pass", "их нүүдэл pass", "их нүүдэл нууц үг"),
    "medle_id": ("medle id", "medle office id"),
    "medle_pass": ("medle pass", "medle office pass", "medle office нууц үг"),
    "moes_id": ("moes id", "moes user", "moes username", "moes хэрэглэгчийн нэр"),
    "moes_pass": ("moes pass", "moes password", "moes нууц үг"),
    "unit": ("нэгж",),
    "subject": ("мэргэжил", "заах хичээл"),
}
OPTIONAL_COLUMNS = ("password", "esis_id", "esis_pass", "medle_id", "medle_pass", "moes_id", "moes_pass")
IMPORT_BATCH_SIZE = 25
IMPORT_MAX_WORKERS = 8


def _normalize_columns(frame: pd.DataFrame) -> pd.DataFrame:
    frame.columns = [" ".join(str(column).strip().lower().replace("_", " ").split()) for column in frame.columns]
    for canonical, aliases in COLUMN_ALIASES.items():
        if canonical in frame.columns:
            continue
        source = next((alias for alias in aliases if alias in frame.columns), None)
        if source:
            frame = frame.rename(columns={source: canonical})
    return frame


def preview_teacher_import_file(file: UploadFile) -> dict[str, Any]:
    suffix = (file.filename or "").lower().rsplit(".", 1)[-1]
    if suffix != "xlsx":
        raise HTTPException(status_code=415, detail="Урьдчилан харахдаа XLSX файл сонгоно уу.")
    try:
        frame = pd.read_excel(file.file)
    except Exception as error:
        raise HTTPException(status_code=400, detail="XLSX файлыг уншиж чадсангүй.") from error

    frame = _normalize_columns(frame)
    if not REQUIRED_COLUMNS.issubset(frame.columns):
        missing = ", ".join(sorted(REQUIRED_COLUMNS - set(frame.columns)))
        raise HTTPException(status_code=422, detail=f"Дутуу багана: {missing}")

    preview_fields = ("first_name", "last_name", "email", "unit", "subject")
    rows = []
    for row in frame.head(10).to_dict(orient="records"):
        rows.append({
            field: "" if pd.isna(row.get(field)) else str(row.get(field)).strip()
            for field in preview_fields
        })
    return {"total_rows": len(frame), "rows": rows}


def import_teacher_file(file: UploadFile, manager: Any = None) -> dict[str, list[dict[str, Any]]]:
    suffix = (file.filename or "").lower().rsplit(".", 1)[-1]
    try:
        if suffix == "xlsx":
            frame = pd.read_excel(file.file)
        elif suffix == "csv":
            frame = pd.read_csv(file.file, encoding="utf-8-sig")
        else:
            raise HTTPException(status_code=415, detail="CSV эсвэл XLSX файл сонгоно уу.")
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=400, detail="Файлыг уншиж чадсангүй.") from error

    frame = _normalize_columns(frame)
    if not REQUIRED_COLUMNS.issubset(frame.columns):
        missing = ", ".join(sorted(REQUIRED_COLUMNS - set(frame.columns)))
        raise HTTPException(status_code=422, detail=f"Дутуу багана: {missing}")

    rows = [
        (row_number, row)
        for row_number, row in enumerate(frame.to_dict(orient="records"), start=2)
    ]

    def process_row(row_number: int, row: dict[str, Any]) -> tuple[str, dict[str, Any] | None, dict[str, Any] | None]:
        try:
            values = {
                key: "" if pd.isna(row.get(key)) else str(row.get(key)).strip()
                for key in REQUIRED_COLUMNS
            }
            for key in OPTIONAL_COLUMNS:
                value = row.get(key)
                if value is not None and not pd.isna(value) and str(value).strip():
                    values[key] = str(value).strip()
            require_manager_unit(manager, values["unit"])
            return "created", create_teacher_account(TeacherCreate(**values)), None
        except Exception as error:
            detail = error.detail if isinstance(error, HTTPException) else "Мөрийн мэдээлэл хүчинтэй биш."
            return "failed", None, {"row": row_number, "detail": detail}

    created: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []
    for batch_start in range(0, len(rows), IMPORT_BATCH_SIZE):
        batch = rows[batch_start:batch_start + IMPORT_BATCH_SIZE]
        workers = min(IMPORT_MAX_WORKERS, len(batch))
        if not workers:
            break
        with ThreadPoolExecutor(max_workers=workers) as executor:
            futures = {
                executor.submit(process_row, row_number, row): row_number
                for row_number, row in batch
            }
            results: dict[int, tuple[str, dict[str, Any] | None, dict[str, Any] | None]] = {}
            for future in as_completed(futures):
                row_number = futures[future]
                results[row_number] = future.result()
        for row_number, _ in batch:
            outcome, created_item, failed_item = results[row_number]
            if outcome == "created" and created_item is not None:
                created.append(created_item)
            elif failed_item is not None:
                failed.append(failed_item)
    return {"created": created, "failed": failed}
