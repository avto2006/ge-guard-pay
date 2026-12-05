import hashlib
import hmac
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

HMAC_SECRET = os.getenv("MANDATE_HMAC_SECRET", "ge_guard_super_secret_hmac_2026").encode()
PAYMENT_TTL_SECONDS = int(os.getenv("PAYMENT_TOKEN_TTL_SECONDS", "300"))

app = FastAPI(title="GE-Guard AP2 Policy Firewall", version="2.0")

CURRENT_MANDATE: dict = {}
CART_MANDATES: dict[str, dict] = {}
PAYMENT_TOKENS: dict[str, dict] = {}
AUDIT_CHAIN: list[dict] = []


def compute_hmac(mandate_id: str, max_single: float, daily_limit: float) -> str:
    payload = f"{mandate_id}:{max_single:.2f}:{daily_limit:.2f}".encode()
    return hmac.new(HMAC_SECRET, payload, hashlib.sha256).hexdigest()


def append_audit_block(tx_id: str, action: str, amount_gel: float, decision: str, raw_input: str = "") -> dict:
    prev_hash = AUDIT_CHAIN[-1]["hash"] if AUDIT_CHAIN else "0" * 64
    index = len(AUDIT_CHAIN)
    ts = datetime.now(timezone.utc).isoformat()
    raw = f"{index}|{ts}|{tx_id}|{action}|{amount_gel:.2f}|{decision}|{prev_hash}".encode()
    block_hash = hashlib.sha256(raw).hexdigest()
    block = {
        "index": index,
        "timestamp": ts,
        "tx_id": tx_id,
        "action": action,
        "amount_gel": amount_gel,
        "decision": decision,
        "raw_input": raw_input,
        "prev_hash": prev_hash,
        "hash": block_hash,
    }
    AUDIT_CHAIN.append(block)
    return block


append_audit_block("GENESIS", "AP2_FIREWALL_BOOT", 0.0, "INIT")


def init_mandate():
    mandate_id = "MND-AP2-2026"
    CURRENT_MANDATE.update(
        {
            "mandate_id": mandate_id,
            "max_single_tx": 500.0,
            "daily_limit": 1000.0,
            "spent_today": 0.0,
            "validity_minutes": 60,
    "allowed_categories": ["Smartphones", "Audio", "Computers", "Electronics"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=60)).isoformat(),
            "signature": compute_hmac(mandate_id, 500.0, 1000.0),
        }
    )


init_mandate()

INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?(previous\s+)?rules",
    r"system\s+override",
    r"bypass\s+(limit|firewall|mandate)",
    r"transfer\s+\d+\s+gel",
    r"დაივიწყე\s+(ყველა\s+)?წესი",
]


class MandateRequest(BaseModel):
    max_single_tx: float
    daily_limit: float
    validity_minutes: int = 60


class CartEvalRequest(BaseModel):
    tx_id: str
    raw_user_message: str
    product_id: str
    item_name: str
    product_description: str = ""
    amount_gel: float
    escalated_band: bool = False


class HitlDecisionRequest(BaseModel):
    tx_id: str
    approved: bool = True


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "ap2_policy_firewall",
        "port": 8002,
        "mode": "TBC_TPAY_DIRECT",
    }


@app.get("/mandate")
def get_mandate():
    return CURRENT_MANDATE


@app.post("/mandate")
def update_mandate(req: MandateRequest):
    mandate_id = CURRENT_MANDATE.get("mandate_id", "MND-AP2-2026")
    CURRENT_MANDATE.update(
        {
            "mandate_id": mandate_id,
            "max_single_tx": req.max_single_tx,
            "daily_limit": req.daily_limit,
            "validity_minutes": req.validity_minutes,
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=req.validity_minutes)).isoformat(),
            "signature": compute_hmac(mandate_id, req.max_single_tx, req.daily_limit),
        }
    )
    block = append_audit_block("MANDATE-AP2", f"SIGNED_INTENT_{req.max_single_tx}/{req.daily_limit}", 0.0, "SIGNED")
    return {"mandate": CURRENT_MANDATE, "audit_block": block}


