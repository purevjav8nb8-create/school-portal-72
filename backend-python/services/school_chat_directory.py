from services.manager_access import manager_units
from services.school_chat_common import _chat_directory, _is_manager, _metadata, _private_conversation_id, _user_email, _user_id, _user_name, _user_role

def list_chat_users(user, query: str) -> list[dict[str, str]]:
    normalized_query = query.strip().casefold()
    if not normalized_query:
        return []

    current_user_id = _user_id(user)
    allowed_units = manager_units(user) if _is_manager(user) else None
    matches = []
    for candidate in _chat_directory():
        candidate_id = _user_id(candidate)
        if candidate_id == current_user_id:
            continue
        name = _user_name(candidate)
        email = _user_email(candidate)
        unit = str(_metadata(candidate).get("unit", "")).strip()
        if allowed_units is not None and not _chat_user_in_scope(candidate, allowed_units):
            continue
        search_text = f"{name} {email} {unit}".casefold()
        if normalized_query not in search_text:
            continue
        matches.append({
            "user_id": candidate_id,
            "conversation_id": _private_conversation_id(current_user_id, candidate_id),
            "name": name,
            "email": email,
            "role": _user_role(candidate),
            "unit": unit,
        })
    return sorted(matches, key=lambda item: (item["name"].casefold(), item["email"].casefold()))[:30]


def _chat_user_in_scope(candidate, allowed_units: set[str]) -> bool:
    if _user_role(candidate) == "Админ":
        return True
    metadata = candidate.get("app_metadata", {}) if isinstance(candidate, dict) else (getattr(candidate, "app_metadata", None) or {})
    if metadata.get("role") == "manager":
        return bool(manager_units(candidate).intersection(allowed_units))
    return _chat_user_unit(candidate) in allowed_units


def _chat_user_unit(candidate) -> str:
    metadata = _metadata(candidate)
    user_metadata = metadata.get("user_metadata") if isinstance(metadata.get("user_metadata"), dict) else {}
    return str(metadata.get("unit") or user_metadata.get("unit") or "").strip().upper()
