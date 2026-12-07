# CHANGELOG.md

All notable changes to RaktaSetu AI are recorded here. Format follows [Keep a Changelog](https://keepachangelog.com/). Versions follow [Semantic Versioning](https://semver.org/).

Update this file with every meaningful change to behaviour, architecture or the API contract.

---

## [Unreleased]

### Planned
- Phase 9 manual human checks (`T9.7` native-speaker review of Odia/Hindi strings, `T9.8` 3–5 person usability test)
- Phase 10 manual end-to-end journeys (`T10.3`), manual failure drill (`T10.4`), and real-phone HTTPS test (`T10.6`)
- Phase 11 submission assets (`T11.1` screenshots/team/license in `README.md`, `T11.3`–`T11.8` demo video, Agent Card PDF, pitch deck, public repo scan)

---

## [0.11.0] - 2026-12-08

CR-001 Automatic Donor Alert Flow (`CR1.1`–`CR1.17`) implemented and verified, replacing hospital-gated donor alerts with safeguarded patient-triggered waves and parallel coordinator review (`ADR-10`).

### Added
- **CR-001 Safeguard & Mock Config (`backend/src/config/alerts.js`, `env.js`, `.env.example`, `GET /api/v1/health`):** configurable wave size (`ALERT_WAVE_SIZE`), radii (`WAVE_RADIUS_KM=10,25,50`), cooldown/wait/expiry timers, 24h donor cap, daily phone/IP limits, and `MOCK_MODE` / `MOCK_SCENARIO` / auto-responder settings exposed on `/api/v1/health`.
- **Wave Matching, Safeguards & Expiry (`safeguards.service.js`, `matching.service.js`, `donorAlert.service.js`, `donorResponse.service.js`, `alertWave.job.js`):**
  - `POST /api/v1/requests/:trackingToken/donor-alerts` (guest-triggered wave alerts with no verification gate), `GET /api/v1/requests/:trackingToken/donor-responses` (patient-safe counts + willing list with `phone` null unless `shareContact` is true), `POST /api/v1/donors/:id/response` (`sharePhoneWithPatient`), and `PATCH /api/v1/requests/:id/review` (`reviewed` / `flagged` cancelling request & expiring alerts).
  - Role-scoped Socket.IO events (`donor:alert`, `alerts:sent`, `donor:response`, `request:flagged`, `alerts:expired`) and `node-cron` alert wave expiry.
- **Mock Dataset, Auto-Responder & Dev Panel (`backend/src/seed/mock/*.json`, `seed.js`, `mockAutoResponder.service.js`, `dev.routes.js`, `frontend/src/components/dev/MockDevPanel.jsx`):** scenario seeding (`no_stock` / `stock_available`) preserving non-mock data, `/api/v1/dev/mock/{simulate-donor-response,reset}` when `MOCK_MODE=true`, and automatic simulated donor replies.
- **CR-001 Frontend & i18n (`FindDonorsView.jsx`, `TrackPage.jsx`, `DonorDashboard.jsx`, `CoordinatorDashboard.jsx`, `RequestDetailView.jsx`, `i18n/{en,hi,or}.json`):** removed hospital-team waiting box, added live willing-donor cards + countdown, unticked donor phone-share opt-in + `"Not yet reviewed by hospital"` badge, coordinator parallel review/flag controls + Donor Alert Panel, and 100% 3-language parity (`449` keys).
- **Documentation & Tests:** updated `PROJECT_CONTEXT.md`, `PRD.md`, `ARCHITECTURE.md` (`ADR-10`), `API_DOCUMENTATION.md`, `UI_UX.md`, `TECH_STACK.md`, and `TASKS.md` (`CR1.1`–`CR1.17`); verified **10/10 backend suites (44/44 tests)** and **10/10 frontend suites (44/44 tests)** (`phase7.aiFlow.test.jsx` fix included) plus clean lint, format, and PWA build.

---

## [0.10.1] - 2026-12-07

### Added
- **STT Model Config & 503 Retry (`backend/src/config/env.js`, `backend/src/services/ai/{speech,extraction,slip}.adapter.js`, `.env.example`):** added `STT_MODEL` configuration support for Groq/OpenAI-compatible Whisper APIs (omitting unsupported `'or'` ISO-639-1 language parameter so Odia auto-detects or falls back cleanly to IndicConformer) and transient HTTP `503` retry handling alongside `429`.
- **Documentation & Submission Prep (`docs/demo-script.md`, `docs/verification-checklist.md`, `docs/manual-verification-checklist.md`, `README.md`):** 3-minute demo video script (`T11.2`), automated + security verification checklist, manual/device checklist (`T9.7`, `T9.8`, `T10.3`, `T10.4`, `T10.6`, `T11.3`–`T11.8`), and finalized local setup/verification instructions in `README.md` (team/license placeholders preserved for user fill-in).

### Verified
- **Phase 10 Automated Audit (`T10.1`, `T10.2`, `T10.5`, `T10.7`, `T10.8`):**
  - `backend/` (`npm test`): 9/9 suites, 38/38 tests passing (`eslint` & `prettier` clean); `frontend/` (`npm test`): 9/9 suites, 40/40 tests passing (`eslint`, `prettier`, & `vite build` PWA clean).
  - Security & privacy audit: `requireAuth` + `requireRole(...)` on all protected routes and Socket.IO rooms, Zod validation + rate limits, zero `console.*` / zero PII in logs, zero secrets in repo or git history, blank `.env.example` & git-ignored `.env`, and 192-bit CSPRNG `trackingToken`.
  - Keyless mock-mode startup (`AI_MOCK_MODE=true`): `GET /api/v1/health` (`200`) and `POST /api/v1/ai/extract` (`200`) verified with zero external keys; all 8 `PRD.md` §11 acceptance criteria verified.

---

## [0.10.0] - 2026-12-07

Phase 9 admin dashboard, data retention job, accessibility, and bundle optimization completed and verified (`T9.1`–`T9.6`, `T9.9`).

### Added
- **Admin Endpoints (`backend/src/{routes,controllers,services,validators}/admin.*`):** `GET /api/v1/admin/pending`, `PATCH /api/v1/admin/approve/:id`, and `GET /api/v1/admin/audit-logs` (`entityId`, `actor`, `action`, `from`, `to`, `page`, `limit`) protected by `requireAuth` + `requireRole('admin')` with `logAudit`.
- **Upload Retention Job (`backend/src/jobs/retention.job.js`, `server.js`):** hourly `node-cron` (`0 * * * *`) `cleanupExpiredUploads` removing expired slip files from disk and `Upload` records past `deleteAfter`.
- **Admin Dashboard & Accessibility (`frontend/src/features/admin/AdminDashboard.jsx`, `App.jsx`, `vite.config.js`):** pending approvals + filterable audit log viewer (`C3`), explicit plain-language one-sentence consent screens with audio, `18px+` body / `56px+` button targets (`UI_UX.md` §30), lazy-loaded role dashboards & `BloodBankMap` (`StaffLayout`, `CoordinatorDashboard`, `DonorDashboard`, `BloodBankDashboard`, `AdminDashboard`), and loading/empty/error states in all views.
- **Tests:** `backend/src/tests/phase9.adminAndRetention.test.js` (9/9 backend suites, 38/38 tests passing) and `frontend/src/test/phase9.adminAndAccessibility.test.jsx` (9/9 frontend suites, 40/40 tests passing).

---

## [0.9.0] - 2026-12-07

Phase 8 resilience, PWA offline drafts, and escalation timers completed and verified (`T8.1`–`T8.9`).

### Added
- **Escalation Job & Service (`backend/src/jobs/escalation.job.js`, `backend/src/services/escalation.service.js`, `server.js`):** per-minute `node-cron` checks against configurable `VERIFY_TIMEOUT_MIN` (`10`) and `DONOR_TIMEOUT_MIN` (`30`), transitioning overdue requests to `escalated`, creating coordinator/admin `Notification`s, writing `AuditLog` (`request.escalated`), emitting `escalation:triggered` / `status:changed`, and attaching `helpline` (`104`) + `nearbyBanks` on patient tracking (`A15`).
- **PWA & Offline Draft Sync (`frontend/vite.config.js`, `frontend/src/offline/{draftsDb,syncService}.js`, `RequestFlow.jsx`, `TrackPage.jsx`):** `VitePWA` manifest + Workbox `generateSW`, Dexie/IndexedDB offline draft storage with orange `"Not sent yet"` badge (`S1`) and automatic online sync (`S2`/`S3`), 4s slow-network notice (`S4`/`S6`–`S8`), and escalated patient view (`A15`).
- **Tests:** `backend/src/tests/phase8.resilience.test.js` and `frontend/src/test/phase8.resilience.test.jsx`.

---

## [0.8.0] - 2026-12-07

Phase 7 AI voice, doctor slip OCR, and helper mode completed and verified (`T7.1`–`T7.14`).

### Added
- **AI Adapters & Routes (`backend/src/services/ai/{speech,extraction,slip}.adapter.js`, `utils/retry.js`, `ai.{routes,controller,validator}.js`, `ai-service/{app.py,requirements.txt}`):**
  - `POST /api/v1/ai/transcribe` (multer temp upload deleted in `finally`, `20`/min/IP `aiRateLimiter`, Whisper Flow with 429 retry/backoff, `ai-service/` IndicConformer Odia fallback, and `AI_MOCK_MODE=true`).
  - `POST /api/v1/ai/extract` (Gemini strict JSON + Zod validation + `422 AI_LOW_CONFIDENCE` on invalid/low confidence + `502 AI_PROVIDER_ERROR`).
  - `POST /api/v1/ai/read-slip` (JPEG/PNG/WebP validation, private `uploads/slips/<uuid><ext>` storage with `Upload.deleteAfter`).
- **Voice, Slip & Helper UI (`frontend/src/components/voice/{MicButton,AudioButton}.jsx`, `features/patient/{SpeakScreen,SlipUploadScreen,HelperModeScreen,RequestFlow}.jsx`, `services/ai.service.js`):** 5-state `MicButton` (`A4`), one-question skip for AI-filled fields, amber `"Please check"` low-confidence highlights on `A7`, pre-recorded clip attempt + `SpeechSynthesis` fallback (`or`/`hi`/`en`), `A6` slip upload, `A10` helper mode with unticked consent saved in `submittedBy`, and `S5` AI-down fallback to buttons.
- **Tests:** `backend/src/tests/phase7.ai.test.js` and `frontend/src/test/phase7.aiFlow.test.jsx`.

---

## [0.7.0] - 2026-12-07

Phase 6 donor registration, consent withdrawal, matching, Web Push, and blood bank dashboard completed and verified (`T6.1`–`T6.13`).

### Added
- **Donor Consent & Matching (`backend/src/{routes,controllers,services,validators}/donor.*`, `config/matching.js`):** `POST /api/v1/donors/register` with three separate `ConsentRecord`s (`contact`, `location`, `notifications`), `PATCH /api/v1/donors/consent` immediate withdrawal + audit, compatibility rules + `2dsphere` proximity + configurable deferral filter (`matching.service.js`), Web Push VAPID alerts with minimum data (`POST /api/v1/donors/push-subscription`), `POST /api/v1/donors/:id/response` emitting `donor:responded`, and `GET /api/v1/donors/matches/:requestId` (coordinator-only tap-to-call view; zero donor phones on patient routes).
- **Inventory & Blood Bank Confirm (`backend/src/routes/inventory.routes.js`, `bloodBank.routes.js`):** `PUT /api/v1/inventory` (server `lastUpdated` + `inventory:updated` Socket.IO event), `GET /api/v1/bloodbanks/mine`, and `POST /api/v1/bloodbanks/requests/:requestId/confirm`.
- **Donor & Blood Bank Dashboards (`frontend/src/features/donor/{DonorRegistrationWizard,DonorDashboard}.jsx`, `features/bloodbank/BloodBankDashboard.jsx`, `features/hospital/RequestDetailView.jsx`, `TrackPage.jsx`):** `B1` unticked consent wizard, `B2` alert response + consent toggles, coordinator `Potential donors` tap-to-call list, `C2` inventory stock grid, and live willing-donor count on `TrackPage`.
- **Tests:** `backend/src/tests/phase6.donorsAndBanks.test.js` and `frontend/src/test/phase6.donorAndBloodBank.test.jsx`.

---

## [0.6.0] - 2026-12-07

Phase 5 real-time Socket.IO and hospital coordinator dashboard completed and verified (`T5.1`–`T5.9`).

### Added
- **Socket.IO Server & Room Auth (`backend/src/config/socket.js`, `backend/src/sockets/index.js`):** JWT (`auth.token`) and guest patient (`auth.trackingToken`) handshake auth, room join authorization (`hospital:<id>`, `bloodbank:<id>`, `donor:<id>`, `request:<token>`), and post-DB-write emission (`request:created`, `request:verified`, `status:changed`).
- **Coordinator Request Endpoints (`backend/src/{routes,controllers,services,validators}/request.*`):** hospital-scoped `GET /api/v1/requests` (urgency-sorted + filters), `GET /api/v1/requests/:id/detail` (with `AuditLog` timeline), `POST /api/v1/requests/:id/verify`, `PATCH /api/v1/requests/:id/status`, and `POST /api/v1/requests/:id/cancel`.
- **Real-Time Client & Coordinator UI (`frontend/src/services/{socket,coordinator}.service.js`, `hooks/useSocket.js`, `features/hospital/{CoordinatorDashboard,RequestDetailView}.jsx`, `pages/TrackPage.jsx`):** reconnect state with authoritative REST re-fetch (`Refreshing...`), live urgency-sorted `C1` list, Verify/Reject/status controls + audit timeline, and live `TrackPage` updates.
- **Tests:** `backend/src/tests/phase5.sockets.test.js` and `frontend/src/test/phase5.coordinatorAndSocket.test.jsx`.

---

## [0.5.0] - 2026-12-07

Phase 4 core request flow (without AI) completed and verified (`T4.1`–`T4.14`).

### Added
- **Request State Machine (`backend/src/services/requestStateMachine.js`):** transition rules across all 12 statuses enforcing `409 CONFLICT` on invalid jumps and gating `donor_search`/`fulfilled` behind verification.
- **Request, Blood Bank & Hospital APIs (`backend/src/{services,controllers,validators,routes}/{request,bloodBank,hospital}.*`, `rateLimit.middleware.js`):**
  - `POST /api/v1/requests` (guest allowed, `5`/hr per IP and per normalized phone -> `429 RATE_LIMITED`, random `base64url` `trackingToken`, status `awaiting_verification`, non-PII `AuditLog`, immediate `bankResults`).
  - `GET /api/v1/requests/:trackingToken` (patient-safe 5-step progress + `willingDonorCount` with zero donor/patient phones; `404 NOT_FOUND` on unknown token).
  - `GET /api/v1/bloodbanks/search` (`$geoNear` + `Inventory` join returning `green`/`yellow`/`red` `stockBadge`, `lastUpdated`, and directions) and `GET /api/v1/hospitals/search` (+ `/:id`).
- **Patient UI Flow (`A1`–`A14`) & Shared Components (`frontend/src/components/{ui,voice,layout}/`, `features/patient/`, `pages/`, `services/request.service.js`, `i18n/{en,hi,or}.json`):** reusable high-contrast UI kit, `PatientLayout` (`🔊 Listen` + `❓ Help` modal), `A1`/`A2` Home & first-time language choice, `A3` method picker, `A5` one-question-at-a-time flow, mandatory `A7` confirmation gate, `A8` separate hospital/patient location (GPS/PIN/district), `A9` unticked consent + phone, `A11` Request sent (only after `201`), `A12` list + lazy-loaded Leaflet OpenStreetMap results with "Reported stock" warning, `A13` donor verification explanation, and `A14` `/track` + `/track/:token`.
- **Tests:** `backend/src/tests/phase4.requests.test.js` (23/23 backend tests passing) and `frontend/src/test/phase4.patientFlow.test.jsx` (20/20 frontend tests passing).

---

## [0.4.0] - 2026-12-07

Phase 3 authentication, RBAC, synthetic user seeds, and frontend login/guard flows completed and verified (`T3.1`–`T3.9`).

### Added
- **Backend Validation & Auth (`backend/src/middleware/validate.middleware.js`, `auth.middleware.js`, `role.middleware.js`, `backend/src/validators/auth.validator.js`):** Zod validation returning `400 VALIDATION_ERROR`, JWT verification (`requireAuth` -> `401 UNAUTHENTICATED`), and RBAC enforcement (`requireRole(...roles)` -> `403 FORBIDDEN`) with non-PII `req.user`.
- **Auth Endpoints & Rate Limits (`backend/src/services/auth.service.js`, `auth.controller.js`, `auth.routes.js`, `rateLimit.middleware.js`):** `POST /api/v1/auth/register` (`bcrypt` cost 10, `donor` auto-approved, staff `pending`, public `admin` blocked `403`), `POST /api/v1/auth/login` (pending staff blocked `403`, SHA-256 `refreshTokenHash` stored), `POST /api/v1/auth/refresh`, `GET /api/v1/auth/me`, and `10` req / `15` min / IP rate limits on login & register (`429 RATE_LIMITED`).
- **Auth Seeds & Env Security (`backend/src/seed/seed.js`, `backend/src/config/env.js`):** synthetic approved `admin`, `coordinator`, and `bloodbank` seed accounts added alongside donors; `env.js` requires production JWT secrets and uses ephemeral per-process secrets in dev/test.
- **Frontend Auth UI & Guards (`frontend/src/pages/LoginPage.jsx`, `DashboardShellPage.jsx`, `ProtectedRoute.jsx`, `services/auth.service.js`, `services/api.js`, `utils/authStorage.js`, `i18n/{en,hi,or}.json`):** multilingual Sign In / Register views, role-based dashboard redirects, wrong-role and guest route guards, automatic single `401` token refresh & retry, and Sign Out.
- **Tests:** `backend/src/tests/phase3.auth.test.js` (17/17 backend tests passing) and `frontend/src/test/phase3.auth.test.jsx` (16/16 frontend tests passing).

---

## [0.3.0] - 2026-12-07

Phase 2 data models, indexes, audit service, synthetic seed, and geo helper completed and verified (`T2.1`–`T2.8`).

### Added
- **Constants & GeoJSON (`backend/src/utils/constants.js`, `backend/src/models/geoPoint.schema.js`):** centralized domain enums matching `API_DOCUMENTATION.md` §1 and shared GeoJSON Point `[lng, lat]` sub-schema.
- **Mongoose Models & Indexes (`backend/src/models/*`):** all 11 models (`User`, `Hospital`, `BloodBank`, `Donor`, `ConsentRecord`, `Inventory`, `BloodRequest`, `DonorMatch`, `Notification`, `Upload`, `AuditLog`) plus `ensureAllIndexes()` with `2dsphere` indexes on location fields (separate `patientLocation` and `hospitalLocation` on `BloodRequest`), unique `BloodRequest.trackingToken`, compound unique `Inventory` (`bloodBankId`, `bloodGroup`, `component`), `AuditLog` (`entityId`, `timestamp`), and `Upload.deleteAfter`.
- **Audit Service (`backend/src/services/audit.service.js`):** reusable `logAudit(...)` recording `actor`, `role`, `action`, `entity`, `entityId`, `before`, `after`, and `timestamp`.
- **Synthetic Seed & Geo Helper (`backend/src/seed/seed.js`, `backend/src/utils/geo.js`):** idempotent `npm run seed` populating synthetic Bhubaneswar/Cuttack hospitals, blood banks, inventory, donors, and consent records; `findNearbyBloodBanks(...)` using MongoDB `$geoNear` returning `distanceKm` sorted nearest-first.
- **Integration Tests (`backend/src/tests/phase2.models.test.js`):** Jest + `mongodb-memory-server` tests covering schema validation, index creation, `logAudit`, idempotent `seed()`, and `$geoNear` distance sorting.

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
