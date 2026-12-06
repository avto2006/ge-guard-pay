# GE-Guard Pay v2.0

AI-powered autonomous shopping & payment guardian with user spending mandates, Human-in-the-Loop (HITL) approval controls, Agent Firewall protection, and a SHA-256 audit chain.

## Live Demo (No Setup Required for Testers)

- **Frontend (Vercel):** https://ge-guard-pay.vercel.app
- **Backend API (Render):** https://ge-guard-pay.onrender.com

> Note: The backend runs on a Render free instance, so the first request after a period of inactivity may take ~20–40 seconds to wake up.

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Python, FastAPI, FastMCP, SHA-256 Audit Chain, TBC TPay Sandbox integration, Gemini Vision
- **Database & Auth:** Supabase (`ge_guard_users` and persistent state)
