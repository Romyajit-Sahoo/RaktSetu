# Phase 10 Verification & Acceptance Checklist (`docs/verification-checklist.md`)

Tracks automated and manual verification for `T10.1`–`T10.8` against `PRD.md` §10–11 and `AGENTS.md`.

---

## 1. Automated Suites & Quality Gates (`T10.1`, `T10.2`)

- **Backend tests (`cd backend && npm test`):** 9/9 suites, 38/38 tests passing (`health`, `phase2.models`, `phase3.auth`, `phase4.requests`, `phase5.sockets`, `phase6.donorsAndBanks`, `phase7.ai`, `phase8.resilience`, `phase9.adminAndRetention`).
- **Frontend tests (`cd frontend && npm test`):** 9/9 suites, 40/40 tests passing (`AppShell`, `apiAndError`, `phase3.auth`, `phase4.patientFlow`, `phase5.coordinatorAndSocket`, `phase6.donorAndBloodBank`, `phase7.aiFlow`, `phase8.resilience`, `phase9.adminAndAccessibility`).
- **Lint & Format:** `npm run lint` and `npm run format:check` clean in both `backend/` and `frontend/`.
- **Production PWA Build (`cd frontend && npm run build`):** succeeds and generates `dist/sw.js` + `dist/manifest.webmanifest` (22 precached entries).

---

## 2. Security Audit (`T10.5`)

| Check | Status | Evidence in Codebase |
|---|---|---|
| Role & auth check on every protected route | Verified | `admin.routes.js` (`requireRole('admin')`), `bloodBank.routes.js` (`requireRole('bloodbank')`), `donor.routes.js` (`requireRole('donor')` / `requireRole('coordinator')` on `/matches/:requestId`), `inventory.routes.js` (`requireRole('bloodbank')`), `request.routes.js` (`requireRole('coordinator')` on staff endpoints). |
| Socket.IO handshake & room authorization | Verified | `backend/src/sockets/index.js` verifies JWT or patient `trackingToken` on handshake and enforces `canJoinRoom()` for `hospital:<id>`, `bloodbank:<id>`, `donor:<id>`, and `request:<token>`. |
| No personal data in logs | Verified | `backend/src/utils/logger.js` uses `pino` redaction for `headers`, `body`, `query`, `password`, `token`, `trackingToken`, `phone`, `contactPhone`, `location`, `coordinates`, `transcript`; zero `console.log` calls in `backend/src/`. |
| No hardcoded secrets | Verified | `backend/src/config/env.js` reads all keys from env and generates ephemeral dev/test JWT secrets; `.env.example` contains blank values only; codebase scan found zero API keys or DB credentials. |
| Unguessable tracking tokens | Verified | `generateTrackingToken()` in `backend/src/services/request.service.js` uses `crypto.randomBytes(24).toString('base64url')` (32-char URL-safe token) with a unique MongoDB index. |
| Input validation & rate limits | Verified | Zod schemas enforced via `validate.middleware.js`; rate limiters configured in `rateLimit.middleware.js` (`100/min` base, `10/15min` auth, `5/hr` IP + phone on `POST /requests`, `20/min` on `/ai/*`). |

---

## 3. PRD §11 Acceptance Criteria Review (`T10.8`)

