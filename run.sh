#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# ძველი 8000 პორტის პროცესის გათავისუფლება თუ დარჩა
fuser -k 8000/tcp >/dev/null 2>&1 || true
fuser -k 5173/tcp >/dev/null 2>&1 || true
pkill -f "vite" >/dev/null 2>&1 || true

# Python / venv-ის ავტომატური პოვნა
if [ -x "$ROOT_DIR/backend/.venv/bin/uvicorn" ]; then
  UVICORN_CMD=("$ROOT_DIR/backend/.venv/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 --reload)
elif [ -x "$ROOT_DIR/backend/venv/bin/uvicorn" ]; then
  UVICORN_CMD=("$ROOT_DIR/backend/venv/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 --reload)
elif [ -x "$ROOT_DIR/.venv/bin/uvicorn" ]; then
  UVICORN_CMD=("$ROOT_DIR/.venv/bin/uvicorn" main:app --host 0.0.0.0 --port 8000 --reload)
else
  UVICORN_CMD=(python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload)
fi

# Frontend dependencies-ის გადამოწმება
if [ -d "$ROOT_DIR/frontend" ]; then
  (
    cd "$ROOT_DIR/frontend"
    if [ ! -d "node_modules" ]; then
      npm install
    fi
  )
fi

cleanup() {
  kill 0 >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

# Backend-ის გაშვება
(
  cd "$ROOT_DIR/backend"
  exec "${UVICORN_CMD[@]}"
) &

# Frontend-ის გაშვება
if [ -d "$ROOT_DIR/frontend" ]; then
  (
    cd "$ROOT_DIR/frontend"
    exec npm run dev -- --host 0.0.0.0
  ) &
fi

wait
