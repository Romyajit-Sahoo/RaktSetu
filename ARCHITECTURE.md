# ARCHITECTURE.md

System architecture for RaktaSetu AI. Read with `PROJECT_CONTEXT.md` and `PRD.md`.

---

## 1. Architecture at a glance

A single web platform with one backend and one database. Every role uses the same API.

```
                    +--------------------------------------------+
                    |          React PWA (Vite + Tailwind)       |
                    |  Patient | Donor | Coordinator | Bank | Admin|
                    |  i18n (or/hi/en) | voice UI | IndexedDB    |
                    +---------------------+----------------------+
                                          |
                        REST (/api/v1)  +  Socket.IO (JWT handshake)
                                          |
        +---------------------------------v----------------------------------+
        |                    Node.js + Express backend                       |
        |                                                                    |
        |  middleware: helmet, cors, rate limit, auth, role, validate, error |
        |  routes -> controllers -> services -> models                       |
        |                                                                    |
        |  services:  request | bloodBankSearch | inventory | matching      |
        |             notification | audit | escalation | ai (adapters)     |
        +------+------------------+------------------+----------------------+
               |                  |                  |
               v                  v                  v
        MongoDB Atlas      Whisper Flow API     Gemini API
        (2dsphere)         (speech to text)     (extraction, vision)
                                  |
                                  v (Odia fallback)
                        ai-service (IndicConformer)
```

**Principle:** the AI only understands and extracts. The backend validates and decides. Humans make every medical and critical decision.

## 2. Layers and responsibilities

| Layer | Responsibility | Must not |
|---|---|---|
| **Routes** | Map URLs to controllers, attach middleware | Contain logic |
| **Controllers** | Read request, call services, return response | Query the database directly |
| **Services** | All business logic (search, matching, status rules) | Touch `req` or `res` |
| **Models** | Schemas, indexes, validation | Contain business rules |
| **Middleware** | Auth, role checks, validation, rate limits, errors | Return business data |
| **Sockets** | Authenticate, join rooms, emit events | Write to the database |
| **Jobs** | Escalation timers | Skip the audit log |
| **AI adapters** | Call Whisper Flow and Gemini, normalise output | Decide anything medical |

## 3. Frontend architecture

- **Feature folders:** `features/patient`, `donor`, `hospital`, `bloodbank`, `admin`
- **Shared UI:** `components/ui` (big buttons, cards, badges), `components/voice` (mic button, audio player), `components/layout`
- **State:** React state and context for session and language. Server data through a thin API client in `services/`
- **i18n:** all strings from `i18n/or.json`, `hi.json`, `en.json`
- **Offline:** `offline/` wraps Dexie. Drafts are stored with a `pending` flag and synced when the network returns
- **Routing:** public patient routes (no login) and role-guarded routes for dashboards
- **PWA:** service worker caches the app shell and pre-recorded audio
- **Voice UI flow:** record, send to backend, receive extracted fields, show confirmation cards, play audio read-back

### Offline draft rules
1. The user completes the form offline. It is saved as a draft with a visible orange "Not sent yet" badge
2. When online, the app sends it to `POST /requests`
3. Only after the server returns 201 does the badge become "Submitted" and the tracking link appear
4. If the send fails, the draft stays and retries

## 4. Backend architecture

### 4.1 Request lifecycle (patient creates a request)

```
Patient confirms details
  -> POST /requests (guest allowed, rate limited)
     -> validate (schema)
     -> requestService.create
          - generate trackingToken (random, long)
          - save BloodRequest(status=submitted -> awaiting_verification)
          - audit log
     -> bloodBankSearch.run (starts immediately)
     -> emit request:created to hospital:<id>
  <- 201 { trackingToken, status, bankResults }
```

### 4.2 Patient-triggered donor alerts & parallel review (CR-001)

```
Patient taps "Find donors near me"
  -> POST /requests/:trackingToken/donor-alerts (guest with token)
     -> safeguards.service (cooldown, wave wait, 24h donor cap, phone/IP daily limits)
     -> matching.service (compatibility, 2dsphere proximity to hospitalLocation,
                          3 consents, availability, deferral filter, excludeDonorIds)
     -> save DonorMatch(status=notified, wave, expiresAt) + Notification
     -> audit log ("donor_alert.sent")
     -> emit donor:alert to donor:<id> & alerts:sent to request:<token>, hospital:<id>
  <- 200 { wave, alertedCount, radiusKm, nextWaveAvailableAt, expiresAt }

Coordinator reviews in parallel (no gate):
  -> PATCH /requests/:id/review ({ reviewStatus: 'reviewed' | 'flagged' })
     -> if 'flagged': cancel request, expire/cancel pending DonorMatch,
        emit request:flagged to request:<token> & donor:<id>, audit log
```

### 4.3 Donor response & patient-safe broadcast

```
Donor taps "I'm willing" (+ unticked-by-default sharePhoneWithPatient)
  -> POST /donors/:id/response
     -> donorResponse.service saves DonorMatch(status=willing, shareContact), audit log
     -> emit donor:response (patient-safe: displayName, distanceKm, phone only if shareContact)
        to request:<token>
     -> emit donor:response (full payload incl. phone & shareContact) to hospital:<id>
```

### 4.4 Escalation job

Timers are configurable in one config file.

```
every minute:
  requests awaiting_verification older than VERIFY_TIMEOUT
     -> remind coordinator, then admin, set escalated, audit log
  requests in donor_search with no response older than DONOR_TIMEOUT
     -> escalate, attach other banks and helpline, emit status:changed
```

