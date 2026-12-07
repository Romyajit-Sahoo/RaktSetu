# RaktaSetu AI

**A voice-first, multilingual web platform that helps families find emergency blood, even if they cannot read or type.**

> Hackathon: CodeRelay 5.0, IIT Bhubaneswar
> Track: Web2, AI for Bharat
> Sub-track: Healthcare, Education & Rural Livelihoods

---

## 1. The problem

When a family member needs blood urgently, existing systems such as the government e-RaktKosh portal expect people to read complex English screens, type the right details and know where to look.

Low-literacy and rural families lose critical time because they cannot navigate these systems. Even when blood banks have stock, families often cannot discover it, confirm it, or reach willing donors quickly.

RaktaSetu AI does **not** replace e-RaktKosh or claim blood-group matching is new. It closes the **last-mile gap**: discovery, availability confirmation and coordination between patients, blood banks, hospitals and voluntary donors.

## 2. The solution in one paragraph

Anyone can open the website and press one big **"I need blood"** button. They speak in Odia, Hindi or English (or photograph the doctor's slip), and AI fills in the details. The user confirms with one tap. The platform shows nearby blood banks with distance, stock and a call button. If stock cannot be confirmed, it offers to alert nearby registered donors, who simply tap **"I'm willing"**. A hospital coordinator verifies every request, calls willing donors and updates the status. The family follows live progress on a simple tracking page.

## 3. Key features

- **Voice-first interface** in Odia, Hindi and English, with audio on every screen
- **Photo of doctor's slip** is read by AI, then confirmed by the user before use
- **Helper mode** so an ASHA worker, volunteer or relative can submit for the patient
- **One question at a time**, never a long form
- **Mandatory confirmation screen** with read-back. Nothing is created without a tap on "Yes"
- **Blood-bank-first search** using geospatial queries, with stock freshness shown
- **Consent-based donor matching** and one-tap donor response
- **Hospital verification** before donors are notified (blocks spam and fake requests)
- **Live tracking** through Socket.IO, with a 5-step icon progress bar
- **Offline drafts** (PWA). A request is never shown as "submitted" until the server confirms it
- **Audit log** for every important action
- **Privacy and consent** controls, including consent withdrawal for donors

## 4. Who uses it

| User | Needs login? | What they do |
|---|---|---|
| Patient or family | No (guest) | Request blood, view results, track status |
| Donor | Yes | Register, give consent, respond to alerts |
| Hospital coordinator | Yes | Verify requests, call donors, update status |
| Blood bank staff | Yes | Update stock, confirm availability |
| Admin | Yes | Approve hospitals and blood banks, view audit logs |

There are **4 dashboards**: Donor, Hospital Coordinator, Blood Bank and Admin. Patients use simple public screens and a tracking page.

## 5. Tech stack (free tools only)

| Layer | Technology |
|---|---|
| Frontend | React + Vite + Tailwind CSS, as a PWA |
| Offline storage | IndexedDB (Dexie) |
| Maps | Leaflet + OpenStreetMap |
| i18n | react-i18next (Odia, Hindi, English) |
| Fonts | Noto Sans Odia, Noto Sans Devanagari, Inter |
| Backend | Node.js + Express |
| Database | MongoDB Atlas (free M0) + Mongoose, 2dsphere geo indexes |
| Auth | JWT (role-based access) + bcrypt |
| Real-time | Socket.IO |
| Speech to text | Whisper Flow free-tier API through a swappable `speech` adapter, with self-hosted AI4Bharat IndicConformer as the Odia fallback |
| Understanding and extraction | Gemini free-tier API, returning schema-validated strict JSON |
| Slip reading | Tesseract OCR or Gemini free-tier vision, always confirmed by the user |
| Notifications | Web Push (PWA) plus coordinator tap-to-call |
| Hosting | Local for development and demo recording. Optional free hosting later |

> No paid APIs are required. Free tiers are used. Every key lives in `.env` and is never committed.

## 6. Architecture

```
React PWA (patient, donor, hospital, blood bank, admin)
        |  REST + Socket.IO
        v
Node.js + Express backend
  - auth + role checks      - request lifecycle
  - blood-bank search       - donor matching
  - AI adapters (speech, extraction, OCR)
  - escalation timers       - audit log
        |
        v
MongoDB Atlas (geo indexes)
```

The AI only **understands and extracts**. The backend validates everything. AI never chooses a donor, certifies eligibility or makes any medical decision.

## 7. Request flow

1. Patient opens the site and picks a language
2. Speaks, photographs the slip, fills the form, or uses helper mode
3. AI extracts blood group, component, units and hospital
4. Missing details are asked one at a time
5. Confirmation screen with audio read-back. Patient taps "Yes"
6. Location is captured (GPS, PIN code or district). Patient location and hospital location are stored separately
7. Backend creates the request and returns a **long random tracking link**
8. Nearby blood banks are searched and displayed
9. If stock is not confirmed, donor search is offered
10. Hospital coordinator verifies, then consenting donors are alerted
11. Donors tap "I'm willing" or "Not available"
12. Coordinator calls willing donors, qualified staff screen them, and the request is closed
13. Live status updates reach the tracking page throughout

## 8. Failure handling

| Failure | What the system does |
|---|---|
| Speech misheard or low confidence | Confirmation screen catches it, with form or helper-mode fallback |
| No internet | Draft saved on device with an orange "Not sent yet" badge. Auto-sync on reconnect |
| No stock and no donor reply in time | Automatic escalation to coordinator, other banks and state helpline shown |
| Hospital does not verify in time | Reminder to coordinator, then admin |
| Fake or spam request | Stays unverified, donors are not notified. Rate limits apply |
| AI unsure | Says so and offers form, helper mode or human call |

## 8. CodeRelay 5.0 pillar coverage

1. **Privacy and Consent (compulsory):** donor opt-in, consent records, withdrawal, role-based access, minimum data shared in alerts
2. **Inclusive Access:** Odia, Hindi, English, voice, audio replies, large buttons, helper mode
3. **Low-bandwidth and Offline:** lightweight PWA, offline drafts, auto-sync
4. **Interoperability:** common REST APIs, mock e-RaktKosh adapter, importable inventory
5. **Auditability and Human Oversight:** audit log, hospital verification, humans make all medical decisions
6. **Scale and Operations:** modular backend, geo indexes, district-wise rollout plan

## 9. Project structure

```
raktasetu-ai/
├── AGENTS.md
├── README.md
├── PROJECT_CONTEXT.md
├── PRD.md
├── .env.example
├── .gitignore
├── backend/
│   ├── server.js
│   ├── app.js
│   └── src/
│       ├── config/        # db, env, socket
│       ├── models/
│       ├── routes/
│       ├── controllers/
│       ├── services/      # ai, matching, inventory, notification, audit
│       ├── middleware/    # auth, role, validate, rateLimit, error
│       ├── sockets/
│       ├── jobs/          # escalation timers
│       ├── utils/
│       ├── seed/          # synthetic data
│       └── tests/
├── frontend/
│   ├── public/            # manifest, icons, pre-recorded audio (or, hi, en)
│   └── src/
│       ├── components/    # ui, voice, layout
│       ├── features/      # patient, donor, hospital, bloodbank, admin
│       ├── pages/
│       ├── hooks/
│       ├── services/      # api client, socket client
│       ├── i18n/          # en.json, hi.json, or.json
│       ├── offline/       # IndexedDB drafts and sync
│       └── utils/
├── ai-service/            # optional Python service for Indic speech models
└── docs/
```

## 10. Getting started

> Setup steps will be finalised as the code is built. This is the planned flow.

```bash
# 1. Clone
git clone <repo-url>
cd raktasetu-ai

# 2. Configure environment
cp .env.example .env     # then fill in your own values

# 3. Backend
cd backend
npm install
npm run seed             # loads synthetic blood banks, donors, hospitals
npm run dev

# 4. Frontend (new terminal)
cd frontend
npm install
npm run dev
```

### Environment variables (see `.env.example`)

| Variable | Purpose |
|---|---|
| `PORT` | Backend port |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Token signing |
| `CLIENT_URL` | Allowed frontend origin (CORS) |
| `STT_PROVIDER` / `STT_API_URL` / `STT_API_KEY` | Whisper Flow free-tier speech-to-text settings |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Gemini free-tier key and model name |
| `AI_MOCK_MODE` | `true` runs the app with sample transcripts and no keys |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web Push |

Never commit real keys. The app must run in a **mock AI mode** (sample transcripts) so anyone can try it without keys.

## 11. Safety and ethics

- Uses **synthetic data only** in the prototype
- Inventory shown is *reported* stock. Families are always asked to confirm with the blood bank
- Donor "willing" replies are **potential** donors, not medically eligible donors
- Final donor screening, testing and crossmatching are done by qualified professionals
- Donor phone numbers are never shown to patients
- Prescription photos are sensitive health data: private storage, limited access, deletion policy

## 12. Known limitations

- Web notifications only reach donors who installed the PWA and allowed notifications. The coordinator's tap-to-call is the backup, and SMS or IVR is the production plan
- Odia speech accuracy must be validated on real recordings
- e-RaktKosh is mocked. Live integration needs official authorisation
- Free-tier AI (Whisper Flow and Gemini) has rate limits and no production guarantee. The app falls back to mock mode, form input or helper mode when limits are hit

## 13. Team

`<Team name>` | `<Members>` | CGU Bhubaneswar

## 14. License

`<Choose a license>`
