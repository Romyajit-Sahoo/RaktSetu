# PROJECT_CONTEXT.md

Complete context for RaktaSetu AI. Read this before making any change. When this file and a request conflict, ask for clarification instead of guessing.

---

## 1. Identity

- **Name:** RaktaSetu AI
- **Tagline:** Connecting people to life-saving blood through AI, voice and intelligent coordination.
- **Event:** CodeRelay 5.0, IIT Bhubaneswar
- **Track:** Web2, AI for Bharat ("Build AI for the last user in the line")
- **Sub-track:** Healthcare, Education & Rural Livelihoods
- **Submission:** Pitch deck (max 10 slides) + Agent Card PDF. Prototype tier adds a demo video (max 3 minutes, one full user journey and one failure path) and a public GitHub repo with README.

## 2. The real problem

India already has blood-bank infrastructure (for example e-RaktKosh) and registered donors. The problem is **not** missing data. It is the **last-mile gap**:

- Complex, English-heavy, form-heavy websites
- Low-literacy and rural families cannot navigate them in an emergency
- Stock shown online may be stale, so families do not know what to trust
- When banks have no stock, families contact donors manually and lose time
- No single shared way to track the progress of a request

**Last user:** a family member in a village, on a basic phone and a weak network, who speaks Odia or Hindi, cannot type confidently, and needs blood for a patient right now.

**One-line summary:** Anyone can speak or snap a photo, and RaktaSetu guides them to nearby blood and willing donors, with humans verifying every step.

## 3. What we are NOT claiming

- Blood-group matching, location-based donor search and donor notifications are not new inventions
- We do not replace e-RaktKosh or any government system
- We do not make medical decisions or certify donor eligibility
- We differentiate on the **integrated last-mile workflow**: voice-first multilingual access, blood-bank-first search, consent-based donors, hospital verification, offline support, live tracking, human oversight and audit trails

Similar existing products: RaktKhoj, Friends2Support, BloodConnect, Simply Blood, TALBlood Aid, Vital, Uthiram, Sankalp Maitry, CIVI.

## 4. Key decisions (and why)

| Decision | Reason |
|---|---|
| **Web-only, no WhatsApp** | Meta test number locked (error 131031), unofficial gateways risk bans, and paid tools are not allowed in Round 1. Web removes all of these |
| **No n8n** | Express handles all orchestration. n8n was only needed for WhatsApp |
| **Free tiers or open source only** | Brief says "Free to enter. No paid tools or keys in Round 1". Free-tier APIs are allowed |
| **Whisper Flow free tier (speech) + Gemini free tier (extraction)** | Team decision. Both are free tiers. Each sits behind an adapter so it can be swapped if limits or language support fall short |
| **No TensorFlow** | We use pretrained models. Nothing to train |
| **Guest patients, no login** | Forcing sign-up in an emergency defeats the purpose |
| **Hospital reviews in parallel (no gate on alerts)** | CR-001 removes verification gating on donor alerts for speed; safeguards (waves, cooldown, 24h cap, daily limits) and coordinator "Flag as fake" limit abuse |
| **Coordinator tap-to-call + optional donor phone sharing** | Web push is not guaranteed; donors may optionally opt in to share their phone with the patient when replying willing |
| **Confirmation screen before any request is created** | Prevents AI misunderstandings creating wrong emergency requests |
| **Pre-recorded audio for fixed screens** | More reliable than synthetic Odia voices |
| **MongoDB with 2dsphere** | Native geospatial search for banks and donors |

## 5. Users and dashboards

Exactly **4 dashboards** plus public patient screens.

1. **Donor dashboard:** register, consent, view alerts, reply "I'm willing" or "Not available", withdraw consent
2. **Hospital coordinator dashboard:** verify requests, see bank results and donor responses, tap-to-call donors, update status, close
3. **Blood bank dashboard:** update stock (group, component, units), confirm availability
4. **Admin dashboard:** approve hospitals and banks, manage users, view audit logs

**Patients and families:** no dashboard, no login. Public request screens plus a tracking page reached by a long random token link.

