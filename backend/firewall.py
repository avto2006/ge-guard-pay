import hashlib
import hmac
import os
import re
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path
from typing import Optional

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

# ყოველთვის ვტვირთავთ ზუსტად backend/.env ფაილს, საიდანაც არ უნდა გაუშვა სერვერი
ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

HMAC_SECRET = os.getenv("MANDATE_HMAC_SECRET", "ge_guard_super_secret_hmac_2026").encode()


def get_public_base_url() -> str:
    load_dotenv(dotenv_path=ENV_PATH, override=True)
    pub_url = os.getenv("ORCHESTRATOR_PUBLIC_URL", "").strip()
    allow_tunnel = os.getenv("ALLOW_TUNNEL_LINKS", "false").strip().lower() == "true"

    is_tunnel = bool(pub_url and ("loca.lt" in pub_url.lower() or "localtunnel" in pub_url.lower()))

    if pub_url and not (is_tunnel and not allow_tunnel):
        return pub_url.rstrip("/")

    try:
        import socket
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(1)
        s.connect(("8.8.8.8", 80))
        local_ip = s.getsockname()[0]
        s.close()
        if local_ip:
            return f"http://{local_ip}:8000"
    except Exception:
        pass

    return "http://127.0.0.1:8000"


ORCHESTRATOR_PUBLIC_URL = get_public_base_url()
EMAIL_TTL_MINUTES = int(os.getenv("EMAIL_TOKEN_TTL_MINUTES", "10"))
PAYMENT_TTL_SECONDS = int(os.getenv("PAYMENT_TOKEN_TTL_SECONDS", "60"))

app = FastAPI(title="GE-Guard AP2 Policy Firewall", version="2.0")

CURRENT_MANDATE: dict = {}
CART_MANDATES: dict[str, dict] = {}
PAYMENT_TOKENS: dict[str, dict] = {}
AUDIT_CHAIN: list[dict] = []


def get_smtp_creds() -> tuple[str, str]:
    load_dotenv(dotenv_path=ENV_PATH, override=True)
    email = os.getenv("SMTP_EMAIL", "").strip()
    pwd = os.getenv("SMTP_APP_PASSWORD", "").replace(" ", "").strip()
    return email, pwd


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


