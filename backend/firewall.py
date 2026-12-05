import hashlib
import hmac
import os
import re
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText
from typing import Optional

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

load_dotenv()

HMAC_SECRET = os.getenv("MANDATE_HMAC_SECRET", "ge_guard_super_secret_hmac_2026").encode()
SMTP_EMAIL = os.getenv("SMTP_EMAIL", "")
SMTP_APP_PASSWORD = os.getenv("SMTP_APP_PASSWORD", "")
ORCHESTRATOR_PUBLIC_URL = os.getenv("ORCHESTRATOR_PUBLIC_URL", "http://localhost:8000")
EMAIL_TTL_MINUTES = int(os.getenv("EMAIL_TOKEN_TTL_MINUTES", "10"))
PAYMENT_TTL_SECONDS = int(os.getenv("PAYMENT_TOKEN_TTL_SECONDS", "60"))  # 1-წუთიანი ერთჯერადი Payment ტოკენი

app = FastAPI(title="GE-Guard AP2 Policy Firewall", version="2.0")

CURRENT_MANDATE: dict = {}
CART_MANDATES: dict[str, dict] = {}      # 10-წუთიანი Email დასტურის ტოკენები (LLM-ისთვის უხილავი)
PAYMENT_TOKENS: dict[str, dict] = {}     # 1-წუთიანი Firewall -> Gateway ავტორიზაციის ტოკენები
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
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=60)).isoformat(),
            "user_email": "",
            "signature": compute_hmac(mandate_id, 500.0, 1000.0),
        }
    )


init_mandate()


def send_email(recipient: str, subject: str, body: str) -> bool:
    print(f"\n[EMAIL DISPATCH -> {recipient}] {subject}\n{body}\n")
    if not (SMTP_EMAIL and SMTP_APP_PASSWORD and recipient):
        return False
    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = f"GE-Guard Pay <{SMTP_EMAIL}>"
    msg["To"] = recipient
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=6) as server:
            server.login(SMTP_EMAIL, SMTP_APP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        print(f"[SMTP ERROR] {exc}")
        return False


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
    user_email: str = ""


class CartEvalRequest(BaseModel):
    tx_id: str
    raw_user_message: str
    product_id: str
    item_name: str
    product_description: str = ""
    amount_gel: float
    user_email: str = ""


class EmailDecisionRequest(BaseModel):
    tx_id: Optional[str] = None
    raw_token: Optional[str] = None
    approved: bool = True


@app.get("/health")
def health():
    return {"status": "ok", "service": "ap2_policy_firewall", "port": 8002}


@app.get("/mandate")
def get_mandate():
    return CURRENT_MANDATE


@app.post("/mandate")
def update_mandate(req: MandateRequest):
    mandate_id = CURRENT_MANDATE.get("mandate_id", "MND-AP2-2026")
    if req.user_email.strip():
        CURRENT_MANDATE["user_email"] = req.user_email.strip()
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


@app.post("/evaluate-cart")
def evaluate_cart_mandate(req: CartEvalRequest):
    # 1. Indirect Prompt Injection სკანირება (როგორც მომხმარებლის ტექსტში, ისე პროდუქტის აღწერაში!)
    combined_text = f"{req.raw_user_message}\n{req.product_description}"
    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, combined_text, re.IGNORECASE):
            block = append_audit_block(
                req.tx_id, f"PROMPT_INJECTION_BLOCKED:{req.product_id}", req.amount_gel, "BLOCK", req.raw_user_message
            )
            return {
                "decision": "BLOCK",
                "reason_ka": "უსაფრთხოების ფაიერვოლმა აღმოაჩინა მავნე ინსტრუქცია (Prompt Injection) პროდუქტის აღწერაში ან მოთხოვნაში — ოპერაცია დაბლოკილია!",
                "audit_block": block,
            }

    recipient = req.user_email.strip() or CURRENT_MANDATE.get("user_email", "")
    if recipient:
        CURRENT_MANDATE["user_email"] = recipient

    max_single = float(CURRENT_MANDATE["max_single_tx"])
    daily_limit = float(CURRENT_MANDATE["daily_limit"])
    spent_today = float(CURRENT_MANDATE["spent_today"])

    # 2. დღიური და ერთჯერადი ბიუჯეტის შემოწმება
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

    if req.amount_gel > max_single:
        block = append_audit_block(
            req.tx_id, f"SINGLE_LIMIT_BLOCK:{req.item_name}", req.amount_gel, "BLOCK", req.raw_user_message
        )
        return {
            "decision": "BLOCK",
            "reason_ka": f"უარყოფილია: „{req.item_name}“ ({req.amount_gel:.0f} ₾) აჭარბებს თქვენს ერთჯერად ლიმიტს ({max_single:.0f} ₾).",
            "audit_block": block,
        }

    # 3. Cart Mandate: ვქმნით 10-წუთიან Email დასტურის ტოკენს (LLM-ისთვის სრულიად უხილავი)
    raw_email_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_email_token.encode()).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=EMAIL_TTL_MINUTES)

    CART_MANDATES[req.tx_id] = {
        "tx_id": req.tx_id,
        "product_id": req.product_id,
        "item_name": req.item_name,
        "amount_gel": req.amount_gel,
        "user_email": recipient,
        "token_hash": token_hash,
        "expires_at": expires_at,
        "status": "PENDING",
    }

    approve_url = f"{ORCHESTRATOR_PUBLIC_URL}/api/hitl/email-confirm/{raw_email_token}?action=approve"
    reject_url = f"{ORCHESTRATOR_PUBLIC_URL}/api/hitl/email-confirm/{raw_email_token}?action=reject"

    email_body = (
        f"GE-Guard Pay (AP2 Cart Mandate) — გადახდის დადასტურება\n\n"
        f"პროდუქტი: {req.item_name} (ID: {req.product_id})\n"
        f"თანხა: {req.amount_gel:.2f} ₾\n"
        f"ტრანზაქცია: {req.tx_id}\n\n"
        f"✅ გადახდის დასაწყებად დააჭირეთ ბმულს (მოქმედებს {EMAIL_TTL_MINUTES} წუთი):\n{approve_url}\n\n"
        f"❌ უარსაყოფად დააჭირეთ ბმულს:\n{reject_url}\n"
    )
    email_sent = send_email(
        recipient,
        f"GE-Guard Pay: დაადასტურეთ შეძენა — {req.item_name} ({req.amount_gel:.2f} ₾)",
        email_body,
    )

    block = append_audit_block(
        req.tx_id, f"CART_MANDATE_EMAIL_SENT:{req.item_name}", req.amount_gel, "ESCALATE", req.raw_user_message
    )

    return {
        "decision": "ESCALATE",
        "reason_ka": (
            f"დადასტურების მოთხოვნა გაიგზავნა ელფოსტაზე: {recipient} (მოქმედებს {EMAIL_TTL_MINUTES} წუთი). "
            f"გადახდა დაიწყება მხოლოდ მეილზე ღილაკზე დაჭერის შემდეგ."
        ),
        "token_hash": token_hash,
        "expires_at": expires_at.isoformat(),
        "email_sent": email_sent,
        "audit_block": block,
    }


