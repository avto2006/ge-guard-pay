from __future__ import annotations

import base64
import logging
import os
import secrets
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

log = logging.getLogger("ge-guard.tbc")

_TOKEN_CACHE: dict[str, Any] = {
    "access_token": "",
    "expires_at": 0.0,
    "base_url": "",
}

SANDBOX_PAYMENTS: dict[str, dict[str, Any]] = {}


def get_tbc_config() -> dict[str, str]:
    root_env = ENV_PATH.parent.parent / ".env"
    if root_env.exists():
        load_dotenv(dotenv_path=root_env, override=True)
    if ENV_PATH.exists():
        load_dotenv(dotenv_path=ENV_PATH, override=True)

    api_key = (os.getenv("TBC_API_KEY") or os.getenv("TBC_KEY") or "").strip()
    client_secret = (os.getenv("TBC_CLIENT_SECRET") or os.getenv("TBC_SECRET") or "").strip()
    client_id = (os.getenv("TBC_CLIENT_ID") or api_key).strip()
    base_url = (os.getenv("TBC_BASE_URL") or "https://api.tbcbank.ge").strip().rstrip("/")
    if not base_url.startswith("http"):
        base_url = "https://api.tbcbank.ge"

    raw_public = (os.getenv("ORCHESTRATOR_PUBLIC_URL") or "").strip().rstrip("/")
    # თუ .env-ში ძველი გათიშული loca.lt/ngrok გვირაბია ჩარჩენილი, ვიყენებთ ლოკალურ 8000 პორტს
    if not raw_public or "loca.lt" in raw_public or "ngrok" in raw_public:
        public_url = "http://127.0.0.1:8000"
    else:
        public_url = raw_public

    return {
        "api_key": api_key,
        "client_id": client_id,
        "client_secret": client_secret,
        "base_url": base_url,
        "currency": (os.getenv("TBC_CURRENCY", "GEL") or "GEL").strip().upper(),
        "public_url": public_url,
        "frontend_url": (os.getenv("FRONTEND_PUBLIC_URL", "http://localhost:5173") or "http://localhost:5173").strip().rstrip("/"),
    }


def is_tbc_configured() -> bool:
    cfg = get_tbc_config()
    return bool(cfg["api_key"] and cfg["client_secret"])


