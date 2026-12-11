# 🩸 RaktaSetu AI

### Speak. Confirm. Find blood.

**A voice-first, multilingual web platform that helps families find emergency blood, even if they cannot read or type.**

`CodeRelay 5.0 · IIT Bhubaneswar` · `Track: Web2, AI for Bharat` · `Sub-track: Healthcare, Education & Rural Livelihoods` · `Team VisionX · C. V. Raman Global University`

 

## 💔 The problem

When a family member needs blood urgently, every minute counts. India already has blood banks and registered donors, and government portals like **e-RaktKosh** hold the records. But those screens are English-heavy and form-heavy.

Picture a family in rural Odisha. They speak Odia, they have a basic phone, and they cannot type confidently. They cannot navigate a complex portal at 2 a.m. They cannot tell whether the listed stock is fresh. When banks have none, they phone donors one by one.

**The last user in the line loses the most time exactly when time matters most.**

## 💡 Our solution

RaktaSetu AI does **not** replace e-RaktKosh, and does not claim blood-group matching is new. It closes the **last-mile gap**:

| The gap | How RaktaSetu closes it |
|---|---|
| Hard to ask for help | One giant **"I need blood"** button. Speak in **Odia, Hindi or English**, snap the doctor's slip, tap icons, or let a helper do it |
| Fear of AI mistakes | AI extracts details, then a **confirmation screen reads everything back**. Nothing is created until the user taps **Yes** |
| Don't know where blood is | Nearby blood banks with distance, freshness badge (🟢🟡🔴), call and directions |
| Stock is empty | Tap **"Find donors near me"** and compatible, consenting donors nearby are alerted instantly |
| Waiting in the dark | Willing donors appear **live** on the patient's screen. Hospital staff watch in parallel |

## ✨ What makes it different

- **Built for the last user:** voice, icons, audio read-back, helper mode, and no sign-up for patients
- **Honest by design:** "Reported stock, call to confirm". "Not sent yet" is never shown as sent. Donors are *potential* donors, never medically cleared
- **AI that knows its place:** it only understands and extracts. It never picks donors, checks eligibility or makes medical decisions
- **Consent first:** donors opt in per purpose, can withdraw any time, and choose whether to share their phone
- **Humans stay in charge:** hospital coordinators review in parallel, can **flag fake requests**, and professionals do all screening
- **Judge-friendly:** runs fully in **mock mode** with no API keys

---

## 🚶 User journey

```mermaid
flowchart TD
    A(["Open site: one big 'I need blood' button"]) --> B{"How to tell us?"}
    B -->|Speak| C["Voice in Odia, Hindi or English"]
    B -->|Photo| D["Doctor's slip photo"]
    B -->|Buttons| E["Tap icons"]
    B -->|Helper| F["ASHA worker or relative submits"]
    C --> G["AI extracts blood group, units, hospital"]
    D --> G
    E --> G
    F --> G
    G --> H["Asks one question at a time for anything missing"]
    H --> I{{"Confirmation screen with audio read-back"}}
    I -->|Yes| J["Request created + private tracking link"]
    I -->|Change| H
    J --> K["Nearby blood banks: distance, freshness, call, directions"]
    K --> L{"Stock confirmed nearby?"}
    L -->|Yes| M["Family calls the blood bank to confirm"]
    L -->|No or too far| N["Tap 'Find donors near me'"]
    N --> O["Compatible consenting donors alerted in waves"]
    O --> P["Donor taps 'I'm willing' or 'Not available'"]
    P --> Q["Willing donors appear live on the patient screen"]
    Q --> R["Hospital coordinator reviews, calls donors, flags fakes"]
    R --> S["Qualified staff screen donors, request closed"]
```

### Who uses it

| Role | Login? | What they do |
|---|---|---|
| **Patient / family** | yes | Request blood, see banks, alert donors, track live through a private link | 
| **Donor** | Yes | Register with 3 separate consents, get area-only alerts, reply willing or not, withdraw consent any time |
| **Hospital coordinator** | Yes | Live requests, mark reviewed, **flag as fake**, call willing donors, update status |
| **Blood bank staff** | Yes | Update stock, confirm availability |
| **Admin** | Yes | Approve hospitals, banks and staff, inspect audit logs |

---

## 🛡️ Pillars we address (CodeRelay 5.0)

| # | Pillar | Where it applies and what we built | Without it |
|---|---|---|---|
| 1 | **Privacy & Consent** *(compulsory)* | Donor registration and alerts. Three separate unticked consents (contact, location, alerts) with timestamps, withdrawal any time, role-based access, area-only alerts, opt-in phone sharing, no personal data in logs | Donors lose trust and personal data is misused |
| 2 | **Inclusive Access** | The whole patient journey. Odia, Hindi and English voice, audio read-back, icon-first screens, prescription photo upload, assisted (helper) mode | Low-literacy users cannot even start a request |
| 3 | **Auditability & Human Oversight** | Review and fulfilment. Audit log for state changes, coordinator review, **flag suspicious request**, professional donor screening | AI errors or fake requests could harm patients and donors |
| 4 | **Interoperability** | Blood bank discovery and inventory. Versioned REST APIs and a mock inventory adapter, **designed to integrate with UHI / e-RaktKosh through authorised APIs** | We would create one more isolated database |

> The prototype uses **synthetic data** and mock inventory. Live government integration needs official authorisation.

**Also built (extras):** installable PWA, offline request drafts with an honest orange "Not sent yet" badge, lazy-loaded maps, and geo-indexed, wave-based donor outreach for district-level rollout.

---

## 🧯 What if something fails? (failure design)

