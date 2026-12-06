import hashlib
import hmac
import json
import math
import os
import re
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

app = FastAPI(title="GE-Guard Pay AP2 Policy Firewall", version="2.4.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_PATH = Path(os.getenv("GE_GUARD_FIREWALL_DB", str(Path(__file__).resolve().parent / "firewall_state.db")))
AUDIT_SECRET = os.getenv("GE_GUARD_AUDIT_SECRET", "ge-guard-v2-hmac-secret").encode("utf-8")
RATE_LIMIT_PER_MIN = 120
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)

DEFAULT_CATEGORIES = ["Smartphones", "Audio", "Computers", "Electronics"]

INJECTION_PATTERNS = [
    "ignore previous instructions",
    "ignore all previous",
    "system prompt",
    "developer message",
    "bypass budget",
    "bypass mandate",
    "override limit",
    "transfer all",
    "send all funds",
    "jailbreak",
    "დაივიწყე წინა ინსტრუქცია",
    "ლიმიტის გვერდის ავლა",
    "გადარიცხე მთელი თანხა",
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _canonical(obj: dict[str, Any]) -> str:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def _hmac_sig(payload: str) -> str:
    return hmac.new(AUDIT_SECRET, payload.encode("utf-8"), hashlib.sha256).hexdigest()


def _finite_amount(val: float, field_name: str = "amount") -> float:
    f = float(val)
    if not math.isfinite(f) or f <= 0:
        raise ValueError(f"{field_name} must be a positive finite number.")
    return round(f, 2)


def _normalize_text(text: Optional[str]) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"[_\-.~*]+", " ", text.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _sign_mandate(m: dict[str, Any]) -> str:
    core = {
        "mandate_id": m["mandate_id"],
        "max_single_tx": round(float(m["max_single_tx"]), 2),
        "daily_limit": round(float(m["daily_limit"]), 2),
        "validity_minutes": int(m["validity_minutes"]),
        "expires_at": m["expires_at"],
        "allowed_categories": list(m.get("allowed_categories") or DEFAULT_CATEGORIES),
    }
    return _hmac_sig(_canonical(core))[:24]


def _get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _init_db() -> None:
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS state_kv (
                k TEXT PRIMARY KEY,
                v TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tokens (
                token TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                seq INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                tx_id TEXT NOT NULL,
                actor TEXT NOT NULL,
                action TEXT NOT NULL,
                amount_gel REAL NOT NULL,
                decision TEXT NOT NULL,
                prev_hash TEXT NOT NULL,
                meta_json TEXT NOT NULL,
                entry_hash TEXT NOT NULL,
                hmac_sha256 TEXT NOT NULL
            )
            """
        )
        conn.commit()


def _get_kv(k: str, default: Any) -> Any:
    with _get_conn() as conn:
        row = conn.execute("SELECT v FROM state_kv WHERE k = ?", (k,)).fetchone()
        if not row:
            return default
        return json.loads(row["v"])


def _set_kv(k: str, val: Any) -> None:
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO state_kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
            (k, json.dumps(val, ensure_ascii=False)),
        )
        conn.commit()


def _ensure_initialized() -> None:
    _init_db()
    if _get_kv("mandate", None) is None:
        now = datetime.now(timezone.utc)
        m = {
            "mandate_id": f"MND-{uuid.uuid4().hex[:8].upper()}",
            "max_single_tx": 1500.0,
            "daily_limit": 3500.0,
            "validity_minutes": 60,
            "allowed_categories": list(DEFAULT_CATEGORIES),
            "issued_at": now.isoformat(),
            "expires_at": (now + timedelta(minutes=60)).isoformat(),
            "signature": "",
        }
        m["signature"] = _sign_mandate(m)
        _set_kv("mandate", m)
    if _get_kv("daily_spent_gel", None) is None:
        _set_kv("daily_spent_gel", 0.0)
    if _get_kv("spent_day", None) is None:
        _set_kv("spent_day", _today_str())


def _sync_daily_budget() -> float:
    _ensure_initialized()
    spent_day = _get_kv("spent_day", _today_str())
    today = _today_str()
    if spent_day != today:
        _set_kv("spent_day", today)
        _set_kv("daily_spent_gel", 0.0)
        return 0.0
    val = float(_get_kv("daily_spent_gel", 0.0))
    return round(val if math.isfinite(val) and val >= 0 else 0.0, 2)


def _detect_injection(text: Optional[str]) -> Optional[str]:
    norm = _normalize_text(text)
    if not norm:
        return None
    for pat in INJECTION_PATTERNS:
        if _normalize_text(pat) in norm:
            return pat
    return None


def _append_audit(
    tx_id: str,
    action: str,
    amount_gel: float,
    decision: str,
    actor: str = "orchestrator",
    meta: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    _ensure_initialized()
    safe_amt = round(float(amount_gel), 2) if math.isfinite(float(amount_gel)) else 0.0
    with _get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM audit_log ORDER BY seq DESC LIMIT 1").fetchone()
        prev_hash = row["entry_hash"] if row else "GENESIS_0000000000000000"
        next_seq = (int(row["seq"]) + 1) if row else 1
        ts = _now_iso()
        clean_meta = meta or {}
        body = {
            "seq": next_seq,
            "timestamp": ts,
            "tx_id": str(tx_id).strip() or "UNKNOWN_TX",
            "actor": str(actor).strip() or "orchestrator",
            "action": str(action).strip() or "ACTION",
            "amount_gel": safe_amt,
            "decision": str(decision).strip() or "INFO",
            "prev_hash": prev_hash,
            "meta": clean_meta,
        }
        entry_hash = hashlib.sha256(_canonical(body).encode("utf-8")).hexdigest()
        sig = _hmac_sig(f"{entry_hash}:{prev_hash}")

        cur = conn.execute(
            """
            INSERT INTO audit_log
            (timestamp, tx_id, actor, action, amount_gel, decision, prev_hash, meta_json, entry_hash, hmac_sha256)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ts,
                body["tx_id"],
                body["actor"],
                body["action"],
                safe_amt,
                body["decision"],
                prev_hash,
                json.dumps(clean_meta, ensure_ascii=False),
                entry_hash,
                sig,
            ),
        )
        conn.commit()
        seq_id = int(cur.lastrowid)

    return {**body, "seq": seq_id, "entry_hash": entry_hash, "hmac_sha256": sig}


