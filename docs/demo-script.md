# Demo Video Script (Max 3 Minutes) — `T11.2`

Follows `PROJECT_CONTEXT.md` §21 and `PRD.md` §14: **~2 minutes** core journey + **~40 seconds** failure path + **closing** with GitHub link. Run locally with `AI_MOCK_MODE=true` and synthetic seeded data (`npm run seed`).

---

## Pre-Recording Setup
1. Two browser windows side-by-side (or mobile viewport 390×844 on left, desktop staff view on right):
   - **Window A (Patient / Donor):** mobile width (`http://localhost:5173`).
   - **Window B (Hospital Coordinator / Admin):** desktop width (`http://localhost:5173/login`).
2. Seed synthetic data (`cd backend && npm run seed`). Keep `VERIFY_TIMEOUT_MIN=10`, `DONOR_TIMEOUT_MIN=30`.

---

## Segment 1: Problem & Inclusive Access (0:00 – 0:25)
- **Screen:** Home page (`/`), first-time language selector (`A2`) + giant red `I need blood` button (`A1`).
- **Narration:** "In an emergency, rural families who speak Odia or Hindi cannot navigate complex English blood portals. RaktaSetu AI bridges that last mile in three taps."
- **Action:** Switch language between `ଓଡ଼ିଆ`, `हिन्दी`, and `English`, tap `🔊 Listen` in footer, then tap `I need blood`.

## Segment 2: Voice Request & Safety Confirmation (0:25 – 0:55)
- **Screen:** `Choose method` (`A3`) -> `Speak` (`A4`) -> `Confirmation` (`A7`).
- **Narration:** "The family speaks what they need. AI only understands and extracts — it never chooses a donor or makes medical decisions. Every request stops at a read-back confirmation screen."
- **Action:** Speak/enter `"O positive, 2 units, Synthetic Hospital Bhubaneswar Central"`, review extracted cards on `Is this correct?`, tap `Yes, this is correct`, pick separate hospital and patient locations (`A8`), enter phone + tick unticked consent box (`A9`), tap `Send request`.

## Segment 3: Blood-Bank-First Search & Tracking Link (0:55 – 1:20)
- **Screen:** `Request sent` (`A11`) -> `Blood banks near you` (`A12`, List + Map).
- **Narration:** "Only after the server confirms does the user see 'Request sent' and a long random tracking code. Nearby banks appear first with stock freshness and a reminder to call and confirm."
- **Action:** Tap `See blood banks`, show `StockBadge` (`green`/`yellow`/`red`) + OpenStreetMap view, then tap `Find donors near me` (`A13`) and open `/track/<token>`.

## Segment 4: Hospital Verification, Consenting Donor & Live Tracking (1:20 – 2:05)
- **Screen:** Window B (`CoordinatorDashboard`) + Window A (`DonorDashboard` & `TrackPage`).
- **Narration:** "To stop spam, donors are alerted only after a hospital coordinator verifies the request. Donors control three separate consents and see only blood group, component, and general area."
- **Action:**
  1. In Window B (Coordinator), see the new request appear live via Socket.IO and tap `Verify`.
  2. Switch to Donor tab (`B2`), show the minimal alert (`O+`, `PRBC`, general area), tap `I'm willing`.
  3. Show Window B `Potential donors` list with `tap-to-call` (`tel:`) and the *"Potential donor — eligibility checked by qualified professionals"* label, plus the live `Audit timeline`.
  4. Show Window A `TrackPage` updating live to `1 potential donor said they can help` without refreshing.

## Segment 5: Failure Path — Offline Draft & Auto-Sync + Escalation (2:05 – 2:45)
- **Screen:** Patient request submit in Chrome DevTools `Offline` mode (`S1` -> `S3`) + Admin Audit Log (`C3`).
- **Narration:** "Real emergencies happen on weak rural networks. When offline, RaktaSetu saves the draft in IndexedDB with an orange 'Not sent yet' badge — never falsely claiming it was sent. As soon as the network returns, it auto-syncs and returns the tracking link."
- **Action:**
  1. Toggle DevTools Network -> `Offline`, tap `Send request`. Show orange `🟠 Not sent yet` badge (`S1`).
  2. Toggle Network -> `Online`. Show automatic transition to `✅ Request sent` (`S3`) with tracking code.
  3. Briefly show `AdminDashboard` (`/admin`) Audit Log viewer and note automatic escalation (`A15` state helpline `104` + fallback banks) when timers expire.

## Segment 6: Closing (2:45 – 3:00)
- **Screen:** Slide / terminal showing GitHub repository URL (`AI_MOCK_MODE=true`, synthetic data only).
- **Narration:** "RaktaSetu AI runs completely on free tiers with mock mode support, strict consent controls, and full auditability. Code and setup instructions are on GitHub."
