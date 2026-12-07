# TASKS.md

Phase-wise task list for RaktaSetu AI. It follows `IMPLEMENTATION_PLAN.md` exactly: Phase 0 (early checks) plus Phases 1 to 11.

---

## How to use this file

1. Work **one task at a time, in order**. Do not start the next phase until every task in the current phase is checked and its "Phase done when" passes
2. Before each task, read `PROJECT_CONTEXT.md`, `PRD.md`, `AGENTS.md` and the matching section of `ARCHITECTURE.md`, `API_DOCUMENTATION.md` or `UI_UX.md`
3. A task is complete only when its **Done when** is true and it passes the definition of done below
4. Update `CHANGELOG.md` whenever behaviour, architecture or the API contract changes
5. Keep `AI_MOCK_MODE=true` working at all times

**Status:** `[ ]` not started, `[~]` in progress, `[x]` done, `[!]` blocked

**Priority:** **M** = must have, **S** = should have, **C** = could have (cut first)

### Definition of done (every task)
- Follows `PROJECT_CONTEXT.md`, `PRD.md` and `AGENTS.md`
- Reuses existing code, no duplicates
- Errors handled, inputs validated
- No hardcoded secrets or real personal data
- Tested, with what was run stated
- Docs updated if needed

### Prompt template for the coding agent
```
Read PROJECT_CONTEXT.md, PRD.md and AGENTS.md.
Do task <ID> from TASKS.md only. Do not start other tasks.
Follow the existing folder structure. Reuse existing code.
When finished, tell me: what you changed, what you tested, any new dependency and why, and anything I should check.
```

---

## Progress overview

| Phase | Name | Tasks | Status |
|---|---|---|---|
| 0 | Early checks | 5 | [ ] |
| 1 | Project foundation | 10 | [ ] |
| 2 | Data models and seed data | 8 | [ ] |
| 3 | Auth and roles | 9 | [ ] |
| 4 | Core request flow (no AI) | 14 | [ ] |
| 5 | Real-time and coordinator dashboard | 9 | [ ] |
| 6 | Donors, notifications and blood bank dashboard | 13 | [ ] |
| 7 | AI voice and photo | 14 | [ ] |
| 8 | Resilience and failure paths | 9 | [ ] |
| 9 | Admin, polish and accessibility | 9 | [ ] |
| 10 | Testing and hardening | 8 | [ ] |
| 11 | Submission assets | 8 | [ ] |

---

## PHASE 0: Early checks (run in parallel with Phase 1)

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T0.1 | Create the MongoDB Atlas M0 cluster, create a database user, allow your IP | M | Connection string works from a test script. Password is in `.env` only |
| [ ] T0.2 | Check Whisper Flow free tier: confirm there is an API, the endpoint, auth method, limits, and test Hindi and English clips | M | One sample transcript returned. Notes on limits written in `docs/ai-checks.md` |
| [ ] T0.3 | Test Odia speech on 5 to 10 real recordings (short blood requests) | M | Accuracy notes recorded. Decision made: primary works, or IndicConformer fallback is required |
| [ ] T0.4 | Get a Gemini API key (free tier). Test structured JSON extraction from a sample transcript | M | A valid JSON result for "O positive, 2 units, AIIMS Bhubaneswar". Limits and data-use terms noted |
| [ ] T0.5 | Decide the speech provider fallback (for example another free Whisper host) if Whisper Flow fails | S | Fallback named in `docs/ai-checks.md` |

**Phase done when:** database reachable, speech provider decision made, Gemini extraction verified.

---

## PHASE 1: Project foundation

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T1.1 | Create the repo and folder structure from `README.md` section 9 | M | All folders exist and are committed |
| [ ] T1.2 | Add `.gitignore` (`.env`, `node_modules`, uploads) and `.env.example` with blank values for every variable in `TECH_STACK.md` | M | `.env` is ignored. No secrets in git history |
| [ ] T1.3 | Add ESLint and Prettier for backend and frontend | S | Lint command runs clean |
| [ ] T1.4 | Backend: Express app (`app.js`, `server.js`), env config loader, central error handler, request logger without personal data | M | Server starts. Unknown route returns the standard error format |
| [ ] T1.5 | Backend: MongoDB connection and `GET /api/v1/health` | M | Health route returns OK and DB status |
| [ ] T1.6 | Backend: helmet, CORS (from `CLIENT_URL`) and base rate limiter | M | Headers present. Other origins blocked |
| [ ] T1.7 | Frontend: Vite + React + Tailwind setup, routing shell, public and protected route groups | M | App renders. Routes switch |
| [ ] T1.8 | Frontend: i18n with `en.json`, `hi.json`, `or.json`, language switcher that remembers the choice | M | Home text changes in all three languages |
| [ ] T1.9 | Frontend: load Noto Sans Odia, Noto Sans Devanagari and Inter. Add design tokens from `UI_UX.md` section 2 to the Tailwind config | M | Fonts render correctly for each script. Colours and sizes match the tokens |
| [ ] T1.10 | Frontend: API client in `services/` and a shared error handler | M | A test call reaches the health route |