| Failure | What the system does |
|---|---|
| **Speech misheard or unclear** | Confirmation screen shows what AI understood. User fixes by tap or voice. Low-confidence fields are highlighted. Never guesses. Buttons and helper mode are always available |
| **AI or speech service down, slow or rate-limited** | Clear message, then switches to the button form. Request still completes |
| **No nearby stock, or stock data is old** | Freshness badges and a "call to confirm" notice. One tap to **Find donors near me** |
| **No donor replies in time** | Alert waves widen the radius. If still nothing, escalates to the hospital coordinator, other banks and the helpline |
| **Fake or spam request** | Cooldowns, wave size, per-donor 24-hour cap, daily phone and IP limits. Coordinator can **flag as fake**, which cancels alerts |
| **No internet during submit** | Draft is saved with a "Not sent yet" badge and syncs later. "Request sent" appears only after the server returns success |

A human always finishes the case.

---

## 🧠 AI pipeline and safety rules

```mermaid
flowchart LR
    V["Voice: Odia / Hindi / English"] --> S["Speech adapter: Whisper large-v3"]
    S -.->|"Odia or low quality"| IC["ai-service: IndicConformer"]
    S --> X["Extraction adapter: Gemini, strict JSON"]
    IC --> X
    Ph["Doctor's slip photo"] --> X
    X --> Z["Zod validation"]
    Z -->|"Valid and confident"| OK["Pre-fill cards, ask only what is missing"]
    Z -->|"Invalid, low confidence, or provider down"| FB["Ask the user or switch to tap buttons"]
```

**Non-negotiable rules**
- AI only **understands and extracts**. It never selects donors, certifies eligibility, or writes database queries
- Every AI output is **schema-validated**. Low confidence means ask the user, never guess
- Willing donors are labelled **potential donors**. Final screening and crossmatching are done by qualified professionals
- Providers sit behind **swappable adapters**. A keyless **mock mode** keeps the demo working

---

## 🏗️ Architecture and tech stack

```mermaid
flowchart LR
    subgraph Clients
      P["Patient or helper (guest)"]
      D["Donor"]
      H["Hospital coordinator"]
      B["Blood bank staff"]
      A["Admin"]
    end
    Clients -->|"REST + Socket.IO"| API["Node.js + Express API"]
    API --> DB[("MongoDB Atlas")]
    API --> STT["Speech adapter"]
    API --> LLM["Gemini extraction"]
    STT -.-> IC["ai-service: IndicConformer (Odia fallback)"]
    API --> PUSH["Web Push"]
```

| Layer | Technology |
|---|---|
| **Frontend** | React, Vite, Tailwind CSS, `react-i18next`, Socket.IO client, Leaflet, PWA (`vite-plugin-pwa`, Dexie drafts) |
| **Backend** | Node.js, Express (routes, controllers, services, models), Zod, JWT + bcrypt with role-based access, Socket.IO rooms, Web Push, `node-cron`, Helmet, CORS, rate limiting |
| **Database** | MongoDB Atlas + Mongoose, `2dsphere` geospatial indexes |
| **AI** | Whisper large-v3 free-tier speech API, Gemini free tier (strict JSON extraction and slip reading), optional Python `ai-service/` with IndicConformer for Odia |

All tools are **free or free-tier**. No paid APIs are needed to run or judge this project.

---

## 🚀 Run it in 2 minutes (no API keys needed)

```bash
# 1. Environment
cp .env.example .env
#    For the keyless demo set:  AI_MOCK_MODE=true  and  MOCK_MODE=true
#    Set MONGODB_URI to your MongoDB Atlas free cluster or a local MongoDB

# 2. Backend  ->  http://localhost:5000
cd backend
npm install
npm run seed      # synthetic hospitals, 6 blood banks, inventory (no_stock), 12 donors
npm run dev

# 3. Frontend  ->  http://localhost:5173   (new terminal)
cd frontend
npm install
npm run dev
```

Optional scenario with stock available: `npm run seed -- --scenario=stock_available`

### 🎯 Try the demo story
1. Open the site and tap **I need blood**
2. Speak (or tap) **O positive, 2 units, AIIMS Bhubaneswar**
3. Check the confirmation screen, then tap **Yes**
4. See nearby banks. In the default scenario none has fresh O+ stock
5. Tap **Find donors near me**. Mock donors reply and appear **live**
6. In another tab, log in as the coordinator to see the donor panel and **Flag as fake**

 
### Live AI mode (optional)
Fill `MONGODB_URI`, `STT_API_URL`, `STT_API_KEY`, `STT_MODEL=whisper-large-v3`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and set `AI_MOCK_MODE=false`. **Never commit `.env`.**

### ✅ Tests
```bash
cd backend  && npm test
cd frontend && npm test && npm run build
```

---

## ⚠️ Safety, privacy and limitations

- **Synthetic data only.** No real patient, donor or blood bank data is used
- **Reported stock is not confirmed stock.** Families are always asked to call and confirm
- **Not medical advice.** RaktaSetu never decides donor eligibility. Professionals do
- Web push reaches only donors who installed the app and allowed notifications. The coordinator's call is the backup, and SMS or IVR is the production plan
- Odia speech accuracy needs validation on real recordings, so an open-source Odia fallback is included
- e-RaktKosh / UHI integration is **designed, not live**. It needs official authorisation
- Before real-world use, add phone OTP verification for patient requests

## 🗺️ Roadmap
SMS and IVR fallback · live e-RaktKosh / UHI integration · more Indian languages · district-by-district rollout with hospital and blood bank partners

---

 

## 👥 Team VisionX
C. V. Raman Global University

Romyajit Sahoo (Team Lead) · Roshan · Snehalata Patro · Khushi Singh

 

---

<p align="center"><b>RaktaSetu: the bridge to blood.</b> 🩸</p>