## 6. Interaction modes (patient)

1. **Speak:** hold the mic and talk in Odia, Hindi or English
2. **Photo:** photograph the doctor's blood requisition slip
3. **Simple form:** large icon buttons and drop-downs
4. **Helper mode:** an ASHA worker, volunteer or relative submits on the patient's behalf. The system records who submitted and whether the patient agreed

## 7. Complete user journey (patient)

1. Home: one giant red "I need blood" button, native-script language picker, audio instructions
2. Choose method (speak, photo, form, helper)
3. AI extracts blood group, component, units, hospital
4. AI asks **one question at a time** for anything missing
5. **Confirmation screen:** large cards plus audio read-back. User taps Yes or changes a card
6. Location: GPS, PIN code, district or spoken landmark. **Patient location and hospital location are separate fields**
7. Contact phone number (no password). System returns a **long random tracking link**, never a sequential ID
8. Backend searches blood banks. Results show distance, stock badge (green, yellow, red), last updated time, Call and Directions buttons, audio read-aloud
9. If stock is missing, outdated or too far: offer **"Find donors near me"** (`POST /requests/:trackingToken/donor-alerts`)
10. Nearby consenting compatible donors are alerted immediately in waves (no hospital gate), subject to cooldown, wave size (`ALERT_WAVE_SIZE`), 24h cap, and daily phone/IP limits. Hospital review (`reviewStatus`: `unreviewed` | `reviewed` | `flagged`) runs in parallel
11. Donors tap **"I'm willing"** (with an unticked-by-default option to share their phone number with the patient) or **"Not available"**. Willing donors (first name + initial and distance, plus Call button only if shared) appear live on the patient's screen; waiting/unavailable appear as counts only
12. Coordinator calls willing donors. Qualified staff screen them. Request is fulfilled or closed
13. Tracking page shows live 5-step progress with audio

**Design rules:** three taps at most to reach blood-bank results. Audio on every screen. No sign-up for patients. Large text and buttons.

## 8. Donor journey

1. Register once with phone, blood group, approximate location, last donation date
2. Give explicit, separate consents: be contacted, use location for matching, receive notifications
3. Receive alert (web push if allowed, plus live dashboard card) with `⚠ Not yet reviewed by hospital` badge until reviewed: blood group, component, general area, request reference only
4. Tap "I'm willing" (with unticked-by-default `"Share my phone number with the patient's family"` checkbox) or "Not available". Patient (if opted in) and coordinator are notified live
5. Can withdraw consent anytime. Withdrawal is honoured immediately

## 9. Hospital coordinator journey

1. Log in, see live new requests (Socket.IO) tagged `"Not yet reviewed"` with a live donor alert panel (sent, willing, waiting, unavailable)
2. Review in parallel: tap **Mark reviewed** or **Flag as fake** (which cancels the request, expires pending alerts, and notifies donors). Alerts do not wait for review
3. See blood-bank results and donor responses
4. Tap-to-call willing donors, coordinate with blood-bank professionals
5. Update status. Every action is written to the audit log
6. Close as fulfilled or cancelled

## 10. Request status state machine

`submitted` → `bank_search` → `donor_search` → `donor_responded` → `hospital_coordination` → `medical_screening` → `fulfilled`

Side states: `escalated`, `cancelled` (patient cancel or coordinator flag), `closed`.

Parallel review field (`reviewStatus`): `unreviewed` (default) | `reviewed` | `flagged`.

Rules:
- Status changes come only from real backend events or authorised staff (`donor_search` starts when the patient taps "Find donors near me")
- "Submitted" is shown only after the server stores the request
- "Fulfilled" requires authorised hospital or blood-bank confirmation
- `reviewStatus` never blocks donor alerts; flagging as fake cancels the request and notifies alerted donors

## 11. Failure design (20 judging points and tie-breaker)