**Phase done when:** backend connects to Atlas, frontend shows the home shell in three languages, no secrets in the repo.

---

## PHASE 2: Data models and seed data

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T2.1 | Models: `User`, `Hospital`, `BloodBank` (with GeoJSON location) | M | Schemas validate. Invalid data rejected |
| [ ] T2.2 | Models: `Donor`, `ConsentRecord` | M | Donor requires blood group and location. Consent records have timestamps |
| [ ] T2.3 | Models: `Inventory`, `BloodRequest` (trackingToken, patient and hospital locations separate, status enum, submittedBy) | M | Status uses the enum from `API_DOCUMENTATION.md` |
| [ ] T2.4 | Models: `DonorMatch`, `Notification`, `Upload` (with `deleteAfter`), `AuditLog` | M | All fields present, indexes defined |
| [ ] T2.5 | Add indexes: 2dsphere on locations, unique `trackingToken`, compound inventory index, audit log index | M | Index creation confirmed in Atlas |
| [ ] T2.6 | Audit log service: one reusable function used by all services | M | Calling it writes actor, role, action, entity, before and after |
| [ ] T2.7 | Seed script (`npm run seed`): **synthetic** hospitals, banks, inventory and donors around Bhubaneswar and Cuttack | M | Data loads. No real names or numbers |
| [ ] T2.8 | Geo query helper: nearby banks sorted by distance | M | Test query returns nearest banks first |

**Phase done when:** `npm run seed` fills the database and a geo query returns nearby banks sorted by distance.

---

## PHASE 3: Auth and roles

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T3.1 | Zod validation middleware and shared schemas | M | Bad input returns `VALIDATION_ERROR` |
| [ ] T3.2 | `POST /auth/register` with bcrypt. Staff accounts start as pending | M | Password stored hashed. Staff cannot log in until approved |
| [ ] T3.3 | `POST /auth/login` returns access and refresh tokens | M | Correct login works. Wrong password returns a safe error |
| [ ] T3.4 | `POST /auth/refresh` | M | New access token issued from a valid refresh token |
| [ ] T3.5 | Auth middleware (verify JWT) and role middleware | M | Donor token rejected on coordinator routes with 403 |
| [ ] T3.6 | Rate limits for login and registration | M | Excess attempts return 429 |
| [ ] T3.7 | Seed one admin, one coordinator, one blood bank user and one donor (synthetic) | M | Each can log in |
| [ ] T3.8 | Frontend: login page for staff and donors, token storage, role-based redirects and route guards | M | Each role lands on its dashboard shell. Guests cannot open dashboards |
| [ ] T3.9 | Tests: auth and role access | M | Tests pass for success and failure cases |

**Phase done when:** each role signs in and reaches only its own routes.

---

## PHASE 4: Core request flow (no AI yet)

### Backend

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T4.1 | Status state machine (allowed transitions, invalid returns 409) | M | Unit tests cover every transition |
| [ ] T4.2 | `POST /requests` (guest allowed): validates, creates token, status `awaiting_verification`, writes audit log | M | Returns 201 with `trackingToken`. Stored in MongoDB |
| [ ] T4.3 | `GET /requests/:trackingToken` returns the patient-safe view with 5 steps and no donor data | M | Wrong token returns 404. Response has no phone numbers of donors |
| [ ] T4.4 | Blood-bank search service and `GET /bloodbanks/search` with stock badge and last updated time | M | Returns sorted results with `green`, `yellow` or `red` |
| [ ] T4.5 | Rate limit on `POST /requests` (per IP and phone) | M | Spam attempts blocked |