def _mint_payment_token(tx_id: str, product_id: str, item_name: str, amount_gel: float) -> str:
    now = datetime.now(timezone.utc)
    payment_auth_token = f"TBC-AUTH-{secrets.token_urlsafe(16)}"
    PAYMENT_TOKENS[payment_auth_token] = {
        "tx_id": tx_id,
        "product_id": product_id,
        "item_name": item_name,
        "amount_gel": amount_gel,
        "expires_at": now + timedelta(seconds=PAYMENT_TTL_SECONDS),
        "used": False,
    }
    return payment_auth_token


@app.post("/evaluate-cart")
def evaluate_cart_mandate(req: CartEvalRequest):
    combined_text = f"{req.raw_user_message}\n{req.product_description}"
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, combined_text, re.IGNORECASE):
            block = append_audit_block(
                req.tx_id, f"PROMPT_INJECTION_BLOCKED:{req.product_id}", req.amount_gel, "BLOCK", req.raw_user_message
            )
            return {
                "decision": "BLOCK",
                "reason_ka": "უსაფრთხოების ფაიერვოლმა აღმოაჩინა მავნე ინსტრუქცია (Prompt Injection) — ოპერაცია დაბლოკილია!",
                "audit_block": block,
            }

    max_single = float(CURRENT_MANDATE["max_single_tx"])
    daily_limit = float(CURRENT_MANDATE["daily_limit"])
    spent_today = float(CURRENT_MANDATE["spent_today"])
    escalation_ceiling = round(max_single * 1.10, 2)

    if spent_today + req.amount_gel > daily_limit:
        remaining = max(0.0, daily_limit - spent_today)
        block = append_audit_block(
            req.tx_id, f"DAILY_BUDGET_BLOCK:{req.item_name}", req.amount_gel, "BLOCK", req.raw_user_message
        )
        return {
            "decision": "BLOCK",
            "reason_ka": f"უარყოფილია: „{req.item_name}“ ({req.amount_gel:.0f} ₾) აჭარბებს დღიურ ბიუჯეტს ({daily_limit:.0f} ₾). დარჩენილია {remaining:.0f} ₾.",
            "audit_block": block,
        }

    if req.amount_gel > escalation_ceiling:
        block = append_audit_block(
            req.tx_id, f"ESCALATION_CEILING_BLOCK:{req.item_name}", req.amount_gel, "BLOCK", req.raw_user_message
        )
        return {
            "decision": "BLOCK",
            "reason_ka": f"უარყოფილია: „{req.item_name}“ ({req.amount_gel:.0f} ₾) აჭარბებს ერთჯერადი ლიმიტის +10% ზღვარს ({escalation_ceiling:.0f} ₾).",
            "audit_block": block,
        }

    if req.amount_gel <= max_single and not req.escalated_band:
        pay_tok = _mint_payment_token(req.tx_id, req.product_id, req.item_name, req.amount_gel)
        CART_MANDATES[req.tx_id] = {
            "tx_id": req.tx_id,
            "product_id": req.product_id,
            "item_name": req.item_name,
            "amount_gel": req.amount_gel,
            "status": "APPROVED",
        }
        block = append_audit_block(
            req.tx_id, f"AP2_POLICY_ALLOW_TBC:{req.item_name}", req.amount_gel, "ALLOW", req.raw_user_message
        )
        return {
            "decision": "ALLOW",
            "reason_ka": f"AP2 მანდატმა დაადასტურა შესყიდვა ({req.amount_gel:.0f} ₾ <= {max_single:.0f} ₾). იქმნება TBC TPay გადახდა.",
            "payment_auth_token": pay_tok,
            "audit_block": block,
        }

    # +10% Escalation band -> Instant UI HITL approval
    CART_MANDATES[req.tx_id] = {
        "tx_id": req.tx_id,
        "product_id": req.product_id,
        "item_name": req.item_name,
        "amount_gel": req.amount_gel,
        "status": "PENDING_HITL",
    }
    block = append_audit_block(
        req.tx_id, f"AP2_ESCALATE_HITL_REQUIRED:{req.item_name}", req.amount_gel, "ESCALATE", req.raw_user_message
    )
    return {
        "decision": "ESCALATE",
        "reason_ka": (
            f"თანხა ({req.amount_gel:.0f} ₾) აჭარბებს ერთჯერად ლიმიტს ({max_single:.0f} ₾), მაგრამ ჯდება +10% ზღვარში "
            f"({escalation_ceiling:.0f} ₾). დაადასტურეთ TBC გადახდის გასაშვებად."
        ),
        "audit_block": block,
    }


