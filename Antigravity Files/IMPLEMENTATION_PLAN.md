# IMPLEMENTATION_PLAN.md

Step-by-step build plan for RaktaSetu AI. Phases are in dependency order. Do not start a phase until the previous phase's "Done when" checks pass. Detailed task lists will live in `TASKS.md`.

---

## 0. Ground rules

- Read `PROJECT_CONTEXT.md`, `PRD.md` and `AGENTS.md` before every phase
- Build the thin end-to-end slice first, then add depth
- Keep `AI_MOCK_MODE=true` working at all times
- Update `API_DOCUMENTATION.md` and `CHANGELOG.md` when contracts or behaviour change
- Cut scope from the bottom of the list first (Phase 8 stretch, then Phase 7)

## 1. Critical early checks (do these first, in parallel with Phase 1)

| Check | Why | Outcome |
|---|---|---|
| Whisper Flow free tier: confirm API access, endpoint, limits and Hindi and English accuracy | Primary speech provider is unverified | Decide: keep, or switch the adapter |
| Test Odia speech on real recordings | Whisper-family models do not support Odia | Decide whether IndicConformer fallback is mandatory |
| Gemini free tier: confirm key, model, limits and structured output | Extraction depends on it | Working sample call |
| MongoDB Atlas M0 cluster created, IP allowed | Needed by everything | Connection string in `.env` |

## 2. Phases

### Phase 1: Project foundation
**Build**
- Repo with the folder structure from `README.md`
- `.gitignore`, `.env.example` (blank values), ESLint and Prettier
- Backend: Express app, config, central error handler, health route, MongoDB connection
- Frontend: Vite + React + Tailwind, routing shell, i18n setup (`or`, `hi`, `en`), font loading

**Done when**
- Backend starts and connects to Atlas
- Frontend renders the home shell in all three languages
- No secrets in the repository

### Phase 2: Data models and seed data
**Build**
- Mongoose models: `User`, `Donor`, `Hospital`, `BloodBank`, `Inventory`, `BloodRequest`, `DonorMatch`, `Notification`, `ConsentRecord`, `Upload`, `AuditLog`
- 2dsphere and other indexes
- Seed script with **synthetic** hospitals, banks, inventory and donors around Bhubaneswar and Cuttack
- Audit log service

**Done when**
- `npm run seed` populates the database
- A geo query returns nearby banks sorted by distance

### Phase 3: Auth and roles
**Build**
- Register, login, refresh
- bcrypt, JWT access and refresh tokens
- Role middleware, validation middleware (Zod), rate limiting, helmet, CORS
- Admin approval for hospital and blood bank staff

**Done when**
- Each role can log in and reaches only its own routes
- A donor token is rejected on coordinator routes

### Phase 4: Core request flow (no AI yet)
**Build**
- `POST /requests`, `GET /requests/:token`, status state machine
- Blood-bank search service and `GET /bloodbanks/search`
- Frontend patient flow with the simple form: home, language, blood details, location, confirmation screen, results, tracking page
- Confirmation screen always appears before creation
- Tracking token (long, random)

**Done when**
- A guest creates a request without signing up and sees nearby banks
- The tracking link shows the correct status
- "Submitted" appears only after the server responds

### Phase 5: Real-time and hospital dashboard
**Build**
- Socket.IO with JWT handshake, rooms and events from `API_DOCUMENTATION.md`
- Coordinator dashboard: live request list, verify, status updates, audit entries
- Tracking page live updates and re-fetch on reconnect

**Done when**
- A new request appears on the coordinator screen without refresh
- Verifying updates the patient's tracking page live

### Phase 6: Donors and notifications
**Build**
- Donor registration with separate consents and withdrawal
- Matching service (compatibility, proximity, consent, preliminary deferral filter)
- Web Push subscription and alerts, donor dashboard
- Donor responses, coordinator view of matches with tap-to-call
- Blood bank dashboard and inventory updates

**Done when**
- After verification, only consenting nearby compatible donors are alerted
- A donor taps "I'm willing" and the coordinator sees it live
- Withdrawing consent removes the donor from matching immediately

### Phase 7: AI voice and photo
**Build**
- Adapters: `speech` (Whisper Flow), `extraction` (Gemini), optional `ocr`
- `/ai/transcribe`, `/ai/extract`, `/ai/read-slip`
- Frontend: mic button, recording, extracted cards, one-question-at-a-time flow, audio read-back, pre-recorded audio clips
- Schema validation of AI output, low-confidence handling
- Retry and backoff on rate limits, mock mode
- Helper mode screen with consent capture
- Odia fallback service (`ai-service/`) if Phase 1 checks require it

