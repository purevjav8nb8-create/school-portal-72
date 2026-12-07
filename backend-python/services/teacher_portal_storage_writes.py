from datetime import datetime, timezone
import time
from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from services import teacher_portal_storage_common as common


def _delete_rows(table: str, user_id: str, keep_ids: set[str] | None = None) -> None:
    client = common._client()
    rows = common._all_rows(
        client.table(table).select("record_id").eq("teacher_id", user_id),
        "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
    )
    for row in rows:
        record_id = str(row.get("record_id", ""))
        if keep_ids is not None and record_id in keep_ids:
            continue
        common._execute(
            client.table(table).delete().eq("teacher_id", user_id).eq("record_id", record_id),
            "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
        )


def replace_portal_collection(
    user,
    collection: str,
    values: Any,
    updated_at: str | None = None,
) -> None:
    if collection not in common._PORTAL_COLLECTIONS:
        raise ValueError(f"Unknown teacher portal collection: {collection}")
    if common.mock_data_enabled():
        try:
            common.update_mock_teacher_portal(str(user.id), {collection: values})
            return
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.") from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error

    client = common._client()
    user_id = str(user.id)
    if collection == "program_plan":
        query = client.table("teacher_program_plans").delete().eq("teacher_id", user_id)
        if values is not None:
            payload = dict(values)
            plan_id = str(payload.get("id") or uuid4())
            payload["id"] = plan_id
            common._execute(
                client.table("teacher_program_plans").upsert(
                    {
                        "teacher_id": user_id,
                        "plan_id": plan_id,
                        "record_order": 0,
                        "payload": payload,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    },
                    on_conflict="teacher_id,plan_id",
                ),
                "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
            )
            return
        common._execute(query, "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.")
        return
    if collection == "program_plans":
        if not isinstance(values, list):
            raise ValueError("program_plans must be a list")
        rows = []
        for index, value in enumerate(values):
            payload = dict(value)
            plan_id = str(payload.get("id") or uuid4())
            payload["id"] = plan_id
            rows.append({
                "teacher_id": user_id,
                "plan_id": plan_id,
                "record_order": index,
                "payload": payload,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            })
        if rows:
            common._execute(
                client.table("teacher_program_plans").upsert(
                    rows,
                    on_conflict="teacher_id,plan_id",
                ),
                "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
            )
        existing = common._all_rows(
            client.table("teacher_program_plans").select("plan_id").eq("teacher_id", user_id),
            "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
        )
        keep_ids = {row["plan_id"] for row in rows}
        for row in existing:
            plan_id = str(row.get("plan_id", ""))
            if plan_id and plan_id not in keep_ids:
                common._execute(
                    client.table("teacher_program_plans").delete()
                    .eq("teacher_id", user_id).eq("plan_id", plan_id),
                    "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
                )
        return

    if not isinstance(values, list):
        raise ValueError(f"{collection} must be a list")
    if collection == "survey_responses":
        table = "teacher_survey_responses"
        name, _ = common._teacher_details(user)
        rows = []
        for index, value in enumerate(values):
            survey_id = str(value.get("survey_id", ""))
            question_index = int(value.get("question_index", 0))
            rows.append({
                "teacher_id": user_id,
                "survey_id": survey_id,
                "question_index": question_index,
                "record_order": index,
                "payload": value,
                "respondent_name": name,
            })
        existing = common._all_rows(
            client.table(table).select("survey_id,question_index").eq("teacher_id", user_id),
            "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
        )
        if rows:
            common._execute(
                client.table(table).upsert(rows, on_conflict="teacher_id,survey_id,question_index"),
                "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
            )
        keep_keys = {(str(row["survey_id"]), int(row["question_index"])) for row in rows}
        for row in existing:
            key = (str(row.get("survey_id", "")), int(row.get("question_index", 0)))
            if key not in keep_keys:
                common._execute(
                    client.table(table).delete().eq("teacher_id", user_id)
                    .eq("survey_id", key[0]).eq("question_index", key[1]),
                    "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
                )
        return

    table = common._PORTAL_TABLES[collection]
    name, email = common._teacher_details(user)
    rows = []
    for index, value in enumerate(values):
        payload = dict(value)
        record_id = str(payload.get("id") or uuid4())
        rows.append({
            "teacher_id": user_id,
            "record_id": record_id,
            "record_order": index,
            "payload": payload,
            "teacher_name": name,
            "teacher_email": email,
        })
    if rows:
        common._execute(
            client.table(table).upsert(rows, on_conflict="teacher_id,record_id"),
            "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
        )
    _delete_rows(table, user_id, {str(row["record_id"]) for row in rows})
    if collection == "teaching_classes":
        common._execute(
            client.table("teacher_teaching_class_sets").upsert(
                {
                    "teacher_id": user_id,
                    "updated_at": updated_at or datetime.now(timezone.utc).isoformat(),
                },
                on_conflict="teacher_id",
            ),
            "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
        )


def delete_program_plan(user, plan_id: str) -> None:
    client = common._client()
    for attempt in range(2):
        try:
            common._execute(
                client.table("teacher_program_plans").delete()
                .eq("teacher_id", str(user.id))
                .eq("plan_id", plan_id),
                "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
            )
            return
        except HTTPException as error:
            if error.status_code != 503 or attempt == 1:
                raise
            time.sleep(0.25)


def save_teacher_portal_data(user, portal_data: dict[str, Any]):
    if common.mock_data_enabled():
        try:
            updates = {key: value for key, value in portal_data.items() if key in common._PORTAL_COLLECTIONS}
            return common.update_mock_teacher_portal(str(user.id), updates)
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.") from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
    for key in common._PORTAL_COLLECTIONS:
        value = portal_data.get(key, None if key == "program_plan" else [])
        replace_portal_collection(
            user,
            key,
            value,
            updated_at=portal_data.get("teaching_classes_updated_at")
            if key == "teaching_classes" else None,
        )
