# PRD.md: Product Requirements Document

**Product:** RaktaSetu AI
**Version:** 1.0 (hackathon prototype)
**Event:** CodeRelay 5.0, IIT Bhubaneswar (Web2, AI for Bharat, Healthcare, Education & Rural Livelihoods)

---

## 1. Overview

RaktaSetu AI is a voice-first, multilingual web platform that helps people find emergency blood. It connects patients' families, blood banks, hospitals and voluntary donors through one simple website, even for people who cannot read, type or use complex forms.

## 2. Problem statement

Existing systems (for example e-RaktKosh) hold blood-bank and donor data, but are complex, English-heavy and form-heavy. In an emergency, low-literacy and rural families cannot navigate them. Stock data may be stale, donor outreach is manual, and there is no shared way to track a request.

**Gap addressed:** last-mile discovery, availability confirmation and coordination.

## 3. Goals

1. Let a first-time, low-literacy user create a blood request in **three taps or fewer** to reach results
2. Show nearby blood banks with distance, stock and freshness within seconds
3. Offer consent-based donor outreach when stock cannot be confirmed
4. Keep humans in charge of every medical and critical decision
5. Work on weak networks and recover from failures without losing the request
6. Satisfy CodeRelay 5.0 requirements: Privacy and Consent plus all six pillars

## 4. Non-goals

- Replacing e-RaktKosh or any government system
- Making medical decisions or certifying donor eligibility
- Live government integration (mocked in the prototype)
- WhatsApp, SMS or IVR (SMS and IVR are the production roadmap)
- Payments, e-commerce or paid AI services
- Training custom ML models

## 5. Personas

| Persona | Description | Key need |
|---|---|---|
| **Family member (last user)** | Rural, speaks Odia or Hindi, basic phone, weak network, cannot type confidently | Find blood fast, without reading or typing |
| **Helper** | ASHA worker, volunteer or relative submitting for a patient | Submit on someone's behalf with proper consent |
| **Donor** | Registered voluntary donor | Get relevant alerts, respond in one tap, control consent |
| **Hospital coordinator** | Staff at a hospital | See verified requests, call donors, close requests |
| **Blood bank staff** | Staff managing inventory | Update stock quickly |
| **Admin** | Platform team | Approve institutions, review audit logs |

## 6. User stories and requirements

### 6.1 Patient and family (no login)

| ID | Requirement | Priority |
|---|---|---|
| P-01 | Home page has one prominent "I need blood" button and a native-script language picker (Odia, Hindi, English) | Must |
| P-02 | Every patient screen offers audio instructions | Must |
| P-03 | User can request by speaking, photographing the doctor's slip, a simple form, or helper mode | Must |
| P-04 | AI extracts blood group, component, units, hospital and asks only for missing items, one question at a time | Must |
| P-05 | Confirmation screen with large cards and audio read-back. No request is created until the user confirms | Must |
| P-06 | Capture patient location (GPS, PIN code, district or spoken landmark) and hospital location **separately** | Must |
| P-07 | No account needed. Collect only a contact phone number | Must |
| P-08 | After creation, return a long random tracking link and show a "save this" prompt | Must |
| P-09 | Show nearby blood banks with distance, stock badge, last updated time, Call and Directions buttons | Must |
| P-10 | If stock is not confirmed, outdated or too far, offer "Find donors near me" which immediately alerts nearby consenting donors in safeguarded waves (no hospital gate) and streams willing replies (first name + initial, distance, Call only if donor opted in) | Must |
| P-11 | Live tracking page with a 5-step icon progress bar and audio, updated in real time | Must |
| P-12 | Helper mode records who submitted and whether the patient agreed | Should |
| P-13 | Saved offline drafts with a "Not sent yet" badge. Auto-sync on reconnect | Must |
| P-14 | Show state helpline and other banks when escalation occurs | Should |

### 6.2 Donor

| ID | Requirement | Priority |
|---|---|---|
| D-01 | Register with blood group, approximate location, phone, last donation date | Must |
| D-02 | Separate explicit consents: be contacted, use location, receive notifications | Must |
| D-03 | Receive alerts (web push if allowed, plus live dashboard card) with minimum information and `"Not yet reviewed by hospital"` badge when unreviewed; optionally opt in (unticked by default) to share phone with patient | Must |
| D-04 | Reply "I'm willing" or "Not available" in one tap | Must |
| D-05 | Withdraw consent at any time, honoured immediately | Must |
| D-06 | View own response history | Could |

