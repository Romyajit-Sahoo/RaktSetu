# TECH_STACK.md

Every technology used in RaktaSetu AI, why it was chosen, and what was rejected. All tools are free or have a free tier, as required by CodeRelay 5.0 Round 1.

---

## 1. Summary

| Layer | Choice |
|---|---|
| Frontend | React + Vite + Tailwind CSS (PWA) |
| Offline storage | IndexedDB through Dexie |
| Maps | Leaflet + OpenStreetMap |
| Internationalisation | react-i18next |
| Fonts | Noto Sans Odia, Noto Sans Devanagari, Inter |
| Backend | Node.js + Express |
| Database | MongoDB Atlas (M0 free) + Mongoose |
| Auth | JWT + bcrypt |
| Real-time | Socket.IO |
| Speech to text | Whisper Flow free-tier API, with IndicConformer (self-hosted) as Odia fallback |
| Understanding and extraction | Gemini free-tier API |
| Slip reading | Tesseract OCR or Gemini vision |
| Notifications | Web Push (VAPID) plus coordinator tap-to-call |
| Validation | Zod |
| Testing | Jest + Supertest (backend), Vitest + Testing Library (frontend) |
| Version control | Git + GitHub |

## 2. Frontend

| Tech | Why |
|---|---|
| React + Vite | Fast, familiar, small bundles |
| Tailwind CSS | Quick, consistent, large-button and high-contrast styling |
| vite-plugin-pwa | Installable app, offline shell, push support |
| Dexie (IndexedDB) | Offline drafts that sync later |
| react-i18next | Odia, Hindi and English with no hardcoded strings |
| Leaflet + OpenStreetMap | Free maps, no API key or billing |
| socket.io-client | Live updates |
| react-router-dom | Public patient routes and role-guarded dashboards |
| axios or fetch | One API client in `services/` |

**Accessibility settings**
- Body text 18px or larger, buttons 56px or taller
- High contrast, icon on every label, short sentences
- Audio on every patient screen. Pre-recorded Odia, Hindi and English clips for fixed screens
- Fonts: **Noto Sans Odia** (Odia), **Noto Sans Devanagari** (Hindi), **Inter** (English)

## 3. Backend

| Tech | Why |
|---|---|
| Node.js + Express | Simple, well known, fits real-time |
| Mongoose | Schemas, validation, geospatial indexes |
| jsonwebtoken + bcrypt | Standard auth |
| Zod | Request validation and AI output validation |
| helmet, cors, express-rate-limit | Basic hardening |
| socket.io | Rooms, auth handshake, reconnect |
| multer | Upload handling for slip photos |
| web-push | Browser push notifications |
| node-cron | Escalation timers (no Redis needed yet) |
| dotenv | Environment variables |
| pino or morgan | Logging without personal data |

## 4. AI stack

| Job | Provider | Notes |
|---|---|---|
| Speech to text | **Whisper Flow free tier** | Team's chosen provider, called from the backend through the `speech` adapter. Confirm API access, endpoint, limits and language support before building on it |
| Odia fallback | AI4Bharat IndicConformer (open source, self-hosted) | Whisper-family models do not support Odia. Run in `ai-service/` |
| Extraction | **Gemini free tier** | Structured JSON output, schema-validated with Zod |
| Slip vision | Tesseract OCR or Gemini vision | User always confirms |
| Voice replies | Pre-recorded audio, browser speech synthesis as fallback | Reliable Odia voice |
| Mock mode | `AI_MOCK_MODE=true` | Sample transcripts so the repo runs without keys |

**Free-tier rules**
- Keys only in `.env`, never in the browser or GitHub
- Handle HTTP 429 with retry and backoff
- Synthetic data only during development and demo
- Review each provider's data-use terms before use
- Keep adapters swappable. If a free tier changes, replace one file

## 5. Database

- **MongoDB Atlas M0** free cluster
- `2dsphere` indexes for banks, donors, hospitals and requests
- Collections: `users`, `donors`, `hospitals`, `bloodbanks`, `inventory`, `bloodrequests`, `donormatches`, `notifications`, `consentrecords`, `uploads`, `auditlogs`

## 6. Dependencies (approved list)

**Backend:** express, mongoose, jsonwebtoken, bcrypt, zod, helmet, cors, express-rate-limit, socket.io, multer, web-push, node-cron, dotenv, pino. Dev: nodemon, jest, supertest.

**Frontend:** react, react-dom, react-router-dom, vite, tailwindcss, vite-plugin-pwa, dexie, i18next, react-i18next, leaflet, react-leaflet, socket.io-client. Dev: vitest, @testing-library/react.

Anything outside this list needs a one-line justification, per `AGENTS.md`. The Gemini call can use the official Google SDK or a plain HTTP request.

## 7. Tools and environment

- Node.js LTS, npm
- Git + GitHub (public repo with README for the prototype tier)
- Google Antigravity (AI coding agent), guided by `AGENTS.md`
- Postman or Thunder Client for API tests
- Chrome DevTools for PWA, offline and push testing
- Free tunnel (Cloudflare Tunnel or ngrok) only if testing on a phone over HTTPS

## 8. Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Backend port |
| `MONGODB_URI` | Atlas connection string |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Token signing |
| `CLIENT_URL` | Allowed CORS origin |
| `STT_PROVIDER`, `STT_API_URL`, `STT_API_KEY` | Whisper Flow settings |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini settings |
| `AI_MOCK_MODE` | `true` for keyless demo mode |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web Push |
| `VERIFY_TIMEOUT_MIN`, `DONOR_TIMEOUT_MIN` | Escalation timers |
| `STATE_HELPLINE` | Helpline shown on escalated requests |
| `ALERT_WAVE_SIZE`, `WAVE_RADIUS_KM`, `ALERT_COOLDOWN_MIN`, `WAVE_WAIT_MIN`, `ALERT_EXPIRY_MIN` | CR-001 wave matching, cooldown, and alert expiry safeguards |
| `MAX_ALERTS_PER_DONOR_24H`, `MAX_ALERT_REQUESTS_PER_PHONE_DAY`, `MAX_ALERT_REQUESTS_PER_IP_DAY` | CR-001 donor fatigue cap and daily request limits |
| `MOCK_MODE`, `MOCK_SCENARIO`, `MOCK_AUTO_RESPOND`, `MOCK_RESPONSE_DELAY_SEC`, `MOCK_WILLING_RATE`, `MOCK_SHARE_PHONE_RATE` | CR-001 mock donor alert & auto-responder settings |

`.env` is git-ignored. `.env.example` contains blank values only.

## 9. Not used, and why

| Technology | Reason |
|---|---|
| WhatsApp (Meta Cloud API, Wapio) | Account lock error, ban risk, cost. Web-only decision |
| n8n | Only needed for WhatsApp. Express handles orchestration |
| OpenAI APIs | Paid. Not allowed in Round 1 |
| TensorFlow | We use pretrained models. Nothing to train |
| Redis and BullMQ | Too much for the prototype. Planned for scale |
| Google Maps | Needs billing. OpenStreetMap is free |
| SMS and IVR | Paid. Listed as the production roadmap |

## 10. Known limitations

- Whisper Flow free-tier access and Odia accuracy are unverified
- Free-tier rate limits and no uptime guarantee
- Web push on iOS requires an installed PWA and is not guaranteed
- e-RaktKosh is mocked. Live access needs authorisation