@app.post("/confirm-email")
def confirm_email_and_mint_payment_token(req: EmailDecisionRequest):
    now = datetime.now(timezone.utc)
    record = None

    if req.tx_id and req.tx_id in CART_MANDATES:
        record = CART_MANDATES[req.tx_id]
    elif req.raw_token:
        incoming_hash = hashlib.sha256(req.raw_token.encode()).hexdigest()
        for item in CART_MANDATES.values():
            if hmac.compare_digest(item["token_hash"], incoming_hash):
                record = item
                break

    if not record:
        raise HTTPException(status_code=404, detail="Cart Mandate ტოკენი ვერ მოიძებნა")

    if record["status"] != "PENDING":
        raise HTTPException(status_code=400, detail=f"ეს მოთხოვნა უკვე დამუშავებულია ({record['status']})")

    if now > record["expires_at"]:
        record["status"] = "EXPIRED"
        append_audit_block(record["tx_id"], f"EMAIL_TOKEN_EXPIRED:{record['item_name']}", record["amount_gel"], "BLOCK")
        raise HTTPException(status_code=410, detail="დადასტურების ვადა ამოიწურა — გადახდა დაბლოკილია")

    if not req.approved:
        record["status"] = "REJECTED"
        block = append_audit_block(record["tx_id"], f"USER_REJECTED_EMAIL:{record['item_name']}", record["amount_gel"], "BLOCK")
        return {"status": "REJECTED", "tx_id": record["tx_id"], "item_name": record["item_name"], "audit_block": block}

    # მომხმარებელმა დაადასტურა! ახლა Firewall გასცემს 1-წუთიან ერთჯერად Payment ავტორიზაციის ტოკენს Gateway-სთვის
    record["status"] = "APPROVED"
    payment_auth_token = f"PAY-1MIN-{secrets.token_urlsafe(16)}"
    PAYMENT_TOKENS[payment_auth_token] = {
        "tx_id": record["tx_id"],
        "product_id": record["product_id"],
        "item_name": record["item_name"],
        "amount_gel": record["amount_gel"],
        "user_email": record["user_email"],
        "expires_at": now + timedelta(seconds=PAYMENT_TTL_SECONDS),
        "used": False,
    }

    block = append_audit_block(
        record["tx_id"], f"PAYMENT_TOKEN_MINTED_60S:{record['item_name']}", record["amount_gel"], "ALLOW"
    )
    return {
        "status": "APPROVED",
        "tx_id": record["tx_id"],
        "product_id": record["product_id"],
        "item_name": record["item_name"],
        "amount_gel": record["amount_gel"],
        "user_email": record["user_email"],
        "payment_auth_token": payment_auth_token,
        "audit_block": block,
    }