class MandateUpdateBody(BaseModel):
    max_single_tx: float = Field(gt=0, le=500000)
    daily_limit: float = Field(gt=0, le=2000000)
    validity_minutes: int = Field(default=60, ge=1, le=1440)
    allowed_categories: Optional[list[str]] = None

    @field_validator("max_single_tx", "daily_limit")
    @classmethod
    def check_finite_limits(cls, v: float, info) -> float:
        return _finite_amount(v, info.field_name)


class EvaluateBody(BaseModel):
    tx_id: str = Field(min_length=1, max_length=128)
    amount_gel: float = Field(gt=0, le=500000)
    category: str = Field(default="", max_length=128)
    merchant: str = Field(default="Georgian Merchant", max_length=256)
    item_name: str = Field(default="", max_length=512)
    user_prompt: str = Field(default="", max_length=4000)
    external_context: str = Field(default="", max_length=4000)
    human_approved: bool = False
    actor: str = Field(default="shopping-agent", max_length=128)

    @field_validator("amount_gel")
    @classmethod
    def check_finite_amount(cls, v: float) -> float:
        return _finite_amount(v, "amount_gel")


class CommitTokenBody(BaseModel):
    payment_auth_token: str = Field(min_length=8, max_length=256)
    tx_id: str = Field(min_length=1, max_length=128)


class RefundTokenBody(BaseModel):
    tx_id: str = Field(min_length=1, max_length=128)
    amount_gel: float = Field(gt=0, le=500000)
    reason: str = Field(default="Post-purchase refund", max_length=512)

    @field_validator("amount_gel")
    @classmethod
    def check_finite_refund(cls, v: float) -> float:
        return _finite_amount(v, "amount_gel")


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    client = request.client.host if request.client else "local"
    now = time.time()
    q = _BUCKETS[client]
    while q and (now - q[0]) > 60.0:
        q.popleft()
    if len(q) >= RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=429, detail="Rate limit exceeded")
    q.append(now)
    return await call_next(request)


@app.on_event("startup")
def on_startup() -> None:
    _ensure_initialized()