### Frontend (follow `UI_UX.md`)

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T4.6 | Reusable components: `BigButton`, `OptionCard`, `InfoCard`, `StockBadge`, `ProgressSteps`, `AudioButton`, `LanguageSwitcher`, `ErrorState`, `EmptyState` | M | Used by later screens. No duplicates |
| [ ] T4.7 | Patient screen frame (header, footer with Listen and Help) | M | Appears on all patient screens |
| [ ] T4.8 | Home screen (A1) and first-time language choice (A2) | M | One giant button visible. Language remembered |
| [ ] T4.9 | Choose-method screen (A3) with the buttons flow working (speak, photo and helper show "coming soon" for now) | M | Buttons flow is reachable |
| [ ] T4.10 | One-question-at-a-time screens (A5): blood group, component, units, hospital | M | "I don't know" allowed. Progress shown |
| [ ] T4.11 | Confirmation screen (A7) with Change buttons. Requests are never created without Yes | M | Cannot submit without confirming |
| [ ] T4.12 | Location (A8) and phone with consent (A9) screens | M | GPS, PIN code and district all work. Patient and hospital locations stored separately |
| [ ] T4.13 | Request sent (A11), blood-bank results (A12, list and map with Leaflet) and Find donors page (A13) | M | "Request sent" appears only after a 201 response |
| [ ] T4.14 | Tracking page (A14) opened by token link and by "Track my request" | M | Shows real status from the backend |

**Phase done when:** a guest creates a request without signing up, sees nearby banks, and the tracking link shows the correct status. "Submitted" appears only after the server responds.

---

## PHASE 5: Real-time and coordinator dashboard

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T5.1 | Socket.IO server with JWT handshake and tracking-token handshake for patients | M | Invalid tokens are refused |
| [ ] T5.2 | Rooms: `hospital:<id>`, `bloodbank:<id>`, `donor:<id>`, `request:<token>` with join checks | M | A user cannot join another hospital's room |
| [ ] T5.3 | Emit `request:created` and `status:changed` after the database write succeeds | M | No event is emitted when a write fails |
| [ ] T5.4 | `POST /requests/:id/verify`, `PATCH /requests/:id/status`, `GET /requests` (coordinator only) | M | Role and hospital checks enforced. Audit logged |
| [ ] T5.5 | Frontend socket client with reconnect and re-fetch of current state | M | After disconnecting and reconnecting, the status is correct |
| [ ] T5.6 | Coordinator dashboard layout and live request list (C1), with filters and urgency sort | M | New request appears without refresh |
| [ ] T5.7 | Request detail screen: Verify, Reject, status update, timeline from audit log | M | Verifying updates the tracking page live |
| [ ] T5.8 | Tracking page live updates | M | Status moves without refresh |
| [ ] T5.9 | Tests: socket auth, rooms, event emission, verify flow | M | Tests pass |

**Phase done when:** a new request appears on the coordinator screen without refresh, and verifying updates the patient's tracking page live.

---

## PHASE 6: Donors, notifications and blood bank dashboard

### Donors and matching

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T6.1 | `POST /donors/register` with three separate consents saved as consent records | M | Missing consent means the donor is excluded from matching |
| [ ] T6.2 | `PATCH /donors/consent` withdrawal | M | Withdrawal works immediately and is audited |
| [ ] T6.3 | Matching service: compatibility rules per component, 2dsphere proximity, consent, configurable deferral filter, availability | M | Unit tests cover compatible, incompatible, no-consent and recently donated cases |
| [ ] T6.4 | Trigger matching after verification when stock is not confirmed. Create `DonorMatch` records | M | Only consenting nearby compatible donors are matched |
| [ ] T6.5 | Web Push: VAPID keys, `POST /donors/push-subscription`, send alerts with minimum data | M | Alert contains blood group, component, general area and reference only |
| [ ] T6.6 | `POST /donors/:id/response` and `GET /donors/matches/:requestId` (coordinator, with phone for tap-to-call) | M | Emits `donor:responded`. Donor phones never appear in patient responses |