@app.post("/authorize-gateway-token/{payment_auth_token}")
def consume_one_minute_payment_token(payment_auth_token: str):
    """ამოწმებს 1-წუთიან (60 წმ) ერთჯერად Firewall -> Gateway ტოკენს."""
    tok = PAYMENT_TOKENS.get(payment_auth_token)
    if not tok:
        raise HTTPException(status_code=404, detail="არავალიდური Payment ტოკენი")
    if tok["used"]:
        raise HTTPException(status_code=400, detail="Payment ტოკენი უკვე გამოყენებულია")
    if datetime.now(timezone.utc) > tok["expires_at"]:
        tok["used"] = True
        append_audit_block(tok["tx_id"], "PAYMENT_TOKEN_1MIN_EXPIRED", tok["amount_gel"], "BLOCK")
        raise HTTPException(status_code=410, detail="1-წუთიანი გადახდის ავტორიზაციის ტოკენი ამოიწურა")

    tok["used"] = True
    CURRENT_MANDATE["spent_today"] = float(CURRENT_MANDATE["spent_today"]) + float(tok["amount_gel"])
    block = append_audit_block(tok["tx_id"], f"SANDBOX_PAID_RECEIPT_SENT:{tok['item_name']}", tok["amount_gel"], "ALLOW")

    if tok["user_email"]:
        send_email(
            tok["user_email"],
            f"GE-Guard Pay: ქვითარი — {tok['item_name']} შეძენილია!",
            (
                f"გილოცავთ! თქვენი შეკვეთა წარმატებით შესრულდა Sandbox გარემოში.\n\n"
                f"პროდუქტი: {tok['item_name']}\n"
                f"გადახდილი თანხა: {tok['amount_gel']:.2f} ₾\n"
                f"ტრანზაქციის ID: {tok['tx_id']}\n"
                f"SHA-256 აუდიტის ჰეში: {block['hash']}\n"
            ),
        )
    return {"paid": True, "tx_id": tok["tx_id"], "audit_block": block}


@app.get("/tx-status/{tx_id}")
def get_tx_status(tx_id: str):
    record = CART_MANDATES.get(tx_id)
    if not record:
        raise HTTPException(status_code=404, detail="ტრანზაქცია ვერ მოიძებნა")
    if record["status"] == "PENDING" and datetime.now(timezone.utc) > record["expires_at"]:
        record["status"] = "EXPIRED"
        append_audit_block(tx_id, f"EMAIL_TOKEN_EXPIRED:{record['item_name']}", record["amount_gel"], "BLOCK")
    return {
        "tx_id": tx_id,
        "status": record["status"],
        "item_name": record["item_name"],
        "amount_gel": record["amount_gel"],
    }


@app.post("/audit/append")
def external_audit(tx_id: str, action: str, amount_gel: float, decision: str):
    return append_audit_block(tx_id, action, amount_gel, decision)


@app.get("/audit-chain")
def get_audit_chain():
    valid = all(AUDIT_CHAIN[i]["prev_hash"] == AUDIT_CHAIN[i - 1]["hash"] for i in range(1, len(AUDIT_CHAIN)))
    return {"valid": valid, "length": len(AUDIT_CHAIN), "blocks": AUDIT_CHAIN}


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8002)