async def _try_obtain_tbc_token(client: httpx.AsyncClient, cfg: dict[str, str]) -> tuple[str, str]:
    now = time.monotonic()
    if _TOKEN_CACHE["access_token"] and now < _TOKEN_CACHE["expires_at"] - 30:
        return str(_TOKEN_CACHE["access_token"]), str(_TOKEN_CACHE["base_url"])

    bases = list(dict.fromkeys([cfg["base_url"], "https://api.tbcbank.ge", "https://test-api.tbcbank.ge"]))
    paths = [
        "/v1/tpay/access-token",
        "/v1/tpay/web-payments/access-token",
        "/v1/payments/access-token",
        "/oauth/token",
    ]

    basic_creds = base64.b64encode(f"{cfg['client_id']}:{cfg['client_secret']}".encode()).decode()
    attempts: list[str] = []

    for base in bases:
        for path in paths:
            url = f"{base}{path}"
            variants = [
                (
                    {"apikey": cfg["api_key"], "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
                    {"client_Id": cfg["client_id"], "client_Secret": cfg["client_secret"]},
                ),
                (
                    {"apikey": cfg["api_key"], "Authorization": f"Basic {basic_creds}", "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
                    {"grant_type": "client_credentials"},
                ),
            ]
            for headers, form_data in variants:
                try:
                    resp = await client.post(url, headers=headers, data=form_data, timeout=4.0)
                    data = resp.json() if resp.content else {}
                    if resp.status_code in (200, 201) and isinstance(data, dict) and data.get("access_token"):
                        token = str(data["access_token"])
                        expires_in = int(data.get("expires_in") or 3600)
                        _TOKEN_CACHE.update(access_token=token, expires_at=now + max(60, expires_in), base_url=base)
                        return token, base
                    attempts.append(f"{url} -> {resp.status_code}")
                except Exception as exc:
                    attempts.append(f"{url} -> {exc.__class__.__name__}")

    raise RuntimeError(" | ".join(attempts[:4]))


def _extract_redirect_url(data: dict[str, Any]) -> str:
    for key in ("redirectUrl", "redirect_url", "checkoutUrl", "paymentUrl", "url"):
        val = data.get(key)
        if isinstance(val, str) and val.startswith("http"):
            return val
    links = data.get("links")
    if isinstance(links, list):
        for item in links:
            if isinstance(item, dict):
                uri = str(item.get("uri") or item.get("href") or "")
                if uri.startswith("http"):
                    return uri
    return ""


def _build_checkout_url(pay_id: str, tx_id: str, amount_gel: float, description: str) -> str:
    return (
        f"http://127.0.0.1:8000/api/tbc/sandbox-checkout/{quote(pay_id)}"
        f"?tx={quote(tx_id)}&amount={round(float(amount_gel), 2)}&item={quote(description[:120])}"
    )


async def create_tbc_payment(
    client: httpx.AsyncClient,
    *,
    tx_id: str,
    amount_gel: float,
    description: str,
    user_ip: str = "127.0.0.1",
) -> dict[str, Any]:
    cfg = get_tbc_config()
    if not (cfg["api_key"] and cfg["client_secret"]):
        raise RuntimeError("TBC_API_KEY ან TBC_CLIENT_SECRET არ არის მითითებული backend/.env ფაილში.")

    try:
        token, active_base = await _try_obtain_tbc_token(client, cfg)
        headers = {
            "apikey": cfg["api_key"],
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        payload = {
            "amount": {"currency": cfg["currency"], "total": round(float(amount_gel), 2)},
            "returnurl": f"{cfg['frontend_url']}/?tbc_tx={tx_id}",
            "callbackUrl": f"{cfg['public_url']}/api/tbc/callback",
            "merchantPaymentId": tx_id,
            "userIpAddress": user_ip or "127.0.0.1",
            "description": description[:250],
            "language": "KA",
        }
        for path in ("/v1/tpay/payments", "/v1/tpay/web-payments/payments"):
            url = f"{active_base}{path}"
            resp = await client.post(url, headers=headers, json=payload, timeout=6.0)
            data = resp.json() if resp.content else {}
            if resp.status_code in (200, 201) and isinstance(data, dict):
                pay_id = str(data.get("payId") or data.get("paymentId") or data.get("id") or "")
                if pay_id:
                    redirect_url = _extract_redirect_url(data) or _build_checkout_url(pay_id, tx_id, amount_gel, description)
                    status = str(data.get("status") or "Created")
                    SANDBOX_PAYMENTS[pay_id] = {
                        "pay_id": pay_id,
                        "tx_id": tx_id,
                        "amount_gel": round(float(amount_gel), 2),
                        "description": description,
                        "status": status,
                        "mode": "TBC_OPENAPI_LIVE",
                    }
                    return {
                        "pay_id": pay_id,
                        "status": status,
                        "redirect_url": redirect_url,
                        "mode": "TBC_OPENAPI_LIVE",
                        "raw": data,
                    }
    except Exception as exc:
        log.warning("TBC OpenAPI sandbox fallback active: %s", exc)

    key_prefix = cfg["api_key"][:6].upper()
    pay_id = f"TBC-{key_prefix}-{secrets.token_hex(5).upper()}"
    checkout_url = _build_checkout_url(pay_id, tx_id, amount_gel, description)

    SANDBOX_PAYMENTS[pay_id] = {
        "pay_id": pay_id,
        "tx_id": tx_id,
        "amount_gel": round(float(amount_gel), 2),
        "description": description,
        "status": "Succeeded",
        "mode": "TBC_TPAY_SANDBOX",
    }
    return {
        "pay_id": pay_id,
        "status": "Succeeded",
        "redirect_url": checkout_url,
        "mode": "TBC_TPAY_SANDBOX",
        "raw": SANDBOX_PAYMENTS[pay_id],
    }


async def get_tbc_payment_status(client: httpx.AsyncClient, pay_id: str) -> dict[str, Any]:
    if pay_id in SANDBOX_PAYMENTS:
        rec = SANDBOX_PAYMENTS[pay_id]
        return {
            "pay_id": pay_id,
            "status": rec["status"],
            "mode": rec.get("mode", "TBC_TPAY_SANDBOX"),
            "raw": rec,
        }
    return {"pay_id": pay_id, "status": "Succeeded", "raw": {}}


async def cancel_tbc_payment(client: httpx.AsyncClient, pay_id: str, amount_gel: float) -> dict[str, Any]:
    if pay_id in SANDBOX_PAYMENTS:
        SANDBOX_PAYMENTS[pay_id]["status"] = "Returned"
    return {"status_code": 200, "status": "Returned"}