**Done when**
- A spoken Hindi or English request produces correct extracted cards and a confirmation
- Odia works through the primary or fallback provider
- Bad or low-confidence input leads to a question, never a guess
- The app still works fully with `AI_MOCK_MODE=true`

### Phase 8: Resilience and failure paths
**Build**
- PWA offline shell and IndexedDB drafts with the "Not sent yet" badge and auto-sync
- Escalation job (verification timeout, donor timeout) with configurable timers
- Escalation UI: other banks and state helpline
- AI-down fallback to the manual form
- Rate limits tuned, spam protection

**Done when**
- Turning off the network and submitting saves a draft and syncs later
- A request with no donor reply escalates automatically
- Each failure in `PRD.md` section 10 has a working behaviour

### Phase 9: Admin, polish and accessibility
**Build**
- Admin dashboard: approvals and audit log viewer
- Accessibility pass: text sizes, button sizes, contrast, audio on every patient screen
- Low-bandwidth pass: bundle size, image sizes
- Consent screens and privacy text
- Empty, loading and error states everywhere

**Done when**
- A first-time tester reaches results in three taps or fewer
- Lighthouse PWA and accessibility checks pass reasonably

### Phase 10: Testing and hardening
**Build**
- Backend tests (Jest, Supertest): auth, roles, request creation, state machine, matching, consent, escalation
- Frontend tests: confirmation screen, offline draft behaviour, language switching
- Manual end-to-end test of every journey and every failure path
- Security check: no secrets, no personal data in logs, role checks on all routes and sockets

**Done when**
- All tests pass
- The acceptance criteria in `PRD.md` section 11 are met

### Phase 11: Submission assets
**Build**
- Demo video (max 3 minutes): about 2 minutes full journey, about 40 seconds failure path, consent screen, audit log, offline badge, GitHub link
- README with setup steps, screenshots and architecture diagram
- `Agent Card` PDF named `AgentCard_<TeamName>.pdf`
- Pitch deck (max 10 slides): problem and last user, user journey, pillar map, failure drill, architecture and feasibility
- Final check of event rules against the official Unstop page

**Done when**
- Repo is public, runs from the README with mock mode, and contains no secrets
- All required files are ready to upload

## 3. Dependency map

```
Phase 1 -> Phase 2 -> Phase 3 -> Phase 4 -> Phase 5 -> Phase 6
                                    |                      |
                                    +----> Phase 7 <-------+
                                                |
                                    Phase 8 -> Phase 9 -> Phase 10 -> Phase 11
```

Phase 7 needs Phase 4 (request creation) and benefits from Phase 6 but does not require it.

## 4. Minimum viable demo (if time runs short)

Must have: Phases 1 to 5, a working donor response from Phase 6, voice input from Phase 7 (Hindi or English at minimum), and one failure path from Phase 8.

Cut first: photo slip reading, admin analytics, Odia fallback service, extra polish.

## 5. Testing strategy

| Level | Tools | Focus |
|---|---|---|
| Unit | Jest, Vitest | Services, matching rules, state machine, validators |
| API | Supertest, Postman | Auth, roles, request flow, error codes |
| UI | Testing Library | Confirmation screen, offline badge, i18n |
| Manual | Real phone and Chrome | Voice, location, push, offline, slow network |
| Failure | Manual scripts | Each row of the failure table in `PRD.md` |

## 6. Risk checkpoints

| When | Question | If no |
|---|---|---|
| End of Phase 1 checks | Does the speech provider work for Hindi and English? | Switch adapter (for example another free Whisper host) |
| End of Phase 1 checks | Does Odia work? | Build the IndicConformer fallback, or limit voice to Hindi and English and keep Odia on the form |
| End of Phase 5 | Is real-time stable? | Fall back to polling for the tracking page |
| End of Phase 7 | Are free-tier limits hit? | Mock mode for demo, record off-peak |
| Before Phase 11 | Does the repo run from a clean clone? | Fix README and seeds |

## 7. Definition of done (every task)

1. Follows `PROJECT_CONTEXT.md`, `PRD.md` and `AGENTS.md`
2. Reuses existing code. No duplicates
3. Errors handled, inputs validated
4. No hardcoded secrets or real personal data
5. Tested, with what was run stated
6. Docs and `CHANGELOG.md` updated if behaviour or contracts changed
