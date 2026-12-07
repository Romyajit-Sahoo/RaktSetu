# Phase 0 AI & Infrastructure Early Checks (`docs/ai-checks.md`)

This document tracks the Phase 0 readiness checks (`T0.1`–`T0.5` in `TASKS.md`).

> **Current Mode:** `AI_MOCK_MODE=true` is active by default in local/development configuration so the entire application runs deterministically without external API keys. Live provider checks below remain pending until team API keys and Atlas credentials are supplied in `.env` (never committed).

---

## Phase 0 Checklist (`T0.1` – `T0.5`)

| ID | Check | Status | Notes & Decision |
|---|---|---|---|
| **T0.1** | **MongoDB Atlas M0 cluster** | `[ ]` Pending live key | Create M0 free cluster, DB user, and IP allowlist; place `MONGODB_URI` in `.env` only. Backend `/api/v1/health` reports `db: connected \| disconnected` gracefully without crashing when `MONGODB_URI` is unset. |
| **T0.2** | **Whisper Flow free-tier STT check** | `[ ]` Pending live key | Confirm API access, endpoint (`STT_API_URL`), auth (`STT_API_KEY`), rate limits, and Hindi/English accuracy. `AI_MOCK_MODE=true` is active until keys are supplied. |
| **T0.3** | **Odia speech test & IndicConformer fallback check** | `[ ]` Pending real Odia recordings | Whisper-family models do not reliably support Odia. Test 5–10 short Odia blood-request clips; if primary STT fails on Odia, activate self-hosted AI4Bharat IndicConformer in `ai-service/` (Phase 7 `T7.6`). |
| **T0.4** | **Gemini free-tier extraction check** | `[ ]` Pending live key | Obtain `GEMINI_API_KEY`, set `GEMINI_MODEL`, verify strict JSON extraction (`bloodGroup`, `component`, `units`, `hospital`, `location`, `confidence`) for sample input (`"O positive, 2 units, AIIMS Bhubaneswar"`), and review free-tier limits and data-use terms (synthetic data only). |
| **T0.5** | **Speech provider fallback decision** | `[ ]` Pending decision | Primary adapter: `whisper_flow`; Odia fallback: `ai-service/` (IndicConformer); secondary general Whisper host fallback to be confirmed after `T0.2`/`T0.3`. Meanwhile `AI_MOCK_MODE=true` provides deterministic mock transcripts and extractions. |

---

## Operational Rules (from `AGENTS.md` & `TECH_STACK.md`)

- **No secrets in git:** API keys and connection strings live in `.env` only. `.env.example` contains blank values only.
- **Mock mode always works:** Keep `AI_MOCK_MODE=true` functional at all times for keyless testing and offline demos.
- **Synthetic data only:** Never send real patient or donor personal data to free-tier AI APIs during development or testing.
- **Rate-limit & low-confidence safety:** Handle HTTP 429 with retry/backoff, then fall back to mock mode or manual form. Low AI confidence always asks the user via confirmation cards, never guesses.