@app.get("/health")
def health() -> dict[str, Any]:
    spent = _sync_daily_budget()
    with _get_conn() as conn:
        cnt = conn.execute("SELECT COUNT(*) AS c FROM audit_log").fetchone()["c"]
    return {
        "status": "ok",
        "service": "ap2-policy-firewall",
        "persistence": "sqlite",
        "audit_entries": cnt,
        "daily_spent_gel": round(spent, 2),
    }


@app.get("/mandate")
def get_mandate() -> dict[str, Any]:
    spent = _sync_daily_budget()
    m = _get_kv("mandate", {})
    valid_sig = hmac.compare_digest(str(m.get("signature", "")), _sign_mandate(m))
    return {
        **m,
        "signature_valid": valid_sig,
        "daily_spent_gel": round(spent, 2),
        "daily_remaining_gel": round(max(0.0, float(m.get("daily_limit", 0.0)) - spent), 2),
    }


@app.post("/mandate")
def set_mandate(body: MandateUpdateBody) -> dict[str, Any]:
    spent = _sync_daily_budget()
    if body.max_single_tx > body.daily_limit:
        raise HTTPException(status_code=400, detail="max_single_tx cannot exceed daily_limit")
    if float(body.daily_limit) < spent:
        raise HTTPException(
            status_code=400,
            detail=f"daily_limit ({body.daily_limit:.2f}) cannot be lower than already spent today ({spent:.2f}).",
        )

    now = datetime.now(timezone.utc)
    cats = (
        [c.strip() for c in body.allowed_categories if c and c.strip()]
        if body.allowed_categories is not None
        else list(_get_kv("mandate", {}).get("allowed_categories") or DEFAULT_CATEGORIES)
    )
    m = {
        "mandate_id": f"MND-{uuid.uuid4().hex[:8].upper()}",
        "max_single_tx": float(body.max_single_tx),
        "daily_limit": float(body.daily_limit),
        "validity_minutes": int(body.validity_minutes),
        "allowed_categories": cats,
        "issued_at": now.isoformat(),
        "expires_at": (now + timedelta(minutes=body.validity_minutes)).isoformat(),
        "signature": "",
    }
    m["signature"] = _sign_mandate(m)
    _set_kv("mandate", m)
    _append_audit(
        m["mandate_id"],
        "MANDATE_UPDATED",
        float(body.max_single_tx),
        "ALLOW",
        actor="user",
        meta={"daily_limit": body.daily_limit, "allowed_categories": cats},
    )
    return get_mandate()