### Donor and blood bank screens

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T6.7 | Donor registration screens (B1) with separate unticked consents and audio | M | Consent saved correctly |
| [ ] T6.8 | Donor dashboard (B2): alert card, "I'm willing", "Not available", status switch, consent management | M | Response reaches the coordinator live |
| [ ] T6.9 | Coordinator view of donor matches with tap-to-call and the "potential donor" label | M | `tel:` links work. Label visible |
| [ ] T6.10 | `PUT /inventory` and the blood bank dashboard stock grid (C2) | M | Server sets `lastUpdated`. Emits `inventory:updated` |
| [ ] T6.11 | Blood bank "confirm availability" action for a request | S | Coordinator sees the confirmation |
| [ ] T6.12 | Patient page shows the count of willing donors (never identities) | M | Count updates live |
| [ ] T6.13 | Tests: matching, consent withdrawal, response flow | M | Tests pass |

**Phase done when:** after verification only consenting nearby compatible donors are alerted, a donor tap reaches the coordinator live, and withdrawing consent removes the donor from matching at once.

---

## PHASE 7: AI voice and photo

### Backend AI

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T7.1 | Define the adapter interface for speech and extraction. Add `AI_MOCK_MODE` returning sample outputs | M | App runs end to end with no keys |
| [ ] T7.2 | `speech` adapter for Whisper Flow. Retry with backoff on HTTP 429 | M | Real transcript returned. 429 handled |
| [ ] T7.3 | `extraction` adapter for Gemini with a strict JSON schema and Zod validation | M | Invalid or low-confidence output returns `AI_LOW_CONFIDENCE` |
| [ ] T7.4 | `POST /ai/transcribe` (multer, rate limited, audio deleted after processing) | M | No audio stays on disk |
| [ ] T7.5 | `POST /ai/extract` returns fields, missing list and next question | M | Matches `API_DOCUMENTATION.md` |
| [ ] T7.6 | Odia fallback: `ai-service/` with IndicConformer and routing when needed (only if T0.3 required it) | S | Odia clips transcribed by the fallback |
| [ ] T7.7 | `POST /ai/read-slip` with Tesseract or Gemini vision, private upload storage and `deleteAfter` | S | Fields extracted from a sample slip. File is private |

### Frontend AI

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T7.8 | `MicButton` and Speak screen (A4) with all states (ready, listening, working, failed, no permission) | M | Each state shows as designed |
| [ ] T7.9 | Connect speech and extraction to the one-question flow. Fill known fields and ask only what is missing | M | A spoken request skips answered questions |
| [ ] T7.10 | Confirmation screen shows AI fields with low-confidence highlight | M | Amber "Please check" shown for uncertain fields |
| [ ] T7.11 | Audio read-back and pre-recorded clips for fixed screens in three languages. Browser speech as fallback | M | Listen button plays the correct language |
| [ ] T7.12 | Photo-of-slip screen (A6) | S | Photo to extraction to confirmation works |
| [ ] T7.13 | Helper mode (A10) with consent capture saved in `submittedBy` | M | Helper details stored with the request |
| [ ] T7.14 | AI-down fallback (S5): clear message and automatic switch to buttons | M | Disabling the provider still lets a user finish a request |

**Phase done when:** a spoken Hindi or English request produces correct cards and a confirmation, Odia works through the primary or fallback provider, bad input leads to a question and never a guess, and the app still works with `AI_MOCK_MODE=true`.

---

## PHASE 8: Resilience and failure paths

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T8.1 | PWA setup: manifest, service worker, cache app shell and audio | M | App installs and opens offline |
| [ ] T8.2 | IndexedDB drafts with Dexie and the orange "Not sent yet" badge (S1) | M | Offline submit saves a draft. Never shows "Request sent" |
| [ ] T8.3 | Auto-sync on reconnect with retry (S2, S3) | M | Draft is sent when the network returns and the tracking link appears |
| [ ] T8.4 | Escalation job with `node-cron` and configurable timers (`VERIFY_TIMEOUT_MIN`, `DONOR_TIMEOUT_MIN`) | M | Overdue requests are marked escalated and audited |
| [ ] T8.5 | Escalation notifications: remind the coordinator, then admin. Emit `escalation:triggered` | M | Coordinator sees the alert live |
| [ ] T8.6 | Patient escalation screen (A15) with other banks and the helpline from config | M | Appears when the donor timer expires |
| [ ] T8.7 | Slow network and error states (S4, S6, S7, S8) | M | Each state works as designed |
| [ ] T8.8 | Spam protection: unverified requests never alert donors. Rate limits tuned | M | Tested with fake requests |
| [ ] T8.9 | Tests for each row of the failure table in `PRD.md` section 10 | M | All failure behaviours pass |

