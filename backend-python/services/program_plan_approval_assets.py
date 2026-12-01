from fastapi import HTTPException

from database import supabase


def get_approval_assets(user) -> dict[str, str]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        result = (
            supabase.table("program_plan_approval_assets")
            .select("signature_url,stamp_url,composite_url")
            .eq("user_id", user.id)
            .maybe_single()
            .execute()
        )
        assets = result.data or {}
    except Exception as error:
        raise HTTPException(status_code=503, detail="Гарын үсэг, тамганы тохиргоог уншиж чадсангүй.") from error
    return {
        "signature_url": str(assets.get("signature_url") or ""),
        "stamp_url": str(assets.get("stamp_url") or ""),
        "composite_url": str(assets.get("composite_url") or ""),
    }


def list_manager_approval_assets() -> list[dict[str, str]]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    try:
        profiles = (
            supabase.table("teacher_profiles")
            .select("user_id,email,first_name,last_name")
            .eq("role", "manager")
            .order("last_name")
            .execute()
            .data
            or []
        )
        if not profiles:
            return []
        assets = (
            supabase.table("program_plan_approval_assets")
            .select("user_id,composite_url")
            .in_("user_id", [profile["user_id"] for profile in profiles])
            .execute()
            .data
            or []
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Менежерүүдийн гарын үсэг, тамганы тохиргоог уншиж чадсангүй.") from error
    assets_by_user = {str(item["user_id"]): str(item.get("composite_url") or "") for item in assets}
    return [
        {
            "user_id": str(profile["user_id"]),
            "email": str(profile.get("email", "")),
            "name": f'{profile.get("last_name", "")} {profile.get("first_name", "")}'.strip(),
            "composite_url": assets_by_user.get(str(profile["user_id"]), ""),
        }
        for profile in profiles
    ]


def save_approval_assets(user, signature_url: str, stamp_url: str, composite_url: str) -> dict[str, str]:
    if supabase is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    assets = {
        "signature_url": signature_url,
        "stamp_url": stamp_url,
        "composite_url": composite_url,
    }
    try:
        (
            supabase.table("program_plan_approval_assets")
            .upsert({"user_id": user.id, **assets}, on_conflict="user_id")
            .execute()
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail="Гарын үсэг, тамганы тохиргоог хадгалж чадсангүй.") from error
    return assets
