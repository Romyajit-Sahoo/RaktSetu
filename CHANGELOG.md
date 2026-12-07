# CHANGELOG.md

All notable changes to RaktaSetu AI are recorded here. Format follows [Keep a Changelog](https://keepachangelog.com/). Versions follow [Semantic Versioning](https://semver.org/).

Update this file with every meaningful change to behaviour, architecture or the API contract.

---

## [Unreleased]

### Planned
- Data models and seed data (Phase 2)
- Auth and role-based access control
- Patient flow, tracking page and coordinator dashboard
- Donor flow, notifications and blood bank dashboard
- Voice and photo AI features
- Offline drafts, escalation and failure paths
- Admin dashboard, accessibility pass and tests

---

## [0.2.0] - 2026-12-07

Phase 1 project foundation completed and verified (`T1.1`–`T1.10`).

### Added
- **Repository & docs:** initialized Git repository, created full directory layout from `README.md` §9, copied clean root documentation files, added `.gitignore`, blank `.env.example`, `ai-service/README.md` placeholder, and `docs/ai-checks.md` (Phase 0 `T0.1`–`T0.5` checklist with `AI_MOCK_MODE=true` active).
- **Backend foundation (`backend/`):** Express app (`app.js`, `server.js`), env loader (`src/config/env.js`), graceful MongoDB connection (`src/config/db.js`), PII-safe `pino` request logger, central error & 404 handlers, `helmet`, `cors` (via `CLIENT_URL`), base rate limiter (`100 req/min/IP`), `GET /api/v1/health`, ESLint + Prettier, and Jest/Supertest health tests.
- **Frontend foundation (`frontend/`):** Vite + React + Tailwind CSS + PWA shell (`vite-plugin-pwa`), public & protected routing shell, `react-i18next` (`en.json`, `hi.json`, `or.json`) with `LanguageSwitcher` persisted to `localStorage`, Google Fonts (`Noto Sans Odia`, `Noto Sans Devanagari`, `Inter`), `UI_UX.md` §2 design tokens, API client (`src/services/api.js`) + error handler (`src/utils/errorHandler.js`), ESLint + Prettier, and Vitest shell tests.

---

## [0.1.0] - 2026-12-06

Planning and documentation baseline. No application code yet.

### Added
- `README.md`: problem, solution, features, roles, stack, architecture, setup plan
- `PROJECT_CONTEXT.md`: full solution context, decisions, journeys, rules and data model
- `PRD.md`: goals, personas, requirements with IDs, non-functional requirements, acceptance criteria, risks
- `AGENTS.md`: rules for AI coding agents (clean code, reuse, error handling, no hardcoded keys, tests, minimal dependencies, safety and privacy rules)
- `ARCHITECTURE.md`: layers, request and donor flows, AI pipeline, Socket.IO design, security, resilience
- `TECH_STACK.md`: technology list, reasons, approved dependencies, environment variables
- `API_DOCUMENTATION.md`: REST and Socket.IO contract with examples, error codes and access matrix
- `IMPLEMENTATION_PLAN.md`: eleven build phases with "done when" checks, risks and testing strategy
- `CHANGELOG.md`: this file

### Decided
- **Web-only solution.** WhatsApp is dropped. The Meta test number was locked (error 131031), unofficial gateways risk bans, and paid tools are not allowed in Round 1
- **n8n removed.** Express handles all orchestration
- **Four dashboards:** donor, hospital coordinator, blood bank, admin. Patients use public screens with no login
- **AI stack:** Whisper Flow free-tier API for speech and Gemini free-tier API for extraction, each behind a swappable adapter. AI4Bharat IndicConformer is the planned Odia fallback
- **No paid APIs, no TensorFlow.** Free tiers and pretrained models only
- **Hospital verification gates donor alerts**, not blood-bank search
- **Coordinator tap-to-call** is the primary donor contact route. Web push is secondary
- **Confirmation screen** is mandatory before any request is created
- **Tracking by long random token**, never a sequential ID
- **Database:** MongoDB Atlas with 2dsphere indexes. Auth: JWT + bcrypt. Real-time: Socket.IO

### Changed
- Speech provider set to Whisper Flow free tier and extraction to Gemini free tier in `README.md`, `PROJECT_CONTEXT.md`, `PRD.md` and `AGENTS.md`
- `AGENTS.md` gained AI provider rules (keys from environment only, handle HTTP 429 with retry and fallback, no real personal data in free-tier AI during development)
- Environment variables updated: `STT_PROVIDER`, `STT_API_URL`, `STT_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_MOCK_MODE`

### Open items
- Verify Whisper Flow free-tier API access, endpoint, limits and Odia accuracy
- Review Gemini free-tier limits and data-use terms
- Confirm escalation timeout values
- Check event details against the official Unstop listing and attached PDFs
- Fill in team name, members, repo URL and license placeholders in `README.md`