**Phase done when:** offline submit saves and syncs later, a request with no donor reply escalates automatically, and every failure in `PRD.md` section 10 has a working behaviour.

---

## PHASE 9: Admin, polish and accessibility

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T9.1 | Admin endpoints: pending list, approve, audit log with filters | M | Admin can approve a hospital and a blood bank |
| [ ] T9.2 | Admin dashboard (C3): approvals and audit log viewer | M | Filters work |
| [ ] T9.3 | Consent and privacy screens with plain-language text and audio | M | Each consent is explained in one sentence |
| [ ] T9.4 | Accessibility pass using `UI_UX.md` section 30 | M | Text 18px or more, buttons 56px or more, contrast checked, labels set |
| [ ] T9.5 | Low-bandwidth pass: bundle size, lazy-load maps and dashboards, inline SVG icons | S | Patient flow bundle measured and reduced |
| [ ] T9.6 | Empty, loading and error states in every view | M | No blank or stuck screens |
| [ ] T9.7 | Native-speaker review of Odia and Hindi strings | M | Reviewed text applied to `i18n` files |
| [ ] T9.8 | Usability test with 3 to 5 non-technical people (`UI_UX.md` section 35) | S | Hesitation points listed and top fixes done |
| [ ] T9.9 | Data retention: delete expired uploads by `deleteAfter` | S | Cleanup job removes expired files |

**Phase done when:** a first-time tester reaches blood-bank results in three taps or fewer and accessibility checks pass.

---

## PHASE 10: Testing and hardening

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T10.1 | Backend test suite: auth, roles, requests, state machine, matching, consent, escalation | M | All tests pass |
| [ ] T10.2 | Frontend tests: confirmation screen, offline draft behaviour, language switching | M | All tests pass |
| [ ] T10.3 | Manual end-to-end test of the patient journey, donor journey, coordinator journey and blood bank journey | M | Checklist completed with notes |
| [ ] T10.4 | Manual test of every failure path | M | Each failure verified |
| [ ] T10.5 | Security check: role check on every route and socket room, no personal data in logs, no secrets in git history, tracking tokens unguessable | M | Checklist signed off |
| [ ] T10.6 | Test on a real phone over HTTPS: voice, location, push, offline | M | Each works or limitation noted |
| [ ] T10.7 | Run from a clean clone using the README and mock mode only | M | App starts with seeded data |
| [ ] T10.8 | Review against `PRD.md` section 11 acceptance criteria | M | All 8 criteria met |

**Phase done when:** all tests pass and the acceptance criteria are met.

---

## PHASE 11: Submission assets

| ID | Task | Pri | Done when |
|---|---|---|---|
| [ ] T11.1 | Finalise README: setup steps, screenshots, architecture diagram, team, license | M | A stranger can run the project from the README |
| [ ] T11.2 | Write the demo video script (about 2 minutes journey, about 40 seconds failure path) | M | Script covers consent, language switch, audit log and offline badge |
| [ ] T11.3 | Record the demo video (max 3 minutes) | M | One complete journey and one failure path shown. GitHub link at the end |
| [ ] T11.4 | Agent Card PDF named `AgentCard_<TeamName>.pdf` using the official template | M | One page, every field filled, matches the deck |
| [ ] T11.5 | Pitch deck (max 10 slides, official template): problem and last user, user journey, pillar map, failure drill, architecture and feasibility | M | PDF under 10 MB |
| [ ] T11.6 | Make the GitHub repo public. Confirm no secrets in the history | M | Verified by scanning the repo |
| [ ] T11.7 | Re-check event rules against the official Unstop page and attached PDFs | M | Dates, formats and file names confirmed |
| [ ] T11.8 | Upload everything and confirm the submission | M | Submission confirmation received |

**Phase done when:** the repo is public and runs from the README in mock mode with no secrets, and all required files are uploaded.

---

## Minimum viable demo (if time runs short)

Must finish: Phases 0 to 5, the donor response from Phase 6 (T6.1 to T6.9), voice input in Hindi or English from Phase 7 (T7.1 to T7.5, T7.8 to T7.11), one failure path from Phase 8 (offline draft or escalation), then Phase 11.

Cut first: T7.6, T7.7, T7.12, T9.5, T9.8, T9.9, T6.11 and all **C** items.

## Blockers log

| Date | Task | Blocker | Decision |
|---|---|---|---|
| | | | |