def send_real_email(recipient: str, subject: str, plain_body: str, html_body: str) -> tuple[bool, str]:
    smtp_email, smtp_pass = get_smtp_creds()
    if not smtp_email or not smtp_pass:
        err = "SMTP_EMAIL ან SMTP_APP_PASSWORD არ არის მითითებული backend/.env ფაილში!"
        print(f"[SMTP CONFIG ERROR] {err}")
        return False, err

    if not recipient:
        return False, "მიმღების ელფოსტა ცარიელია."

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"GE-Guard Pay Security <{smtp_email}>"
    msg["To"] = recipient

    msg.attach(MIMEText(plain_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=10) as server:
            server.login(smtp_email, smtp_pass)
            server.send_message(msg)
        print(f"[SMTP SUCCESS] წერილი რეალურად გაიგზავნა მისამართზე: {recipient}")
        return True, "OK"
    except smtplib.SMTPAuthenticationError:
        err = "Gmail ავტორიზაციის შეცდომა: შეამოწმეთ SMTP_EMAIL და 16-ნიშნა App Password backend/.env-ში."
        print(f"[SMTP AUTH ERROR] {err}")
        return False, err
    except Exception as exc:
        err = f"SMTP გაგზავნის შეცდომა: {exc}"
        print(f"[SMTP ERROR] {err}")
        return False, err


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
    smtp_email, smtp_pass = get_smtp_creds()
    return {
        "status": "ok",
        "service": "ap2_policy_firewall",
        "port": 8002,
        "smtp_ready": bool(smtp_email and smtp_pass),
        "smtp_sender": smtp_email if smtp_email else None,
    }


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

    recipient = req.user_email.strip() or CURRENT_MANDATE.get("user_email", "")
    if recipient:
        CURRENT_MANDATE["user_email"] = recipient

    max_single = float(CURRENT_MANDATE["max_single_tx"])
    daily_limit = float(CURRENT_MANDATE["daily_limit"])
    spent_today = float(CURRENT_MANDATE["spent_today"])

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

    # ვქმნით რეალურ 256-ბიტიან კრიპტოგრაფიულ ტოკენს (10-წუთიანი ვადა)
    raw_email_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_email_token.encode()).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=EMAIL_TTL_MINUTES)

    base_url = get_public_base_url()
    approve_url = f"{base_url}/api/hitl/email-confirm/{raw_email_token}?action=approve"
    reject_url = f"{base_url}/api/hitl/email-confirm/{raw_email_token}?action=reject"

    plain_body = (
        f"GE-Guard Pay — გადახდის დადასტურება\n"
        f"პროდუქტი: {req.item_name}\n"
        f"თანხა: {req.amount_gel:.2f} ₾\n"
        f"ტრანზაქცია: {req.tx_id}\n"
        f"დასადასტურებლად: {approve_url}\n"
        f"უარსაყოფად: {reject_url}\n"
    )

    html_body = f"""
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 20px auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
      <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
        <h2 style="margin: 0; font-size: 18px; color: #10b981;">🛡️ GE-Guard Pay • გადახდის დადასტურება</h2>
        <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">AP2 Cart Mandate • მოქმედებს {EMAIL_TTL_MINUTES} წუთი</p>
      </div>
      <div style="padding: 24px; color: #1e293b;">
        <p style="margin-top: 0; font-size: 14px;">AI ასისტენტი ითხოვს ნებართვას შემდეგი შესყიდვის შესასრულებლად:</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 16px 0;">
          <div style="font-size: 13px; color: #64748b;">პროდუქტი</div>
          <div style="font-size: 16px; font-weight: 700; margin-bottom: 10px;">{req.item_name}</div>
          <div style="font-size: 13px; color: #64748b;">თანხა (TBC Sandbox)</div>
          <div style="font-size: 20px; font-weight: 800; color: #059669; margin-bottom: 10px;">{req.amount_gel:.2f} ₾</div>
          <div style="font-size: 11px; color: #94a3b8; font-family: monospace;">ID: {req.tx_id}</div>
        </div>
        <p style="font-size: 13px; color: #475569; margin-bottom: 20px;">
          აირჩიეთ მოქმედება ქვემოთ მოცემული ღილაკებით (პასუხი ავტომატურად აისახება ჩატში):
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="{approve_url}" style="display: inline-block; background: #059669; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 13px 26px; border-radius: 10px; margin-right: 10px;">
            ✅ დადასტურება
          </a>
          <a href="{reject_url}" style="display: inline-block; background: #e11d48; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 13px 26px; border-radius: 10px;">
            ❌ უარყოფა
          </a>
        </div>
      </div>
    </div>
    """

    email_sent, smtp_msg = send_real_email(
        recipient,
        f"GE-Guard Pay: დაადასტურეთ გადახდა — {req.item_name} ({req.amount_gel:.2f} ₾)",
        plain_body,
        html_body,
    )

    if not email_sent:
        block = append_audit_block(req.tx_id, f"SMTP_DELIVERY_FAILED:{req.item_name}", req.amount_gel, "BLOCK")
        return {
            "decision": "BLOCK",
            "reason_ka": f"⚠️ მეილზე გაგზავნა ვერ მოხერხდა: {smtp_msg}",
            "email_sent": False,
            "audit_block": block,
        }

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

    block = append_audit_block(
        req.tx_id, f"REAL_EMAIL_TOKEN_SENT:{req.item_name}", req.amount_gel, "ESCALATE", req.raw_user_message
    )

    return {
        "decision": "ESCALATE",
        "reason_ka": (
            f"დადასტურების წერილი ორი ღილაკით (✅ დადასტურება / ❌ უარყოფა) რეალურად გაიგზავნა მისამართზე: {recipient}. "
            f"გადახდა შესრულდება მხოლოდ მეილზე დადასტურების შემდეგ (ვადა: {EMAIL_TTL_MINUTES} წუთი)."
        ),
        "token_hash": token_hash,
        "expires_at": expires_at.isoformat(),
        "email_sent": True,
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
        raise HTTPException(status_code=404, detail="დადასტურების ტოკენი ვერ მოიძებნა")

    if record["status"] != "PENDING":
        raise HTTPException(status_code=400, detail=f"ეს მოთხოვნა უკვე დამუშავებულია ({record['status']})")

    if now > record["expires_at"]:
        record["status"] = "EXPIRED"
        append_audit_block(record["tx_id"], f"EMAIL_TOKEN_EXPIRED:{record['item_name']}", record["amount_gel"], "BLOCK")
        raise HTTPException(status_code=410, detail="10-წუთიანი ვადა ამოიწურა — გადახდა გაუქმდა")

    if not req.approved:
        record["status"] = "REJECTED"
        block = append_audit_block(record["tx_id"], f"USER_REJECTED_VIA_EMAIL:{record['item_name']}", record["amount_gel"], "BLOCK")
        return {"status": "REJECTED", "tx_id": record["tx_id"], "item_name": record["item_name"], "audit_block": block}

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
        record["tx_id"], f"EMAIL_APPROVED_MINTED_60S_TOKEN:{record['item_name']}", record["amount_gel"], "ALLOW"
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
    tok = PAYMENT_TOKENS.get(payment_auth_token)
    if not tok:
        raise HTTPException(status_code=404, detail="არავალიდური Payment ტოკენი")
    if tok["used"]:
        raise HTTPException(status_code=400, detail="Payment ტოკენი უკვე გამოყენებულია")
    if datetime.now(timezone.utc) > tok["expires_at"]:
        tok["used"] = True
        append_audit_block(tok["tx_id"], "PAYMENT_TOKEN_1MIN_EXPIRED", tok["amount_gel"], "BLOCK")
        raise HTTPException(status_code=410, detail="1-წუთიანი გადახდის ტოკენი ამოიწურა")

    tok["used"] = True
    CURRENT_MANDATE["spent_today"] = float(CURRENT_MANDATE["spent_today"]) + float(tok["amount_gel"])
    block = append_audit_block(tok["tx_id"], f"TBC_SANDBOX_PAID_RECEIPT:{tok['item_name']}", tok["amount_gel"], "ALLOW")

    if tok["user_email"]:
        receipt_html = f"""
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 20px auto; border: 1px solid #a7f3d0; border-radius: 14px; padding: 24px; background: #ecfdf5;">
          <h3 style="color: #059669; margin-top: 0;">✅ შესყიდვა წარმატებით შესრულდა (TBC Sandbox)</h3>
          <p><b>პროდუქტი:</b> {tok['item_name']}</p>
          <p><b>გადახდილი თანხა:</b> {tok['amount_gel']:.2f} ₾</p>
          <p><b>ტრანზაქციის ID:</b> <code>{tok['tx_id']}</code></p>
          <p style="font-size: 11px; color: #065f46; word-break: break-all;"><b>SHA-256 ჰეში:</b> {block['hash']}</p>
        </div>
        """
        send_real_email(
            tok["user_email"],
            f"GE-Guard Pay: ქვითარი — {tok['item_name']}",
            f"შესყიდულია: {tok['item_name']} ({tok['amount_gel']:.2f} ₾), ID: {tok['tx_id']}",
            receipt_html,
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