import json
import math
import os
import re
from datetime import datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo

import httpx


_BILLING_ENDPOINT = "https://api.vercel.com/v1/billing/charges"
_UNIT_TO_GB = {
    "b": 1 / 1_000_000_000,
    "byte": 1 / 1_000_000_000,
    "bytes": 1 / 1_000_000_000,
    "kb": 1 / 1_000_000,
    "kib": 1024 / 1_000_000_000,
    "mb": 1 / 1_000,
    "mib": 1024**2 / 1_000_000_000,
    "gb": 1.0,
    "gib": 1024**3 / 1_000_000_000,
    "tb": 1_000.0,
    "tib": 1024**4 / 1_000_000_000,
}


def _result(
    *,
    status: str,
    value_gb: float | None = None,
    message: str | None = None,
    updated_at: str | None = None,
) -> dict[str, Any]:
    return {
        "status": status,
        "fast_data_transfer_gb": value_gb,
        "message": message,
        "updated_at": updated_at,
    }


def _month_start_utc(now: datetime) -> datetime:
    local_now = now.astimezone(ZoneInfo("America/Los_Angeles"))
    local_start = local_now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return local_start.astimezone(timezone.utc)


def _is_fast_data_transfer(charge: dict[str, Any]) -> bool:
    searchable = " ".join(
        str(charge.get(key, ""))
        for key in ("ServiceName", "ChargeDescription", "x_ServiceCategory")
    )
    normalized = re.sub(r"[^a-z0-9]+", " ", searchable.lower()).strip()
    return "fast data transfer" in normalized


def _quantity_in_gb(charge: dict[str, Any]) -> float:
    quantity = charge.get("ConsumedQuantity")
    if isinstance(quantity, bool):
        raise ValueError("Vercel billing quantity утга буруу байна.")
    if isinstance(quantity, str):
        try:
            quantity = float(quantity)
        except ValueError as error:
            raise ValueError("Vercel billing quantity утга буруу байна.") from error
    if not isinstance(quantity, (int, float)) or not math.isfinite(quantity) or quantity < 0:
        raise ValueError("Vercel billing quantity утга буруу байна.")

    unit_value = charge.get("ConsumedUnit")
    if not isinstance(unit_value, str):
        raise ValueError("Vercel billing quantity-ийн нэгж тодорхойгүй байна.")
    unit = unit_value.strip().lower()
    if unit not in _UNIT_TO_GB:
        raise ValueError(f"Vercel billing quantity-ийн '{unit_value}' нэгж дэмжигдэхгүй байна.")
    return float(quantity) * _UNIT_TO_GB[unit]


def _parse_charges(payload: str) -> list[dict[str, Any]]:
    charges = []
    for line in payload.splitlines():
        if not line.strip():
            continue
        try:
            charge = json.loads(line)
        except json.JSONDecodeError as error:
            raise ValueError("Vercel billing API JSONL өгөгдөл буруу.") from error
        if not isinstance(charge, dict):
            raise ValueError("Vercel billing API буруу бүтэцтэй өгөгдөл буцаалаа.")
        charges.append(charge)
    return charges


def _upstream_error_details(response: httpx.Response) -> str:
    details = []
    try:
        payload = response.json()
    except ValueError:
        payload = None

    if isinstance(payload, dict):
        error = payload.get("error")
        if isinstance(error, dict):
            code = error.get("code")
            message = error.get("message")
        else:
            code = None
            message = error if isinstance(error, str) else payload.get("message")
        if isinstance(code, str) and code.strip():
            details.append(f"code={code.strip()[:100]}")
        if isinstance(message, str) and message.strip():
            details.append("message=" + " ".join(message.split())[:240])

    request_id = response.headers.get("x-vercel-id")
    if request_id:
        details.append(f"request_id={request_id[:120]}")
    return f" Vercel-ийн хариу: {'; '.join(details)}." if details else ""


async def get_vercel_fast_data_transfer(client: httpx.AsyncClient) -> dict[str, Any]:
    token = os.getenv("VERCEL_TOKEN", "").strip()
    if not token:
        return _result(
            status="not_configured",
            message="Vercel Billing API ашиглахын тулд backend дээр VERCEL_TOKEN тохируулна уу.",
        )

    now = datetime.now(timezone.utc)
    team_id = os.getenv("VERCEL_TEAM_ID", "").strip()
    params = {
        "from": _month_start_utc(now).isoformat().replace("+00:00", "Z"),
        "to": now.isoformat().replace("+00:00", "Z"),
    }
    if team_id:
        params["teamId" if team_id.startswith("team_") else "slug"] = team_id

    try:
        response = await client.get(
            _BILLING_ENDPOINT,
            params=params,
            headers={"Authorization": f"Bearer {token}"},
        )
    except httpx.RequestError:
        return _result(
            status="error",
            message="Vercel Billing API-д холбогдож чадсангүй.",
        )

    if response.is_error:
        upstream_details = _upstream_error_details(response)
        if response.status_code == 404:
            team_context = f" ({team_id})" if team_id else ""
            return _result(
                status="error",
                message=(
                    f"Vercel Billing API 404{team_context}: Vercel-ийн баримтад энэ төлөвийн "
                    "шалтгааныг тодорхойлоогүй. Team ID зөв эсэх болон token эзэмшигч тухайн "
                    "багт Owner, Member, Developer, Security, Billing эсвэл Enterprise Viewer "
                    f"эрхтэй эсэхийг шалгана уу. Зөв бол Vercel Support-т хандана уу.{upstream_details}"
                ),
            )
        return _result(
            status="error",
            message=(
                f"Vercel Billing API алдаа ({response.status_code}); token, багийн ID болон "
                f"billing эрхийг шалгана уу.{upstream_details}"
            ),
        )

    try:
        charges = _parse_charges(response.text)
        transfer_charges = [charge for charge in charges if _is_fast_data_transfer(charge)]
        if not transfer_charges:
            return _result(
                status="no_data",
                message="Vercel Billing API-д энэ сарын Fast Data Transfer мөр олдсонгүй.",
            )
        total_gb = sum(_quantity_in_gb(charge) for charge in transfer_charges)
    except ValueError as error:
        return _result(status="error", message=str(error))

    return _result(
        status="connected",
        value_gb=total_gb,
        updated_at=now.isoformat(),
    )