### 6.3 Hospital coordinator

| ID | Requirement | Priority |
|---|---|---|
| H-01 | Secure login with role-based access | Must |
| H-02 | See new requests live | Must |
| H-03 | Review requests in parallel (`Mark reviewed` or `Flag as fake` to cancel and notify donors); alerts are not gated on review | Must |
| H-04 | View blood-bank results and donor responses | Must |
| H-05 | Tap-to-call willing donors. Donor phones are visible only to coordinators | Must |
| H-06 | Update status, and close as fulfilled or cancelled | Must |
| H-07 | Every action recorded in the audit log | Must |
| H-08 | Receive escalation reminders when timeouts expire | Must |

### 6.4 Blood bank staff

| ID | Requirement | Priority |
|---|---|---|
| B-01 | Secure login | Must |
| B-02 | Update inventory by group, component and units. Timestamp recorded automatically | Must |
| B-03 | Confirm availability for a specific request | Should |
| B-04 | See requests asking about their stock | Could |

### 6.5 Admin

| ID | Requirement | Priority |
|---|---|---|
| A-01 | Approve hospitals and blood banks | Must |
| A-02 | Manage users and roles | Should |
| A-03 | View and filter audit logs | Must |

### 6.6 AI

| ID | Requirement | Priority |
|---|---|---|
| AI-01 | Speech to text using the Whisper Flow free-tier API through a swappable adapter | Must |
| AI-02 | Odia fallback using self-hosted AI4Bharat IndicConformer if the primary provider fails on Odia | Should |
| AI-03 | Extraction with the Gemini free-tier API to strict JSON with a confidence value, validated by schema | Must |
| AI-04 | Slip reading through Tesseract OCR or Gemini free-tier vision, always user-confirmed | Should |
| AI-05 | Pre-recorded audio for fixed screens in Odia, Hindi and English | Must |
| AI-06 | Mock AI mode so the repo runs without API keys | Must |
| AI-07 | AI never selects donors, certifies eligibility or makes medical decisions | Must |

## 7. Functional rules

### 7.1 Request status flow
`submitted` → `bank_search` → `donor_search` → `donor_responded` → `hospital_coordination` → `medical_screening` → `fulfilled`
Side states: `escalated`, `cancelled` (patient cancel or coordinator flag), `closed`.
Parallel field: `reviewStatus` (`unreviewed` | `reviewed` | `flagged`).

- Status changes come only from real backend events or authorised staff
- Donor alerts start immediately when the patient taps "Find donors near me" (subject to wave, cooldown, 24h donor cap, and daily phone/IP safeguards); hospital review runs in parallel
- "Fulfilled" requires authorised confirmation

### 7.2 Blood-bank search
Filter by blood group, component, units, distance and freshness. Display reported stock with last update. Never claim blood is unavailable everywhere. Encourage confirmation with the blood bank.

### 7.3 Donor matching
Use configurable compatibility rules per component, proximity, recorded consent, a preliminary deferral filter (configurable) and current availability. Output is a list of **potential** donors only.

### 7.4 Escalation (configurable timers)
- No hospital review within the limit (default `VERIFY_TIMEOUT_MIN=10` minutes): remind the coordinator, then the admin (without blocking donor waves)
- No donor response within the limit (default `DONOR_TIMEOUT_MIN=30` minutes) or final wave ends without willing donors: escalate to the coordinator and show other banks and the helpline

## 8. Non-functional requirements

| ID | Requirement |
|---|---|
| N-01 | **Accessibility:** body text at least 18px, buttons at least 56px, high contrast, icon on every label, audio on patient screens |
| N-02 | **Languages:** Odia, Hindi, English through i18n. No hardcoded strings |
| N-03 | **Performance:** lightweight PWA, fast load on slow networks, no heavy images or animations |
| N-04 | **Offline:** drafts in IndexedDB. Never display "submitted" before the server confirms |
| N-05 | **Security:** bcrypt, JWT with refresh tokens, role-based access, input validation, rate limiting, helmet, strict CORS |
| N-06 | **Privacy:** consent records with timestamps, minimum data in alerts, no personal data in logs, private storage for photos, deletion policy |
| N-07 | **Reliability:** socket reconnect re-fetches state. The database is the source of truth |
| N-08 | **Auditability:** all important actions logged with actor, role, before and after |
| N-09 | **Cost:** free tools only. No secrets committed |
| N-10 | **Data:** synthetic data only in the prototype |
| N-11 | **Maintainability:** clean layering, reusable components, documented env variables |