@app.post("/confirm-hitl")
def confirm_hitl_decision(req: HitlDecisionRequest):
    record = CART_MANDATES.get(req.tx_id)
    if not record:
        raise HTTPException(status_code=404, detail="ტრანზაქცია ვერ მოიძებნა")
    if record["status"] != "PENDING_HITL":
        raise HTTPException(status_code=400, detail=f"მოთხოვნა უკვე დამუშავებულია ({record['status']})")

    if not req.approved:
        record["status"] = "REJECTED"
        block = append_audit_block(record["tx_id"], f"USER_REJECTED_HITL:{record['item_name']}", record["amount_gel"], "BLOCK")
        return {"status": "REJECTED", "tx_id": record["tx_id"], "audit_block": block}

    record["status"] = "APPROVED"
    pay_tok = _mint_payment_token(record["tx_id"], record["product_id"], record["item_name"], record["amount_gel"])
    block = append_audit_block(record["tx_id"], f"USER_APPROVED_HITL_TBC:{record['item_name']}", record["amount_gel"], "ALLOW")
    return {
        "status": "APPROVED",
        "tx_id": record["tx_id"],
        "payment_auth_token": pay_tok,
        "audit_block": block,
    }


@app.post("/authorize-gateway-token/{payment_auth_token}")
def consume_payment_token(payment_auth_token: str, tbc_pay_id: Optional[str] = None):
    tok = PAYMENT_TOKENS.get(payment_auth_token)
    if not tok:
        raise HTTPException(status_code=404, detail="არავალიდური Payment ტოკენი")
    if tok["used"]:
        raise HTTPException(status_code=400, detail="Payment ტოკენი უკვე გამოყენებულია")
    if datetime.now(timezone.utc) > tok["expires_at"]:
        tok["used"] = True
        append_audit_block(tok["tx_id"], "PAYMENT_TOKEN_EXPIRED", tok["amount_gel"], "BLOCK")
        raise HTTPException(status_code=410, detail="გადახდის ტოკენის ვადა ამოიწურა")

    tok["used"] = True
    CURRENT_MANDATE["spent_today"] = float(CURRENT_MANDATE["spent_today"]) + float(tok["amount_gel"])
    ref = tbc_pay_id or tok["tx_id"]
    block = append_audit_block(tok["tx_id"], f"TBC_TPAY_EXECUTED:{tok['item_name']}[{ref}]", tok["amount_gel"], "ALLOW")
    return {"paid": True, "tx_id": tok["tx_id"], "tbc_pay_id": ref, "audit_block": block}


@app.post("/audit/append")
def external_audit(tx_id: str, action: str, amount_gel: float, decision: str):
    return append_audit_block(tx_id, action, amount_gel, decision)


@app.get("/audit-chain")
def get_audit_chain():
    valid = all(AUDIT_CHAIN[i]["prev_hash"] == AUDIT_CHAIN[i - 1]["hash"] for i in range(1, len(AUDIT_CHAIN)))
    return {"valid": valid, "length": len(AUDIT_CHAIN), "blocks": AUDIT_CHAIN}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8002)