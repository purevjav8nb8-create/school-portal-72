from typing import Any

from fastapi import HTTPException


def require_supabase(client: Any) -> Any:
    if client is None:
        raise HTTPException(status_code=503, detail="Supabase backend тохируулагдаагүй байна.")
    return client


def execute_supabase_query(query: Any, detail: str) -> Any:
    try:
        return query.execute()
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=503, detail=detail) from error
