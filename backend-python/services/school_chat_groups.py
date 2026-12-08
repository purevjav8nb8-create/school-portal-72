from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException

from schemas.school_chat import ChatGroupCreate
from services.manager_access import manager_units
from services.school_chat_common import (
    _chat_directory,
    _is_manager,
    _require_database,
    _user_id,
)
from services.school_chat_directory import _chat_user_in_scope, _chat_user_unit
from database import supabase

_GROUP_TABLE = "school_chat_groups"


def get_chat_group(conversation_id: str) -> dict[str, Any] | None:
    _require_database()
    try:
        result = (
            supabase.table(_GROUP_TABLE)
            .select("*")
            .eq("conversation_id", conversation_id)
            .limit(1)
            .execute()
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Групп чатын өгөгдөл уншигдсангүй. Migration шалгана уу.") from error
    rows = result.data or []
    return rows[0] if rows else None


def list_chat_groups(participant_id: str | None = None) -> list[dict[str, Any]]:
    _require_database()
    try:
        query = (
            supabase.table(_GROUP_TABLE)
            .select("conversation_id,title,participant_ids,target_units,created_at")
            .order("created_at", desc=True)
            .limit(1000)
        )
        if participant_id:
            query = query.contains("participant_ids", [participant_id])
        result = query.execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Групп чатын жагсаалт уншигдсангүй. Migration шалгана уу.") from error
    return result.data or []


def create_chat_group(user, submission: ChatGroupCreate) -> dict[str, Any]:
    title = submission.title.strip()
    creator_id = _user_id(user)
    participant_ids = list(dict.fromkeys([creator_id, *submission.participant_ids]))
    if len(participant_ids) < 3:
        raise HTTPException(status_code=422, detail="Групп чатад өөрөөсөө гадна дор хаяж 2 хүн сонгоно уу.")
    if len(participant_ids) > 40:
        raise HTTPException(status_code=422, detail="Групп чатад 40-өөс олон хүн сонгох боломжгүй.")

    directory = {_user_id(candidate): candidate for candidate in _chat_directory()}
    missing = set(participant_ids) - {creator_id} - set(directory)
    if missing:
        raise HTTPException(status_code=404, detail="Сонгосон хэрэглэгч олдсонгүй.")
    if _is_manager(user) and any(
        not _chat_user_in_scope(directory[user_id], manager_units(user))
        for user_id in participant_ids
        if user_id != creator_id
    ):
        raise HTTPException(status_code=403, detail="Групп чатыг зөвхөн хариуцсан нэгжийн хэрэглэгчидтэй үүсгэнэ.")

    target_units = {
        _chat_user_unit(directory[user_id])
        for user_id in participant_ids
        if user_id in directory
        and _chat_user_unit(directory[user_id]) in {"БАЗАН", "БУЗАН", "НУЗАН"}
    }
    own_unit = _chat_user_unit(user)
    if own_unit in {"БАЗАН", "БУЗАН", "НУЗАН"}:
        target_units.add(own_unit)
    if _is_manager(user):
        target_units.update(manager_units(user))
    group = {
        "conversation_id": f"group:{uuid4()}",
        "title": title,
        "participant_ids": participant_ids,
        "target_units": sorted(target_units),
        "created_by": creator_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _require_database()
    try:
        result = supabase.table(_GROUP_TABLE).insert(group).execute()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Групп чат үүссэнгүй. Migration шалгана уу.") from error
    return (result.data or [group])[0]
