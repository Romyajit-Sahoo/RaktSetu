# 🩸 RaktaSetu AI

**A voice-first, multilingual emergency blood discovery and coordination PWA built for the last user in the line — even if they cannot read or type.**

> **Event:** CodeRelay 5.0, IIT Bhubaneswar · **Track:** Web2 — AI for Bharat (*Healthcare, Education & Rural Livelihoods*)

---

## 1. The Problem We Solve

Government portals like **e-RaktKosh** hold blood-bank and donor records, but their English-heavy, form-heavy interfaces break down in emergencies for low-literacy and rural families. Critical minutes are lost when families cannot navigate complex screens, verify whether listed stock is fresh, or reach nearby willing donors quickly.

RaktaSetu AI **does not replace e-RaktKosh** or claim blood-group matching is new. It closes the **last-mile gap**: accessible discovery, availability confirmation, consent-based donor outreach, and live coordination.

---

## 2. Who Uses It (Roles & Access)

| User / Role | Login Required? | What They Do |
|---|---|---|
| **Patient / Family** | **No (Guest)** | Speak, snap a slip, or tap icons; confirm details; view nearby blood banks; trigger nearby donor waves; track live 5-step progress via a random token link |
| **Helper (ASHA / Volunteer / Relative)** | **No (Guest)** | Submit on the patient's behalf while recording helper details and explicit patient agreement |
| **Voluntary Donor** | Yes | Register once with 3 separate opt-in consents, receive area-only alerts, reply **"I'm willing"** (with optional phone-share toggle) or **"Not available"**, or withdraw consent anytime |
| **Hospital Coordinator** | Yes | View live requests, mark reviewed or **Flag as fake** in parallel, tap-to-call willing potential donors, update fulfillment status |
| **Blood Bank Staff** | Yes | Update stock grid (blood group, component, units) with server-stamped freshness and confirm availability |
| **Admin** | Yes | Approve pending hospitals, blood banks, and staff; inspect filterable audit logs |

---

## 3. How Users Interact (3 Taps to Blood Banks)

1. **Open & Speak (Odia / Hindi / English):** One giant red **"I need blood"** button on the home screen, native-script language switcher (`ଓଡ଼ିଆ | हिन्दी | English`), and an **Audio Listen (`🔊`)** + **Help (`❓`)** footer on every patient screen.
2. **Choose Input Mode:** **Speak**, **Photo of Doctor's Slip**, **Tap Buttons**, or **Helper Mode**.
3. **One Question at a Time:** Only missing fields (`bloodGroup`, `component`, `units`, `hospital`) are asked sequentially — `"I don't know"` is always allowed.
4. **Mandatory Confirmation Screen:** Large readable cards with audio read-back and low-confidence amber `"Please check"` highlights. **No request is ever created until the user taps Yes.**
5. **Separate Locations & Consent:** Patient location (GPS, Odisha PIN, or district) and hospital location are stored separately; contact phone uses an unticked-by-default consent box.
6. **Nearby Blood Banks First:** Sorted by geospatial distance (`2dsphere`) with freshness badges (`🟢` fresh, `🟡` low/older, `🔴` none/outdated), `Call`, `Directions` (OpenStreetMap), and an explicit *"Reported stock — call to confirm"* notice.
7. **Instant Donor Waves + Parallel Hospital Review:** If nearby stock is unconfirmed, tapping **"Find donors near me"** immediately alerts Wave 1 of nearest consenting compatible donors (with cooldown, wave size, 24h donor fatigue cap, and daily IP/phone safeguards). Willing replies stream live to the patient's screen via Socket.IO while hospital coordinators review in parallel and can flag fake requests.

---

## 4. Main AI Pipeline & Safety Boundaries

```
  User Voice (Odia / Hindi / English)
         │
         ▼
  Speech Adapter ──► Whisper Large v3 (Groq / Whisper Flow free tier)
         │                 └─► Odia / low-quality fallback ──► ai-service (AI4Bharat IndicConformer)
         ▼
  Extraction Adapter ──► Gemini (gemini-3.5-flash-lite / free tier, strict JSON)
         │                 └─► Doctor's Slip Photo ──► Gemini Vision / OCR (private upload + deleteAfter)
         ▼
  Zod Schema Validation & Normalization
         ├─► Valid & Confident ──► Pre-fills cards & asks only missing questions
         └─► Invalid / Low Confidence (422) / Provider Down (502/429/503)
                   └─► Never guesses ──► Prompts user or switches seamlessly to tap-buttons
```

**Non-negotiable AI Rules:**
- **AI only understands and extracts.** It never selects donors, certifies medical eligibility, or generates database queries.
- **Qualified humans decide everything medical.** Willing donors are clearly labelled **potential donors**; final screening and crossmatching are performed by hospital/blood-bank professionals.
- **Keyless Mock Mode (`AI_MOCK_MODE=true` & `MOCK_MODE=true`):** Runs end-to-end with deterministic transcripts, synthetic blood banks/donors, and an automatic donor-reply simulator so judges can test the entire live flow on one machine.