## 9. Data requirements

Collections: `users`, `donors`, `hospitals`, `bloodbanks`, `inventory`, `bloodrequests`, `donormatches`, `notifications`, `consentrecords`, `uploads`, `auditlogs`. Full fields are in `PROJECT_CONTEXT.md` section 13.

Indexes: `2dsphere` on locations, unique `trackingToken`, compound inventory index.

## 10. Failure scenarios and acceptance

| Scenario | Expected behaviour |
|---|---|
| Speech misheard | Confirmation screen shows what AI understood. User can correct with a tap or voice. Form and helper mode available |
| No internet during submit | Draft saved. Orange "Not sent yet" badge. Auto-sync on reconnect. Never shows submitted prematurely |
| No stock and no donor reply in time | Escalates to coordinator. Other banks and helpline displayed |
| Hospital does not verify | Reminder to coordinator, then admin. Donors are not alerted meanwhile |
| Fake or spam request | Unverified requests cannot alert donors. Rate limits apply |
| AI uncertain or slip unreadable | System says so and offers alternative input or human help |
| Donor withdraws consent | Removed from matching immediately |

## 11. Acceptance criteria (prototype)

1. A new user can open the site, speak a request in Odia or Hindi, confirm it and see blood-bank results with no sign-up
2. The confirmation screen always appears before request creation
3. A coordinator sees the request live and can verify it. Donors are alerted only after verification
4. A donor can reply "I'm willing", and the coordinator sees it live
5. The tracking page updates in real time and matches real backend statuses
6. At least one failure path works end to end and can be shown in the demo
7. The repo runs with mock AI mode and no keys, with seeded synthetic data
8. No secrets appear anywhere in the repository

## 12. Success metrics (demo and pilot ideas)

- Time from opening the site to seeing blood-bank results
- Share of requests confirmed on the first read-back
- Time from verification to first donor response
- Share of requests reaching fulfilment
- Task completion rate for first-time low-literacy testers

## 13. Scope phases

**Phase 1: prototype (MVP)**
Backend foundation, patient flow (form then voice), blood-bank search, tracking, coordinator dashboard, donor registration and responses, blood bank dashboard, offline drafts, escalation, audit log, admin basics, demo video.

**Phase 2: stretch**
Slip photo reading, Odia fallback service, web push polish, admin analytics.

**Phase 3: future**
SMS and IVR fallback, live e-RaktKosh integration (with authorisation), more languages, district-wise rollout.

## 14. CodeRelay 5.0 alignment

| Judging area | How we address it |
|---|---|
| Problem and user fit | Low-literacy rural family in an emergency |
| Pillar depth | All six pillars, each mapped to a journey step |
| Exception and failure design | Section 10 plus a demo failure path |
| Architecture and feasibility | Free stack, modular backend, local demo |
| User experience | Voice-first, three taps, audio, helper mode |
| Clarity | One-line problem statement and a simple journey diagram |

Submission: pitch deck (max 10 slides) + Agent Card PDF named `AgentCard_<TeamName>.pdf`. Prototype tier adds demo video (max 3 minutes) and a public GitHub repo with README.

## 15. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Odia speech accuracy is weak | Test early, confirmation screen, IndicConformer fallback, form and helper mode |
| Free-tier AI rate limits (Whisper Flow, Gemini) | Retry with backoff, mock mode, form and helper fallback, record the demo off-peak, swappable adapters |
| Donors do not see web notifications | Coordinator tap-to-call, SMS as production plan, stated honestly |
| Stale inventory misleads families | Show last updated time, always ask to confirm with the blood bank |
| Fake requests spam donors | Hospital verification gate, rate limits |
| Privacy of health data | Consent records, minimum data, private storage, synthetic data |
| Scope too large | Build in the order of section 13. Cut Phase 2 first |

## 16. Open questions

- Does the Whisper Flow free tier expose an API we can call, with what limits, and how accurate is it on Odia? (needs real testing)
- Final escalation timeout values
- Whether hospital verification can be optional for confirmed-stock-only requests
- Exact data fields accepted for helper-mode consent
- Event details to double-check against the official Unstop listing and attached PDFs
