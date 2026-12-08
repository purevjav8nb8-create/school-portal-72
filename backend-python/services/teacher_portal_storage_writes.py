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


def upsert_portal_record(user, collection: str, value: dict[str, Any]) -> dict[str, Any]:
    if collection not in common._PORTAL_TABLES and collection != "program_plans":
        raise ValueError(f"Unknown teacher portal record collection: {collection}")

    payload = dict(value)
    record_id = str(payload.get("id") or uuid4())
    payload["id"] = record_id

    if common.mock_data_enabled():
        teacher = common.get_mock_teacher_by_id(str(user.id))
        if teacher is None:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.")
        existing_values = teacher.get(collection)
        if collection == "program_plans" and not isinstance(existing_values, list):
            legacy_plan = teacher.get("program_plan")
            existing_values = [legacy_plan] if isinstance(legacy_plan, dict) else []
        values = list(existing_values or [])
        for index, existing in enumerate(values):
            if str(existing.get("id")) == record_id:
                values[index] = payload
                break
        else:
            values.append(payload)
        try:
            common.update_mock_teacher_portal(str(user.id), {collection: values})
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return payload

    client = common._client()
    user_id = str(user.id)
    record_order = int(datetime.now(timezone.utc).timestamp())
    if collection == "program_plans":
        common._execute(
            client.table("teacher_program_plans").upsert(
                {
                    "teacher_id": user_id,
                    "plan_id": record_id,
                    "record_order": record_order,
                    "payload": payload,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
                on_conflict="teacher_id,plan_id",
            ),
            "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
        )
    else:
        name, email = common._teacher_details(user)
        common._execute(
            client.table(common._PORTAL_TABLES[collection]).upsert(
                {
                    "teacher_id": user_id,
                    "record_id": record_id,
                    "record_order": record_order,
                    "payload": payload,
                    "teacher_name": name,
                    "teacher_email": email,
                },
                on_conflict="teacher_id,record_id",
            ),
            "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
        )
    return payload


def delete_portal_record(user, collection: str, record_id: str) -> None:
    if collection not in common._PORTAL_TABLES:
        raise ValueError(f"Unknown teacher portal record collection: {collection}")
    if common.mock_data_enabled():
        teacher = common.get_mock_teacher_by_id(str(user.id))
        if teacher is None:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.")
        values = list(teacher.get(collection, []))
        updated = [item for item in values if str(item.get("id")) != record_id]
        if len(values) == len(updated):
            raise HTTPException(status_code=404, detail="Бүртгэл олдсонгүй.")
        try:
            common.update_mock_teacher_portal(str(user.id), {collection: updated})
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return

    table = common._PORTAL_TABLES[collection]
    result = common._execute(
        common._client().table(table).delete()
        .eq("teacher_id", str(user.id))
        .eq("record_id", record_id)
        .select("record_id"),
        "Багшийн мэдээллийг Supabase-д устгаж чадсангүй.",
    )
    if not common._rows(result):
        raise HTTPException(status_code=404, detail="Бүртгэл олдсонгүй.")


def _replace_teaching_classes(
    user,
    values: list[dict[str, Any]],
    homerooms_only: bool,
) -> None:
    if not isinstance(values, list):
        raise ValueError("teaching_classes must be a list")
    name, email = common._teacher_details(user)
    classes = []
    for value in values:
        payload = dict(value)
        if homerooms_only:
            payload["homeroom"] = True
            payload["weekly_hours"] = 0
            payload["id"] = f"homeroom:{payload['grade']}:{payload['section']}"
        else:
            payload["id"] = str(payload.get("id") or uuid4())
        classes.append(payload)

    common._execute(
        common._client().rpc(
            "replace_teacher_teaching_classes",
            {
                "p_teacher_id": str(user.id),
                "p_classes": classes,
                "p_homerooms_only": homerooms_only,
                "p_teacher_name": name,
                "p_teacher_email": email,
            },
        ),
        "Багшийн мэдээллийг Supabase-д хадгалж чадсангүй.",
    )


def replace_teacher_homeroom_classes(
    user,
    values: list[dict[str, Any]],
) -> None:
    if common.mock_data_enabled():
        try:
            common.update_mock_teacher_classes(str(user.id), values)
            return
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.") from error
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error

    _replace_teaching_classes(user, values, homerooms_only=True)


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
        return

    if collection == "teaching_classes":
        _replace_teaching_classes(user, values, homerooms_only=False)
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
        if rows:
            common._execute(
                client.table(table).upsert(rows, on_conflict="teacher_id,survey_id,question_index"),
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
def delete_program_plan(user, plan_id: str) -> None:
    if common.mock_data_enabled():
        teacher = common.get_mock_teacher_by_id(str(user.id))
        if teacher is None:
            raise HTTPException(status_code=404, detail="Загвар багш олдсонгүй.")
        plans = teacher.get("program_plans")
        if not isinstance(plans, list):
            legacy_plan = teacher.get("program_plan")
            plans = [legacy_plan] if isinstance(legacy_plan, dict) else []
        updated = [plan for plan in plans if str(plan.get("id")) != plan_id]
        if len(updated) == len(plans):
            raise HTTPException(status_code=404, detail="Хөтөлбөр, төлөвлөгөө олдсонгүй.")
        try:
            common.update_mock_teacher_portal(str(user.id), {"program_plans": updated})
        except RuntimeError as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return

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
    for key, value in portal_data.items():
        if key not in common._PORTAL_COLLECTIONS:
            continue
        replace_portal_collection(
            user,
            key,
            value,
            updated_at=portal_data.get("teaching_classes_updated_at") if key == "teaching_classes" else None,
        )