---

## 5. Architecture & Tech Stack

| Layer | Technology |
|---|---|
| **Frontend PWA** | React, Vite, Tailwind CSS (`18px+` body, `56px+` touch buttons), `vite-plugin-pwa`, Dexie (IndexedDB offline drafts), Leaflet + OpenStreetMap, `react-i18next` (`Noto Sans Odia`, `Noto Sans Devanagari`, `Inter`), `socket.io-client` |
| **Backend API** | Node.js, Express (`routes → controllers → services → models`), Zod validation, JWT + bcrypt RBAC, Socket.IO (authenticated rooms), Web Push (`vapid`), `node-cron` (escalation & alert-expiry jobs), Helmet, CORS, rate limiting, PII-redacted `pino` logging |
| **Database** | MongoDB Atlas M0 + Mongoose (`2dsphere` geospatial indexes on hospitals, blood banks, donors, and separate patient/hospital locations) |
| **AI & Speech** | Groq / Whisper Flow (`whisper-large-v3`) + optional Python FastAPI `ai-service/` (IndicConformer Odia fallback) + Gemini (`gemini-3.5-flash-lite`) |

### CodeRelay 5.0 Pillar Alignment
1. **Privacy & Consent:** 3 separate unticked donor consents, immediate withdrawal, opt-in patient phone sharing, area-only donor alerts, private slip uploads with `deleteAfter`, zero PII in logs.
2. **Inclusive Access:** Odia/Hindi/English native scripts, voice + audio read-back on every screen, icon-first cards, Helper mode.
3. **Low-Bandwidth & Offline:** Lightweight PWA, lazy-loaded maps and staff dashboards, IndexedDB offline drafts with an honest orange **"Not sent yet"** badge (never shows "Request sent" until HTTP `201`) and auto-sync on reconnect.
4. **Interoperability:** Standard versioned REST (`/api/v1`) and socket contracts ready for e-RaktKosh integration.
5. **Auditability & Human Oversight:** Immutable `AuditLog` for state changes, parallel hospital review & *"Flag as fake"*, human-confirmed fulfillment.
6. **Scale & Operations:** Modular layered backend, `2dsphere` geo indexing, wave-based donor outreach with anti-spam/fatigue safeguards.

---

## 6. Quick Start (Runs Keyless in Mock Mode or Live with `.env`)

### 1. Environment Setup
```bash
cp .env.example .env
```
- **Zero-key demo mode:** Set `AI_MOCK_MODE=true` and `MOCK_MODE=true` (with `MONGODB_URI` pointing to your MongoDB Atlas M0 or local MongoDB).
- **Live AI mode:** Fill `MONGODB_URI`, `STT_API_URL`, `STT_API_KEY`, `STT_MODEL=whisper-large-v3`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and set `AI_MOCK_MODE=false`. Never commit `.env`.

### 2. Backend (`http://localhost:5000`)
```bash
cd backend
npm install
npm run seed          # Seeds synthetic hospitals, 6 blood banks, inventory (no_stock), and 12 donors
npm run dev           # Starts Express + Socket.IO + escalation/retention/alertWave jobs
```
*(Optional stock scenario: `npm run seed -- --scenario=stock_available`)*

### 3. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

### 4. Demo Accounts (Synthetic Seed Data Only)
- **Donor:** `9000000001` / `Demo@1234` *(Anita D., O+)*
- **Hospital Coordinator:** `9100000002` / `Demo@1234`
- **Blood Bank Staff:** `9100000003` / `Demo@1234`
- **Admin:** `9100000001` / `Demo@1234`

### 5. Automated Verification
- **Backend:** `cd backend && npm test` (`10/10` Jest suites, `44/44` tests passed using `mongodb-memory-server`)
- **Frontend:** `cd frontend && npm test && npm run build` (`10/10` Vitest suites, `44/44` tests passed, PWA build clean)

---

## 7. Repository & Documentation Map

- [`backend/`](backend) — Express API, Mongoose models, safeguards/matching/AI adapters, Socket.IO, cron jobs, seeds, Jest tests
- [`frontend/`](frontend) — Multilingual React PWA, patient/donor/coordinator/blood-bank/admin views, Dexie offline queue, Vitest tests
- [`ai-service/`](ai-service) — Optional Python FastAPI service for self-hosted Odia IndicConformer speech fallback
- [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`PRD.md`](PRD.md) · [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md) · [`UI_UX.md`](UI_UX.md) · [`TECH_STACK.md`](TECH_STACK.md) · [`CHANGELOG.md`](CHANGELOG.md)
- [`docs/demo-script.md`](docs/demo-script.md) · [`docs/manual-verification-checklist.md`](docs/manual-verification-checklist.md) · [`Antigravity Files/CR-001_AUTO_DONOR_ALERT.md`](Antigravity%20Files/CR-001_AUTO_DONOR_ALERT.md)