| # | Criterion (`PRD.md` §11) | Status | Implementation & Test Coverage |
|---|---|---|---|
| 1 | Guest opens site, speaks request in Odia/Hindi, confirms, sees blood-bank results without sign-up | Met | `HomePage.jsx` -> `RequestFlow.jsx` (`SpeakScreen.jsx` -> `A7` confirm -> `POST /api/v1/requests` -> `BloodBankResultsView.jsx`), covered by `phase7.aiFlow.test.jsx` & `phase4.patientFlow.test.jsx`. |
| 2 | Confirmation screen always appears before request creation | Met | `RequestFlow.jsx` enforces `confirmedA7` guard before `POST /api/v1/requests`, covered by `phase4.patientFlow.test.jsx`. |
| 3 | Coordinator sees request live & verifies; donors alerted only after verification | Met | `CoordinatorDashboard.jsx` + `sockets/index.js` + `request.service.js` (`matchAndNotifyDonors` called only inside `verifyRequest`), covered by `phase5.sockets.test.js`, `phase6.donorsAndBanks.test.js`, `phase8.resilience.test.js`. |
| 4 | Donor replies `"I'm willing"` and coordinator sees it live | Met | `DonorDashboard.jsx` -> `POST /api/v1/donors/:id/response` -> `donor:responded` Socket.IO event -> `RequestDetailView.jsx`, covered by `phase6.*` tests. |
| 5 | Tracking page updates in real time and matches backend statuses | Met | `TrackPage.jsx` joins `request:<token>`, listens to `request:verified` / `status:changed`, and re-fetches on reconnect, covered by `phase5.coordinatorAndSocket.test.jsx` & `phase8.resilience.test.jsx`. |
| 6 | At least one failure path works end to end for demo | Met | Offline IndexedDB draft + auto-sync (`S1`–`S3`), automatic escalation (`A15` helpline `104` + fallback banks), and AI-down fallback (`S5`) all work end to end (`phase7.*` & `phase8.*` tests). |
| 7 | Repo runs in mock AI mode with no keys and seeded synthetic data | Met | `AI_MOCK_MODE=true` default in `env.js`, synthetic `backend/src/seed/seed.js`, and keyless test execution via `mongodb-memory-server`. |
| 8 | No secrets appear anywhere in the repository | Met | Verified via codebase scan, `.gitignore`, and blank `.env.example`. |

---

## 4. Manual & Device Verification Checklist (`T10.3`, `T10.4`, `T10.6`, `T10.7`)

Run these checks with `backend` + `frontend` running locally (`AI_MOCK_MODE=true`) and seeded (`npm run seed`):

- [ ] **T10.3 Journeys:**
  - Patient: Home (`/`) -> Language switch (`ଓଡ଼ିଆ` / `हिन्दी` / `English`) -> `I need blood` -> Speak / Photo / Form / Helper -> `Is this correct?` (`A7`) -> Locations -> Phone + Consent -> `Request sent` + tracking link -> Blood banks list & map -> Track page.
  - Coordinator: Sign in at `/login` -> see new request arrive live -> Verify -> view Potential donors (`tel:` link) -> update status to `fulfilled` -> confirm `TrackPage` updates live.
  - Donor: Register/Sign in at `/donor` -> confirm unticked consents -> receive `donor:alert` -> tap `I'm willing` -> withdraw consent -> confirm immediate exclusion.
  - Blood Bank: Sign in at `/bloodbank` -> update inventory units -> confirm availability for an incoming request.
  - Admin: Sign in at `/admin` -> approve pending entity -> filter `AuditLog` entries.
- [ ] **T10.4 Failure Paths:**
  - Offline submit -> verify orange `"Not sent yet"` badge (`S1`), verify `"Request sent"` does NOT appear, reconnect -> auto-syncs (`S3`).
  - AI unavailable (`502`) -> verify `S5` fallback to buttons.
  - Escalation timeout (`VERIFY_TIMEOUT_MIN=1`, `DONOR_TIMEOUT_MIN=1` locally) -> verify `escalation:triggered` on coordinator dashboard and `A15` helpline `104` + nearby banks on `TrackPage`.
  - Spam / rate-limit -> submit >5 requests/hr from same IP/phone -> verify `429 RATE_LIMITED`.
- [ ] **T10.6 Real Phone over HTTPS (via Cloudflare Tunnel / ngrok):**
  - Test microphone permission & speech recording, browser GPS capture, Web Push notification permission, and offline PWA install/reload.
- [ ] **T10.7 Clean-Clone Dry Run:**
  - Follow `README.md` §10 from a fresh directory with `AI_MOCK_MODE=true` and confirm `seed` + `dev` servers start cleanly.