## 5. AI architecture

```
audio blob  -> speech adapter -> Whisper Flow (free tier)
                    |  fails or Odia low quality
                    v
              ai-service (IndicConformer)  -> transcript
transcript  -> extraction service -> Gemini (structured JSON)
                    -> schema validation (Zod)
                    -> { bloodGroup, component, units, hospital, location, confidence }
slip photo  -> OCR (Tesseract) or Gemini vision -> same validation
```

**Rules**
- Each provider has an adapter with the same interface. Swapping a provider changes one file
- Every AI output is validated. Invalid or low-confidence output leads to asking the user
- Rate limit (429) leads to retry with backoff, then mock mode or manual form
- `AI_MOCK_MODE=true` returns sample transcripts so the app runs without keys
- Audio and transcripts are not logged. Audio is deleted after processing
- AI never generates database commands, never picks donors and never decides eligibility

## 6. Real-time architecture (Socket.IO)

| Room | Who joins | Purpose |
|---|---|---|
| `hospital:<id>` | Coordinators of that hospital | New requests, donor replies |
| `bloodbank:<id>` | Staff of that bank | Stock queries |
| `donor:<id>` | A single donor | New nearby alerts |
| `request:<token>` | Patient via tracking link | Live progress |

- JWT checked on handshake. Patients present the tracking token instead
- Emit only after the database write succeeds
- The database is the source of truth. Clients re-fetch status on reconnect
- Socket.IO only reaches people with the page open. Push and coordinator calls cover the rest

## 7. Data architecture

Collections: `users`, `donors`, `hospitals`, `bloodbanks`, `inventory`, `bloodrequests`, `donormatches`, `notifications`, `consentrecords`, `uploads`, `auditlogs`.

Key indexes
- `2dsphere` on location fields of `donors`, `bloodbanks`, `hospitals`, `bloodrequests`
- Unique index on `bloodrequests.trackingToken`
- Compound index on `inventory` (`bloodBankId`, `bloodGroup`, `component`)
- Index on `auditlogs` (`entityId`, `timestamp`)

Patient location and hospital location are separate fields.

## 8. Security architecture

| Concern | Control |
|---|---|
| Authentication | bcrypt passwords, short-lived JWT access token, refresh token |
| Authorisation | Role in token, role middleware on every route, socket room checks |
| Guest access | Tracking token only, unguessable, scoped to one request |
| Abuse | Rate limits, hospital verification gate before donor alerts |
| Input | Schema validation on every route |
| Transport | HTTPS required for voice, location and push |
| Secrets | Environment variables only, `.env.example` blank |
| Privacy | Consent records, minimum data in alerts, donor phones visible to coordinators only, no personal data in logs |
| Files | Private storage for slip photos with a deletion date |

## 9. Failure and resilience design

| Failure | Mechanism |
|---|---|
| Speech misheard | Confirmation screen with read-back, correction by tap or voice |
| AI provider down or rate limited | Retry, fallback provider, mock mode, manual form |
| No internet | IndexedDB draft, sync later, honest "Not sent yet" status |
| Socket drops | Re-fetch state on reconnect |
| No verification or donor reply | Escalation job, helpline and other banks shown |
| Database write fails | Return error, never emit an event or show "submitted" |
| Stale inventory | Always show last updated time and ask to confirm with the bank |

## 10. Deployment architecture

**Prototype and demo:** everything runs locally.

- Frontend on `localhost:5173`, backend on `localhost:5000`
- MongoDB Atlas free cluster (cloud)
- Gemini and Whisper Flow are called from the backend only. Keys never reach the browser
- Browser voice, location and push need HTTPS. Desktop Chrome on localhost works. For phone testing, use a free tunnel to the frontend
- The submission needs the demo video and public repo, not a live URL

**Later:** frontend on a static host, backend and `ai-service` on one small VM, Atlas M0 or paid tier. Add Redis and BullMQ when job volume grows.

## 11. Scalability path

1. Single backend instance (prototype)
2. Separate `ai-service` and move jobs to a worker
3. Add Redis, BullMQ for notifications and escalation
4. Horizontal backend scaling with the Socket.IO Redis adapter
5. District-wise rollout, then state-wise

## 12. Key architectural decisions

| ID | Decision | Reason |
|---|---|---|
| ADR-01 | Web-only, no WhatsApp | Meta lock, ban risk and cost. Web removes all of them |
| ADR-02 | Single backend for all roles | One source of truth, simpler to build |
| ADR-03 | Adapter per AI provider | Free tiers change. Swapping must be cheap |
| ADR-04 | Confirmation before creation | AI errors must never create wrong emergency requests |
| ADR-05 | Parallel hospital review instead of alert gate | CR-001 moves donor waves to patient trigger; safeguards + flagging stop abuse |
| ADR-06 | Coordinator tap-to-call + optional donor phone share | Web push is unreliable; donors may optionally opt in to show phone to patients |
| ADR-07 | Tracking by random token | No login for patients, no guessable IDs |
| ADR-08 | Express handles orchestration | n8n no longer needed |
| ADR-09 | Cron-style job inside the backend first | Redis and BullMQ add cost and complexity too early |
| ADR-10 | Patient-triggered donor alerts with safeguards replace hospital-gated alerts, for speed. Hospital review runs in parallel and can flag fake requests. | Eliminates verification wait in emergencies while preserving safeguards, flagging, and auditability |
