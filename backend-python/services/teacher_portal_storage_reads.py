from typing import Any

from services import teacher_portal_storage_common as common


def get_portal_collection(user_id: str, collection: str) -> Any:
    if collection not in common._PORTAL_COLLECTIONS:
        raise ValueError(f"Unknown teacher portal collection: {collection}")
    if common.mock_data_enabled():
        teacher = common.get_mock_teacher_by_id(str(user_id))
        if teacher is None:
            return None if collection == "program_plan" else []
        if collection == "program_plans":
            plans = teacher.get("program_plans")
            if not isinstance(plans, list):
                legacy_plan = teacher.get("program_plan")
                plans = [legacy_plan] if isinstance(legacy_plan, dict) else []
            return [
                {**plan, "id": str(plan.get("id") or f"legacy-{user_id}-{index}")}
                for index, plan in enumerate(plans)
            ]
        return teacher.get(collection, [] if collection != "program_plan" else None)
    if collection == "program_plan":
        rows = common._rows(common._execute(
            common._client().table("teacher_program_plans")
            .select("payload").eq("teacher_id", user_id),
            "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
        ))
        return rows[0].get("payload") if rows else None
    if collection == "program_plans":
        rows = common._rows(common._execute(
            common._client().table("teacher_program_plans")
            .select("payload,plan_id").eq("teacher_id", user_id).order("record_order"),
            "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
        ))
        return [
            {
                **row["payload"],
                "id": str(row["payload"].get("id") or row.get("plan_id") or f"legacy-{user_id}-{index}"),
            }
            for index, row in enumerate(rows)
            if row.get("payload") is not None
        ]
    if collection == "survey_responses":
        query = (
            common._client().table("teacher_survey_responses")
            .select("payload").eq("teacher_id", user_id)
            .order("record_order")
        )
        rows = common._all_rows(query, "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.")
    else:
        table = common._PORTAL_TABLES[collection]
        query = common._client().table(table).select("payload").eq("teacher_id", user_id).order("record_order")
        rows = common._all_rows(query, "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.")
    return [row["payload"] for row in rows if row.get("payload") is not None]


def get_teacher_portal_data(user) -> dict[str, Any]:
    if common.mock_data_enabled():
        teacher = common.get_mock_teacher_by_id(str(user.id))
        if teacher is None:
            return {}
        data = {key: teacher.get(key, [] if key != "program_plan" else None) for key in common._PORTAL_COLLECTIONS}
        data["teaching_classes_updated_at"] = teacher.get("teaching_classes_updated_at")
        return data
    data = {key: get_portal_collection(str(user.id), key) for key in common._PORTAL_COLLECTIONS}
    class_set = common._rows(common._execute(
        common._client().table("teacher_teaching_class_sets").select("updated_at")
        .eq("teacher_id", str(user.id)),
        "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
    ))
    data["teaching_classes_updated_at"] = class_set[0].get("updated_at") if class_set else None
    return data


def list_teacher_portal_data_by_id(
    collections: tuple[str, ...] | None = None,
    teacher_ids: set[str] | None = None,
) -> dict[str, dict[str, Any]]:
    selected = collections or common._PORTAL_COLLECTIONS
    data: dict[str, dict[str, Any]] = {}
    if teacher_ids is not None and not teacher_ids:
        return data
    if common.mock_data_enabled():
        from services.mock_school_data import load_mock_school_data

        for teacher in load_mock_school_data()["teachers"]:
            if teacher_ids is not None and str(teacher.get("auth_id", "")) not in teacher_ids:
                continue
            data[str(teacher.get("auth_id", ""))] = {
                key: teacher.get(key, [] if key != "program_plan" else None)
                for key in selected
            }
        return data

    for collection in selected:
        rows = list_portal_records(collection, teacher_ids=teacher_ids)
        for row in rows:
            teacher_id = str(row.get("teacher_id", ""))
            if not teacher_id:
                continue
            portal = data.setdefault(
                teacher_id,
                {key: [] if key != "program_plan" else None for key in common._PORTAL_COLLECTIONS},
            )
            if collection == "program_plan":
                portal["program_plan"] = row.get("payload")
            elif collection == "program_plans":
                portal["program_plans"].append(row.get("payload"))
            elif collection == "survey_responses":
                portal[collection].append(row.get("payload"))
            else:
                portal[collection].append(row.get("payload"))
    for portal in data.values():
        portal["teaching_classes_updated_at"] = None
    if "teaching_classes" in selected:
        query = common._client().table("teacher_teaching_class_sets").select("teacher_id,updated_at")
        if teacher_ids is not None:
            query = query.in_("teacher_id", list(teacher_ids))
        results = common._all_rows(
            query,
            "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.",
        )
        for row in results:
            teacher_id = str(row.get("teacher_id", ""))
            portal = data.setdefault(
                teacher_id,
                {key: [] if key != "program_plan" else None for key in common._PORTAL_COLLECTIONS},
            )
            portal["teaching_classes_updated_at"] = row.get("updated_at")
    return data


def list_portal_records(collection: str, teacher_ids: set[str] | None = None) -> list[dict[str, Any]]:
    if collection in {"program_plan", "program_plans"}:
        table = "teacher_program_plans"
    elif collection == "survey_responses":
        table = "teacher_survey_responses"
    else:
        table = common._PORTAL_TABLES[collection]
    query = common._client().table(table).select("*")
    if teacher_ids is not None:
        query = query.in_("teacher_id", list(teacher_ids))
    if collection == "program_plans":
        query = query.order("record_order")
    elif collection not in {"program_plan", "survey_responses"}:
        query = query.order("record_order")
    return common._all_rows(query, "Багшийн мэдээллийг Supabase-ээс уншиж чадсангүй.")