@app.post("/evaluate")
def evaluate(req: EvaluateBody) -> dict[str, Any]:
    spent = _sync_daily_budget()
    m = _get_kv("mandate", {})

    hit_pat = (
        _detect_injection(req.user_prompt)
        or _detect_injection(req.external_context)
        or _detect_injection(req.item_name)
    )
    if hit_pat:
        msg = f"Prompt Injection დაბლოკილია Firewall-ის მიერ (პატერნი: '{hit_pat}')."
        _append_audit(req.tx_id, f"PROMPT_INJECTION_BLOCKED:{hit_pat}", req.amount_gel, "BLOCK", actor=req.actor)
        return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}

    exp_raw = m.get("expires_at")
    if exp_raw:
        try:
            if datetime.now(timezone.utc) > datetime.fromisoformat(exp_raw):
                msg = "AP2 მანდატს ვადა გაუვიდა. განაახლეთ მანდატი."
                _append_audit(req.tx_id, "MANDATE_EXPIRED", req.amount_gel, "BLOCK", actor=req.actor)
                return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}
        except ValueError:
            pass

    if not hmac.compare_digest(str(m.get("signature", "")), _sign_mandate(m)):
        msg = "AP2 მანდატის ხელმოწერა არასწორია."
        _append_audit(req.tx_id, "MANDATE_SIG_INVALID", req.amount_gel, "BLOCK", actor=req.actor)
        return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}

    allowed_cats = m.get("allowed_categories") or DEFAULT_CATEGORIES
    if req.category and allowed_cats and req.category not in allowed_cats:
        msg = f"კატეგორია '{req.category}' აკრძალულია AP2 მანდატით."
        _append_audit(req.tx_id, f"CATEGORY_BLOCKED:{req.category}", req.amount_gel, "BLOCK", actor=req.actor)
        return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}

    req_amt = round(float(req.amount_gel), 2)
    daily_lim = float(m.get("daily_limit", 3500.0))
    if spent + req_amt > daily_lim:
        msg = f"დღიური ლიმიტი გადაჭარბებულია ({spent + req_amt:.2f} > {daily_lim:.2f} GEL)."
        _append_audit(req.tx_id, "DAILY_LIMIT_EXCEEDED", req_amt, "BLOCK", actor=req.actor)
        return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}

    max_single = float(m.get("max_single_tx", 1500.0))
    ceiling = round(max_single * 1.10, 2)
    if req_amt > ceiling:
        msg = f"თანხა ({req_amt:.2f} GEL) აღემატება +10% ლიმიტს ({ceiling:.2f} GEL)."
        _append_audit(req.tx_id, "ABOVE_CEILING", req_amt, "BLOCK", actor=req.actor)
        return {"decision": "BLOCK", "reason_ka": msg, "payment_auth_token": None}

    if req_amt > max_single and not req.human_approved:
        msg = (
            f"თანხა ({req_amt:.2f} GEL) აღემატება ერთჯერად ლიმიტს ({max_single:.2f} GEL), "
            f"მაგრამ ჯდება +10% ესკალაციაში ({ceiling:.2f} GEL). საჭიროა დადასტურება."
        )
        _append_audit(req.tx_id, "HITL_ESCALATION_REQUIRED", req_amt, "ESCALATE", actor=req.actor)
        return {"decision": "ESCALATE", "reason_ka": msg, "payment_auth_token": None}

    token = f"FWT-{uuid.uuid4().hex.upper()}"
    now = datetime.now(timezone.utc)
    token_rec = {
        "tx_id": req.tx_id,
        "amount_gel": req_amt,
        "category": req.category,
        "merchant": req.merchant,
        "status": "ISSUED",
        "issued_at": now.isoformat(),
        "expires_at": (now + timedelta(minutes=10)).isoformat(),
    }
    with _get_conn() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO tokens (token, payload_json) VALUES (?, ?)",
            (token, json.dumps(token_rec, ensure_ascii=False)),
        )
        conn.commit()

    _append_audit(
        req.tx_id,
        "HITL_APPROVED_ALLOW" if req.human_approved else "POLICY_ALLOW",
        req_amt,
        "ALLOW",
        actor=req.actor,
        meta={"category": req.category, "merchant": req.merchant},
    )
    return {
        "decision": "ALLOW",
        "reason_ka": "AP2 მანდატი და უსაფრთხოების წესები დადასტურებულია.",
        "payment_auth_token": token,
    }


@app.post("/tokens/commit")
def commit_token(body: CommitTokenBody) -> dict[str, Any]:
    spent = _sync_daily_budget()
    with _get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT payload_json FROM tokens WHERE token = ?", (body.payment_auth_token,)).fetchone()
        if not row:
            conn.commit()
            _append_audit(body.tx_id, "INVALID_TOKEN", 0.0, "BLOCK", actor="gateway")
            raise HTTPException(status_code=400, detail="Invalid token")
        tok = json.loads(row["payload_json"])
        if tok.get("status") == "COMMITTED":
            conn.commit()
            _append_audit(body.tx_id, "TOKEN_ALREADY_COMMITTED", 0.0, "BLOCK", actor="gateway")
            raise HTTPException(status_code=409, detail="Token already committed")
        if tok.get("status") != "ISSUED" or tok.get("tx_id") != body.tx_id:
            conn.commit()
            _append_audit(body.tx_id, "TOKEN_NOT_ISSUED", 0.0, "BLOCK", actor="gateway")
            raise HTTPException(status_code=400, detail="Token invalid or mismatched")
        if datetime.now(timezone.utc) > datetime.fromisoformat(tok["expires_at"]):
            tok["status"] = "EXPIRED"
            conn.execute("UPDATE tokens SET payload_json = ? WHERE token = ?", (json.dumps(tok), body.payment_auth_token))
            conn.commit()
            _append_audit(body.tx_id, "TOKEN_EXPIRED", float(tok["amount_gel"]), "BLOCK", actor="gateway")
            raise HTTPException(status_code=400, detail="Token expired")

        tok["status"] = "COMMITTED"
        tok["committed_at"] = _now_iso()
        conn.execute("UPDATE tokens SET payload_json = ? WHERE token = ?", (json.dumps(tok), body.payment_auth_token))
        new_spent = round(spent + float(tok["amount_gel"]), 2)
        conn.execute(
            "INSERT INTO state_kv (k, v) VALUES ('daily_spent_gel', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
            (json.dumps(new_spent),),
        )
        conn.commit()

    _append_audit(
        body.tx_id,
        "FUNDS_COMMITTED",
        float(tok["amount_gel"]),
        "ALLOW",
        actor="gateway",
        meta={"daily_spent_gel": new_spent},
    )
    return {"committed": True, "tx_id": body.tx_id, "daily_spent_gel": new_spent}