| Failure | Response |
|---|---|
| Speech misheard or low confidence | Confirmation screen, then form or helper fallback |
| No internet | Draft in IndexedDB, orange "Not sent yet" badge, auto-sync |
| No stock, no donor reply within the limit | Escalate to coordinator, show other banks and state helpline |
| Hospital does not review in time | Parallel reminder to coordinator, then admin (alerts are not blocked) |
| Fake or spam request | Safeguards (cooldown, wave size, 24h donor cap, phone/IP daily limits) + coordinator **Flag as fake** cancels alerts and notifies donors |
| AI unsure or slip unreadable | Say so, offer form, helper mode or human call |
| Socket disconnect | Page re-fetches current status on reconnect |

Timeouts must be configurable (suggested defaults: verification 10 minutes, donor response 30 minutes).

## 12. AI design

**Role of AI:** understand and extract only.

Pipeline:
1. **Speech to text:** Whisper Flow free-tier API behind a `speech` service adapter. Odia fallback: self-hosted AI4Bharat IndicConformer (`ai-service/`). Whisper-family models do not support Odia, so test on real Odia recordings early
2. **Extraction:** Gemini free-tier API returns **strict JSON** (structured output): `bloodGroup`, `component`, `units`, `hospital`, `location`, `confidence`
3. **Slip reading:** Tesseract OCR or Gemini free-tier vision. Always user-confirmed
4. **Voice replies:** pre-recorded Odia, Hindi and English audio for fixed screens. Browser speech synthesis only as fallback

Rules:
- AI never generates database commands
- AI never selects a donor, decides eligibility or makes medical decisions
- Backend validates every AI output with a schema before use
- Low confidence leads to asking the user, never guessing
- Providers are swappable through adapters. Provide a **mock AI mode** so the repo runs without keys

## 13. Data model (MongoDB collections)

- `users`: role (`donor`, `coordinator`, `bloodbank`, `admin`), passwordHash, hospitalId or bloodBankId, status
- `donors`: userId, bloodGroup, location (GeoJSON Point), consents, lastDonationDate, availability, status
- `hospitals`: name, address, location, verified
- `bloodbanks`: name, address, phone, location (GeoJSON Point), hospitalId (optional), verified
- `inventory`: bloodBankId, bloodGroup, component, unitsAvailable, lastUpdated
- `bloodrequests`: trackingToken, bloodGroup, component, units, hospitalId, patientLocation, hospitalLocation, urgency, status, createdVia, submittedBy (self or helper details), contactPhone, notes
- `donormatches`: requestId, donorId, status (notified, willing, unavailable), respondedAt
- `notifications`: type, recipient, requestId, status, sentAt
- `consentrecords`: subjectId, type, granted, timestamp, withdrawnAt
- `uploads`: requestId, privatePath, type, deleteAfter
- `auditlogs`: actor, role, action, entity, entityId, before, after, timestamp

Indexes: `2dsphere` on all location fields, unique index on `trackingToken`, compound index on inventory (`bloodBankId`, `bloodGroup`, `component`).

## 14. Matching and search rules

**Blood-bank search:** filter by blood group, component, units, distance and freshness. Show reported stock with last-update time. Never state that blood is unavailable everywhere just because nearby stock could not be confirmed.

**Donor matching:** use configurable, professionally reviewed compatibility rules per component, proximity, **recorded consent**, preliminary deferral filter (for example minimum interval since last whole-blood donation, configurable by sex per applicable guidelines) and current availability. This is a **preliminary filter only**. Final eligibility is decided by qualified professionals.

## 15. API outline (REST, `/api/v1`)

- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`
- `POST /requests` (guest allowed), `GET /requests/:token`, `PATCH /requests/:id/status` (staff)
- `POST /requests/:id/verify` (coordinator)
- `GET /bloodbanks/search` (group, component, units, lat, lng)
- `PUT /inventory` (blood bank staff)
- `GET /donors/matches/:requestId` (coordinator)
- `POST /donors/register`, `POST /donors/:id/response`, `PATCH /donors/consent`
- `POST /ai/transcribe`, `POST /ai/extract`, `POST /ai/read-slip`
- `GET /admin/audit-logs`, `PATCH /admin/approve/:id`

All inputs are validated. All protected routes check role.

## 16. Real-time (Socket.IO)

- Authenticate the handshake with JWT. Patients join only `request:<token>`
- Rooms: `hospital:<id>`, `bloodbank:<id>`, `donor:<id>`, `request:<token>`
- Events: `request:created`, `request:verified`, `status:changed`, `donor:responded`, `inventory:updated`
- Emit only **after** the database write succeeds
- Database is the source of truth. Clients re-fetch on reconnect
- Socket.IO only reaches people with the page open. It does not replace push or phone calls

## 17. Security and privacy

- bcrypt password hashing, short-lived access tokens, refresh tokens
- Role-based access on every route and socket room
- Input validation (Zod or Joi), rate limiting, helmet, strict CORS
- Random, unguessable tracking tokens
- Minimum data in donor alerts (group, component, general area, reference)
- Donor phone numbers never shown to patients
- Consent recorded with timestamps. Withdrawal honoured immediately
- Slip photos stored privately with a deletion policy
- No personal data in logs. Synthetic data only in the prototype
- Secrets only in `.env`. `.env.example` has blank values

## 18. CodeRelay pillar mapping

| Pillar | Where it applies | Why it fails without it |
|---|---|---|
| Privacy and Consent (compulsory) | Donor registration, alerts, slip photos | Donors lose trust, patient data exposed |
| Inclusive Access | Voice, local languages, helper mode | Low-literacy users cannot use it |
| Low-bandwidth and Offline | Draft saving, PWA | Weak network loses the request |
| Interoperability | Common APIs, mock e-RaktKosh adapter | Creates another isolated database |
| Auditability and Human Oversight | Verification, audit log | AI errors could harm patients |
| Scale and Operations | Geo indexes, modular backend, district rollout | Works as a demo but not in practice |

## 19. Technology stack

React + Vite + Tailwind (PWA), Dexie/IndexedDB, Leaflet + OpenStreetMap, react-i18next, Noto Sans Odia, Noto Sans Devanagari, Inter, Node.js + Express, MongoDB Atlas + Mongoose, JWT + bcrypt, Socket.IO, Web Push, Whisper Flow free tier (speech), Gemini free tier (extraction and optional slip vision), Tesseract OCR, Git + GitHub.

Typography: body 18px or larger, buttons 56px or taller, high contrast, icon on every label, short sentences.

## 20. Build order

1. Backend foundation: models, auth, request API, seeded blood banks with geo index
2. Form-based patient flow and tracking page
3. Hospital coordinator dashboard (Socket.IO)
4. Voice input, extraction and confirmation screen
5. Donor registration, consent, alerts, responses
6. Blood bank dashboard and stock updates
7. Photo/slip upload
8. Offline drafts, escalation timers, failure paths, audit log
9. Admin dashboard
10. Demo video, README, Agent Card, pitch deck

## 21. Demo plan (3 minutes)

- About 2 minutes: voice request, confirmation, blood-bank results, donor alert, donor taps "willing", coordinator calls, tracking updates
- About 40 seconds: one failure path (no stock and no donor reply leading to escalation, or misheard blood group caught at confirmation)
- Show consent screen, language switch, audit log and offline "pending" badge
- Final seconds: GitHub link

## 22. Open items and assumptions

- Whisper Flow API access, endpoint, limits and Odia accuracy are **not yet validated**. Test before committing. Keep the IndicConformer fallback
- Gemini free-tier limits and data-use terms must be reviewed. Never send real personal data during development
- Web push on iOS requires an installed PWA and is not guaranteed
- e-RaktKosh integration is mocked. Live access needs authorisation
- Escalation timeouts are suggestions and should be configurable
- Free-tier AI terms (data use, rate limits) should be reviewed. State "synthetic data only" in the privacy slide
- Verify event details against the official Unstop listing and attached PDFs before submission

## 23. Glossary

- **PRBC:** packed red blood cells
- **Component:** whole blood, PRBC, platelets or plasma
- **Potential donor:** a consenting registered person who passed preliminary filters. Not a medically eligible donor
- **Coordinator:** hospital staff member who verifies requests and coordinates donors
- **Tracking token:** long random string that identifies a request for the patient without login
