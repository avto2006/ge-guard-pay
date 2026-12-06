import hashlib
import hmac
import json
import math
import os
import sqlite3
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import HTTPException, Request

MAX_EVIDENCE_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


class OrchestratorStore:
    """Persistent SQLite store + security guard + verifiable dispute evidence bundle generator."""

    def __init__(
        self,
        db_path: Optional[Path] = None,
        max_requests_per_min: int = 90,
    ) -> None:
        self.db_path = db_path or Path(
            os.getenv("GE_GUARD_MAIN_DB", str(Path(__file__).resolve().parent / "orchestrator_state.db"))
        )
        self.max_requests_per_min = max_requests_per_min
        self._rate_buckets: dict[str, deque[float]] = defaultdict(deque)
        self._secret = os.getenv("GE_GUARD_DISPUTE_SECRET", "ge-guard-v2-dispute-hmac").encode("utf-8")
        self._init_db()

    def _conn(self) -> sqlite3.Connection:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(self.db_path), timeout=10.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._conn() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS orders (
                    tx_id TEXT PRIMARY KEY,
                    tbc_pay_id TEXT,
                    merchant TEXT,
                    item_name TEXT,
                    category TEXT,
                    amount_gel REAL,
                    status TEXT,
                    created_at TEXT,
                    payload_json TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS disputes (
                    dispute_id TEXT PRIMARY KEY,
                    tx_id TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    report_json TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS idempotency_keys (
                    idem_key TEXT PRIMARY KEY,
                    response_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()

    def check_rate_limit(self, request: Request) -> None:
        client = request.client.host if request.client else "local"
        now = time.time()
        q = self._rate_buckets[client]
        while q and (now - q[0]) > 60.0:
            q.popleft()
        if len(q) >= self.max_requests_per_min:
            raise HTTPException(status_code=429, detail="Too many requests. Rate limit reached.")
        q.append(now)

    def get_idempotent_response(self, idem_key: Optional[str]) -> Optional[dict[str, Any]]:
        if not idem_key:
            return None
        with self._conn() as conn:
            row = conn.execute(
                "SELECT response_json FROM idempotency_keys WHERE idem_key = ?",
                (idem_key.strip()[:128],),
            ).fetchone()
            return json.loads(row["response_json"]) if row else None

    def save_idempotent_response(self, idem_key: Optional[str], payload: dict[str, Any]) -> None:
        if not idem_key:
            return
        with self._conn() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO idempotency_keys (idem_key, response_json, created_at)
                VALUES (?, ?, ?)
                """,
                (idem_key.strip()[:128], json.dumps(payload, ensure_ascii=False), datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()

    def upsert_order(self, order: dict[str, Any]) -> None:
        tx_id = str(order.get("tx_id") or "").strip()
        if not tx_id:
            return
        amt_raw = float(order.get("amount_gel") or 0.0)
        safe_amt = round(amt_raw, 2) if math.isfinite(amt_raw) else 0.0
        with self._conn() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO orders
                (tx_id, tbc_pay_id, merchant, item_name, category, amount_gel, status, created_at, payload_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tx_id,
                    str(order.get("tbc_pay_id") or ""),
                    str(order.get("merchant") or ""),
                    str(order.get("item_name") or ""),
                    str(order.get("category") or ""),
                    safe_amt,
                    str(order.get("status") or ""),
                    str(order.get("created_at") or datetime.now(timezone.utc).isoformat()),
                    json.dumps(order, ensure_ascii=False),
                ),
            )
            conn.commit()

    def list_orders(self, limit: int = 100) -> list[dict[str, Any]]:
        safe_limit = max(1, min(limit, 500))
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT payload_json FROM orders ORDER BY rowid DESC LIMIT ?",
                (safe_limit,),
            ).fetchall()
        return [json.loads(r["payload_json"]) for r in reversed(rows)]

    def find_order(self, ref: Optional[str]) -> Optional[dict[str, Any]]:
        if not ref:
            return None
        needle = ref.strip()
        with self._conn() as conn:
            row = conn.execute(
                "SELECT payload_json FROM orders WHERE tx_id = ? OR tbc_pay_id = ? LIMIT 1",
                (needle, needle),
            ).fetchone()
            return json.loads(row["payload_json"]) if row else None

    def validate_image_evidence(self, image_bytes: Optional[bytes]) -> bytes:
        raw = image_bytes or b""
        if len(raw) == 0:
            raise HTTPException(status_code=400, detail="Evidence image file is empty.")
        if len(raw) > MAX_EVIDENCE_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Evidence image exceeds maximum allowed size (10 MB).")
        return raw

    def build_and_save_dispute(
        self,
        *,
        ref: Optional[str],
        matched_order: Optional[dict[str, Any]],
        amount_gel: float,
        confidence: float,
        suspicious_text: bool,
        verdict_ka: str,
        filename: Optional[str],
        image_bytes: bytes,
        conversation_context: Optional[list[dict[str, Any]]] = None,
    ) -> dict[str, Any]:
        raw_bytes = self.validate_image_evidence(image_bytes)
        safe_amt = round(float(amount_gel), 2) if math.isfinite(float(amount_gel)) else 0.0
        safe_conf = round(float(confidence), 2) if math.isfinite(float(confidence)) else 0.0
        dispute_id = f"DSP-{uuid.uuid4().hex[:8].upper()}"
        created_at = datetime.now(timezone.utc).isoformat()
        photo_sha256 = hashlib.sha256(raw_bytes).hexdigest()

        core = {
            "dispute_id": dispute_id,
            "created_at": created_at,
            "tx_id": (matched_order or {}).get("tx_id") or (ref or "N/A"),
            "tbc_pay_id": (matched_order or {}).get("tbc_pay_id") or "N/A",
            "merchant": (matched_order or {}).get("merchant") or "Georgian Merchant",
            "item_name": (matched_order or {}).get("item_name") or "უცნობი პროდუქტი",
            "category": (matched_order or {}).get("category") or "General",
            "amount_gel": safe_amt,
            "ai_vision_verdict": {
                "approved": False,
                "confidence": safe_conf,
                "suspicious_text_detected": bool(suspicious_text),
                "reason_ka": verdict_ka,
            },
            "evidence": {
                "photo": {
                    "filename": filename or "evidence.jpg",
                    "size_bytes": len(raw_bytes),
                    "sha256": photo_sha256,
                },
                "order_details": matched_order or {},
                "conversation_history": conversation_context or [],
            },
        }
        canonical = json.dumps(core, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        bundle_sha256 = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        signature = hmac.new(self._secret, canonical.encode("utf-8"), hashlib.sha256).hexdigest()

        full_report = {
            **core,
            "integrity": {
                "algorithm": "HMAC-SHA256",
                "bundle_sha256": bundle_sha256,
                "signature": signature,
            },
            "evidence_summary": (
                f"ფოტო: {filename or 'evidence.jpg'} ({len(raw_bytes)} B, SHA-256: {photo_sha256[:12]}...) | "
                f"შეკვეთა: {core['tx_id']} | კონტექსტი: {len(conversation_context or [])} ჩანაწერი"
            ),
        }

        with self._conn() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO disputes (dispute_id, tx_id, created_at, report_json) VALUES (?, ?, ?, ?)",
                (dispute_id, core["tx_id"], created_at, json.dumps(full_report, ensure_ascii=False)),
            )
            conn.commit()

        return full_report

    def verify_dispute_signature(self, report: dict[str, Any]) -> bool:
        integrity = report.get("integrity") or {}
        sig = str(integrity.get("signature") or "")
        if not sig:
            return False
        core = {k: v for k, v in report.items() if k not in ("integrity", "evidence_summary")}
        canonical = json.dumps(core, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        expected = hmac.new(self._secret, canonical.encode("utf-8"), hashlib.sha256).hexdigest()
        return hmac.compare_digest(sig, expected)

    def list_disputes(self, limit: int = 50) -> list[dict[str, Any]]:
        safe_limit = max(1, min(limit, 200))
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT report_json FROM disputes ORDER BY rowid DESC LIMIT ?",
                (safe_limit,),
            ).fetchall()
        return [json.loads(r["report_json"]) for r in reversed(rows)]