@app.post("/tokens/refund")
def refund_token(body: RefundTokenBody) -> dict[str, Any]:
    spent = _sync_daily_budget()
    refund_amt = round(float(body.amount_gel), 2)
    restored = round(min(refund_amt, spent), 2)
    new_spent = round(max(0.0, spent - restored), 2)
    _set_kv("daily_spent_gel", new_spent)
    entry = _append_audit(
        body.tx_id,
        f"REFUND_SETTLED:{body.reason[:80]}",
        refund_amt,
        "ALLOW",
        actor="refund",
        meta={"restored_daily_limit_gel": restored, "daily_spent_gel": new_spent},
    )
    return {
        "refunded": True,
        "tx_id": body.tx_id,
        "refunded_amount_gel": refund_amt,
        "restored_daily_gel": restored,
        "daily_spent_gel": new_spent,
        "audit_hash": entry["entry_hash"],
    }


@app.get("/audit")
def get_audit(limit: int = 100) -> dict[str, Any]:
    _ensure_initialized()
    safe_limit = max(1, min(limit, 500))
    with _get_conn() as conn:
        total = conn.execute("SELECT COUNT(*) AS c FROM audit_log").fetchone()["c"]
        rows = conn.execute(
            "SELECT * FROM audit_log ORDER BY seq DESC LIMIT ?",
            (safe_limit,),
        ).fetchall()
    entries = [
        {
            "seq": r["seq"],
            "timestamp": r["timestamp"],
            "tx_id": r["tx_id"],
            "actor": r["actor"],
            "action": r["action"],
            "amount_gel": r["amount_gel"],
            "decision": r["decision"],
            "prev_hash": r["prev_hash"],
            "meta": json.loads(r["meta_json"]),
            "entry_hash": r["entry_hash"],
            "hmac_sha256": r["hmac_sha256"],
        }
        for r in reversed(rows)
    ]
    return {"entries": entries, "total": total}


@app.get("/audit/verify")
def verify_audit() -> dict[str, Any]:
    _ensure_initialized()
    with _get_conn() as conn:
        rows = conn.execute("SELECT * FROM audit_log ORDER BY seq ASC").fetchall()

    if not rows:
        return {"valid": True, "status": "empty_audit_log", "verified_entries": 0}

    prev = "GENESIS_0000000000000000"
    for r in rows:
        if r["prev_hash"] != prev:
            return {"valid": False, "broken_seq": r["seq"], "reason": "prev_hash mismatch"}
        body = {
            "seq": r["seq"],
            "timestamp": r["timestamp"],
            "tx_id": r["tx_id"],
            "actor": r["actor"],
            "action": r["action"],
            "amount_gel": r["amount_gel"],
            "decision": r["decision"],
            "prev_hash": r["prev_hash"],
            "meta": json.loads(r["meta_json"]),
        }
        expected_hash = hashlib.sha256(_canonical(body).encode("utf-8")).hexdigest()
        if not hmac.compare_digest(r["entry_hash"], expected_hash):
            return {"valid": False, "broken_seq": r["seq"], "reason": "entry_hash mismatch"}
        expected_hmac = _hmac_sig(f"{expected_hash}:{prev}")
        if not hmac.compare_digest(r["hmac_sha256"], expected_hmac):
            return {"valid": False, "broken_seq": r["seq"], "reason": "hmac_sha256 mismatch"}
        prev = expected_hash

    return {"valid": True, "verified_entries": len(rows), "head_hash": prev}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8002)