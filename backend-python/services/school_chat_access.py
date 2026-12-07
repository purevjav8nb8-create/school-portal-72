from typing import Any
from fastapi import HTTPException
from services.manager_access import manager_units
from services.school_chat_common import _chat_directory, _is_manager, _load_conversation_rows, _metadata, _user_id
from services.school_announcements import _is_admin
from services.school_chat_directory import _chat_user_in_scope
from services.school_chat_groups import get_chat_group

def _visible_broadcast(message: dict[str, Any], user) -> bool:
    if _is_admin(user):
        return True
    targets = message.get("target_units") or []
    if _is_manager(user):
        return not targets or bool(manager_units(user).intersection(targets))
    unit = str(_metadata(user).get("unit", "")).strip().upper()
    return not targets or unit in targets

def _private_participants(conversation_id: str, rows: list[dict[str, Any]]) -> set[str]:
    parts = conversation_id.split(":")
    if len(parts) == 3 and parts[0] == "private" and parts[1] and parts[2]:
        if parts[1] == parts[2]:
            raise HTTPException(status_code=422, detail="Өөртэйгөө чат эхлүүлэх боломжгүй.")
        return {parts[1], parts[2]}
    if len(parts) == 2 and parts[0] == "private" and parts[1]:
        participants = {parts[1]}
        for row in rows:
            if row.get("sender_id"):
                participants.add(str(row["sender_id"]))
            if row.get("recipient_id"):
                participants.add(str(row["recipient_id"]))
        return participants
    raise HTTPException(status_code=422, detail="Чатын дугаар буруу байна.")

def _conversation_messages(conversation_id: str, user) -> list[dict[str, Any]]:
    user_id = _user_id(user)
    if conversation_id == "broadcast":
        rows = _load_conversation_rows("broadcast")
        return [row for row in rows if _visible_broadcast(row, user)]

    if conversation_id.startswith("group:"):
        group = get_chat_group(conversation_id)
        if group is None:
            raise HTTPException(status_code=404, detail="Групп чат олдсонгүй.")
        participants = {str(item) for item in group.get("participant_ids", [])}
        if _user_id(user) not in participants:
            raise HTTPException(status_code=403, detail="Энэ групп чатыг харах эрхгүй байна.")
        if _is_manager(user) and not manager_units(user).intersection(group.get("target_units") or []):
            raise HTTPException(status_code=403, detail="Энэ групп чат хариуцсан нэгжид хамаарахгүй байна.")
        return _load_conversation_rows(conversation_id)

    if not conversation_id.startswith("private:"):
        raise HTTPException(status_code=422, detail="Чатын дугаар буруу байна.")
    rows = _load_conversation_rows(conversation_id)
    participants = _private_participants(conversation_id, rows)
    if user_id not in participants:
        raise HTTPException(status_code=403, detail="Энэ чатыг харах эрхгүй байна.")
    directory = {_user_id(candidate): candidate for candidate in _chat_directory()}
    directory_ids = set(directory)
    if not (participants - {user_id}).issubset(directory_ids):
        raise HTTPException(status_code=404, detail="Хэрэглэгч олдсонгүй.")
    if _is_manager(user) and any(
        not _chat_user_in_scope(directory[participant_id], manager_units(user))
        for participant_id in participants - {user_id}
    ):
        raise HTTPException(status_code=403, detail="Энэ чат хариуцсан нэгжид хамаарахгүй байна.")
    return rows
