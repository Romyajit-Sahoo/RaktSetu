# Manual Verification & Submission Checklist (`docs/manual-verification-checklist.md`)

Step-by-step human verification checklist for remaining manual items in `TASKS.md` (`T9.7`, `T9.8`, `T10.3`, `T10.4`, `T10.6`, and `T11.3`–`T11.8`).

---

## 1. Phase 9 Human Reviews (`T9.7`, `T9.8`)

### `T9.7` Native-speaker review of Odia and Hindi strings
- [ ] Review all 400 keys in [`frontend/src/i18n/or.json`](../frontend/src/i18n/or.json) with a native Odia speaker for natural emergency clarity (no literal/awkward machine translations, short sentences, clear medical/consent wording).
- [ ] Review all 400 keys in [`frontend/src/i18n/hi.json`](../frontend/src/i18n/hi.json) with a native Hindi speaker.
- [ ] Apply any copy refinements to `or.json` / `hi.json` and re-run `cd frontend && npm test && npm run build`.

### `T9.8` Usability test with 3–5 non-technical people (`UI_UX.md` §35)
- [ ] Ask 3–5 non-technical / first-time users (on a mobile viewport or real phone) to complete a request from `/` without guidance.
- [ ] Verify each reaches blood-bank results in **3 taps or fewer** after choosing method.
- [ ] Record any hesitation points (button clarity, audio instructions, location picker, confirmation screen) and apply top fixes.

---

## 2. Phase 10 Manual End-to-End & Device Checks (`T10.3`, `T10.4`, `T10.6`)

Start local servers in mock mode with seeded synthetic data:
```bash
# Terminal 1
cd backend && npm run seed && npm run dev

# Terminal 2
cd frontend && npm run dev
```

### `T10.3` Manual end-to-end journeys (4 roles + guest patient)
- [ ] **Patient (Guest):** Open `/` -> switch language (`ଓଡ଼ିଆ` / `हिन्दी` / `English`) -> tap `I need blood` -> test `Speak`, `Photo`, `Choose with buttons`, and `Helper mode` -> review `Is this correct?` (`A7`, verify amber `"Please check"` on low confidence) -> pick separate hospital & patient locations (`A8`) -> enter synthetic phone + tick unticked consent (`A9`) -> verify `Request sent` + long random tracking link (`A11`) -> inspect blood-bank list & OpenStreetMap (`A12`) -> open `/track/<token>` (`A14`).
- [ ] **Coordinator:** Log in at `/login` (`9000000101` / `SyntheticSeed#123`) -> confirm new request appears live via Socket.IO -> tap `Verify` -> open `Potential donors` (`tel:` link + `"Potential donor"` label) -> update status to `fulfilled` -> confirm patient `TrackPage` updates live.
- [ ] **Donor:** Register or log in at `/login` (`9000000001` / `SyntheticSeed#123`) -> confirm three separate unticked consents on registration -> view alert (blood group, component, general area only) -> tap `I'm willing` -> withdraw a consent -> confirm immediate exclusion and audit entry.
- [ ] **Blood Bank:** Log in at `/login` (`9000000102` / `SyntheticSeed#123`) -> update stock units -> confirm availability for an active request.
- [ ] **Admin:** Log in at `/login` (`9000000100` / `SyntheticSeed#123`) -> approve a pending staff/institution -> filter `AuditLog` by `action` / `actor` / `entityId`.

### `T10.4` Manual failure-path checks (`PRD.md` §10)
- [ ] **Offline submit (`S1`–`S3`):** Set DevTools Network -> `Offline`, submit a request, verify orange `"Not sent yet"` badge appears and `"Request sent"` does NOT appear; switch back to `Online` and verify auto-sync returns the tracking link.
- [ ] **AI unavailable (`S5`):** Trigger `502` / provider error on speech/slip and verify clear fallback message switches cleanly to button flow.
- [ ] **Escalation (`A15`):** Temporarily set `VERIFY_TIMEOUT_MIN=1` and `DONOR_TIMEOUT_MIN=1` in `.env`, wait >1 minute on an unverified/unanswered request, verify `escalation:triggered` on coordinator dashboard and helpline (`104`) + fallback banks on `/track/<token>`.
- [ ] **Rate limit / spam:** Submit >5 requests in 1 hour from the same IP/phone and verify `429 RATE_LIMITED`.

### `T10.6` Real phone over HTTPS (Cloudflare Tunnel or ngrok)
- [ ] Expose `http://localhost:5173` over HTTPS (`cloudflared tunnel --url http://localhost:5173` or `ngrok http 5173`).
- [ ] Test on a real phone: microphone permission & voice recording, browser GPS location capture, PWA install & offline reload, and Web Push notification prompt (note iOS PWA installation limitation if applicable).

---

## 3. Phase 11 Submission Assets (`T11.3`–`T11.8`)

- [ ] **`T11.3` Record demo video (max 3 minutes):** Follow [`docs/demo-script.md`](demo-script.md) (~2 min core journey + ~40s failure path, showing consent, language switch, audit log, offline `"Not sent yet"` badge, and GitHub repo URL at end).
- [ ] **`T11.4` Agent Card PDF:** Export 1-page `AgentCard_<TeamName>.pdf` using the official CodeRelay 5.0 template, matching deck claims.
- [ ] **`T11.5` Pitch Deck PDF (max 10 slides, < 10 MB):** Cover problem & last user, user journey, 6-pillar mapping, failure drill, architecture, and free-tier feasibility.
- [ ] **`T11.6` Public GitHub repo & secret scan:** Fill `<Team name>`, `<Members>`, and `<Choose a license>` in `README.md`, push to GitHub, verify `.env` is excluded and zero secrets exist in git history.
- [ ] **`T11.7` Rule re-check:** Verify exact filenames, slide limits, video duration, and submission fields against the official Unstop listing and event PDFs.
- [ ] **`T11.8` Final upload:** Submit repo URL, pitch deck, Agent Card PDF, and demo video and save submission confirmation.
