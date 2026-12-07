# CR-001: Automatic Donor Alert Flow

**Change request for the coding agent (Google Antigravity).**
Read `PROJECT_CONTEXT.md`, `PRD.md`, `AGENTS.md` and `ARCHITECTURE.md` first. This file **overrides** them wherever they conflict. Do not rewrite existing code that is not mentioned here. Reuse existing components, services and models.

---

## 1. The change in one paragraph

When the patient taps **"Find donors near me"**, the system **immediately and automatically notifies nearby registered, consenting, compatible donors**. No hospital approval is needed first. When a donor taps **"I'm willing"**, that confirmation **appears live on the patient's screen**. The green message *"Your request is with the hospital team. They will alert potential donors after checking it."* is **removed**.

## 2. Before and after

| Topic | Before | After (this CR) |
|---|---|---|
| Who triggers donor alerts | Hospital coordinator, after verifying | **The patient**, by tapping "Find donors near me" |
| Hospital verification | Gates donor alerts | **Does not gate alerts.** Coordinator reviews in parallel and can flag a request as fake |
| Message after tapping the button | "Your request is with the hospital team..." | **Removed.** Replaced by live alert status (section 4.1) |
| What the patient sees from donors | Only a count | Live list of donors who said **willing** (first name, distance) and a waiting count |
| Donor phone number | Coordinator only | Coordinator always. **Patient only if the donor opts in** when replying |
| Status `verified` | Required before `donor_search` | No longer required. Replaced by a parallel `reviewStatus` |

## 3. Honest trade-offs and the safeguards we are adding

Removing the hospital gate makes the flow faster, but a fake or careless request can now alert real donors directly. To keep the speed and limit the risk, **implement all of these safeguards**:

| Safeguard | Rule (configurable in one config file) |
|---|---|
| One broadcast per request | Max 1 alert wave per `ALERT_COOLDOWN_MIN` (default 10) per request |
| Waves, not blasts | Wave 1 alerts the nearest `ALERT_WAVE_SIZE` (default 10) matches. If none say willing within `WAVE_WAIT_MIN` (default 10), the patient can alert the next wave |
| Donor fatigue cap | A donor receives at most `MAX_ALERTS_PER_DONOR_24H` (default 3) alerts per 24 hours |
| Request limits | Max 3 donor-alert requests per phone number and per IP per day |
| Coordinator can flag | Coordinator taps "Flag as fake". The request is cancelled and donors get a "Request cancelled" notice |
| Donors stay in control | Donor can reply "Not available", ignore, or withdraw consent at any time |
| Minimum data in alerts | Blood group, component, general area, request reference. No patient name or hospital address |
| Clear labelling | Donor alert and coordinator view show "Not yet reviewed by the hospital" until reviewed |
| Honest copy | "Willing" means *willing to be contacted*. Final screening is done by qualified professionals |

**Production note:** a phone OTP check on the patient's number should be added before real-world use. It is out of scope for the prototype.

## 4. New user flow

### 4.1 Patient: Find donors screen

Keep the existing grey information card. **Delete** the green hospital-team box. After the tap, show live status.

**Before the tap**
```
+----------------------------------+
| ←   Find donors                  |
+----------------------------------+
|  We could not confirm blood at   |
|  nearby banks yet.               |
|  Registered consenting donors    |
|  nearby will be asked if they    |
|  can help. Final screening is    |
|  done by qualified professionals.|
|                                  |
|  [ ❤️ FIND DONORS NEAR ME ]      |
|  [ 🔎 SEARCH MORE BLOOD BANKS ]  |
|  [ 📞 TALK TO HOSPITAL TEAM ]    |
+----------------------------------+
```

**After the tap (live, updates through Socket.IO)**
```
+----------------------------------+
| ←   Donors near you         🔊   |
+----------------------------------+
|  🔔 Alert sent to 10 donors      |
|  Waiting for replies...          |
|                                  |
|  ✅ Willing to help (2)          |
|  +----------------------------+  |
|  | Anita D.  · 2.5 km          |  |
|  | [ 📞 CALL ]  (only if shared)|  |
|  +----------------------------+  |
|  | Rahul S.  · 4.1 km          |  |
|  | Will be contacted by hospital|  |
|  +----------------------------+  |
|                                  |
|  ⏳ Waiting: 7     ✖ Not available: 1 |
|                                  |
|  Willing means ready to be       |
|  contacted. Final screening is   |
|  done by qualified professionals.|
|                                  |
|  [ 🔔 ALERT MORE DONORS ] (after wait time) |
|  [ 🔎 SEARCH MORE BLOOD BANKS ]  |
|  [ 📞 TALK TO HOSPITAL TEAM ]    |
+----------------------------------+
```

Rules
- When a donor says willing: the new row slides in, a short sound plays, the 🔊 line reads "Anita is willing to help", and the progress step "Donor replied" turns green
- Patient sees **first name and initial plus distance only**. The Call button shows **only if that donor chose to share their phone**. Otherwise the row says "The hospital team will contact this donor"
- Waiting and Not available are **counts only**, no names
- "Alert more donors" is disabled until `WAVE_WAIT_MIN` has passed, with a countdown
- If no one is willing after the final wave: show the escalation screen (A15) with other banks and the helpline
- Never show "Blood arranged". Only authorised staff can set that

### 4.2 Donor: alert and reply

```
+----------------------------------+
| ❤️ Hello, Anita                  |
+----------------------------------+
|  🔔 New request near you         |
|  +----------------------------+  |
|  | 🩸 O+ red cells needed       |  |
|  | 📍 Near Bhubaneswar          |  |
|  | Ref: R-9F2                   |  |
|  | ⚠ Not yet reviewed by hospital|  |
|  |                              |  |
|  | ☐ Share my phone number with |  |
|  |   the patient's family       |  |
|  | [ ✅ I'M WILLING ]           |  |
|  | [ ✖ NOT AVAILABLE ]         |  |
|  +----------------------------+  |
+----------------------------------+
```

- Alert arrives by **Web Push** (if the donor allowed it) and as a live card on the dashboard (Socket.IO)
- The "share my phone" checkbox is **unticked by default**
- After "I'm willing": "Thank you. The patient's family or the hospital team may contact you. Final screening is done by qualified professionals."
- Alerts expire after `ALERT_EXPIRY_MIN` (default 60). Expired alerts show "This request has ended"
- If the request is cancelled or flagged: the card shows "Request cancelled"

### 4.3 Coordinator: parallel review (no longer a gate)

- New request shows a **"Not yet reviewed"** tag and a live **donor alert panel** (sent count, willing, not available, waiting)
- Buttons: **Mark reviewed**, **Flag as fake** (cancels the request and notifies donors), **Call donor**, **Update status**
- All actions are audited

## 5. Architecture (how it all fits together)

### 5.1 System architecture

```
 PATIENT BROWSER (React PWA)                      DONOR BROWSER (React PWA)
 - taps "Find donors near me"                     - receives Web Push + live card
 - listens on room request:<token>                - listens on room donor:<id>
        |  REST + Socket.IO                              |  REST + Socket.IO
        v                                                v
 +------------------------------------------------------------------+
 |                    Node.js + Express backend                     |
 |                                                                  |
 |  Routes -> Controllers -> Services -> Models                     |
 |                                                                  |
 |  donorAlert.service  <- NEW: orchestrates one alert wave         |
 |     |-> matching.service      (who is eligible to be alerted)    |
 |     |-> safeguards.service    (cooldown, caps, limits)           |
 |     |-> notification.service  (Web Push + socket + DB record)    |
 |     |-> audit.service                                            |
 |  donorResponse.service <- NEW: records replies, shares safe data |
 |  alertWave job (node-cron) <- NEW: wave timers and expiry        |
 +--------+-------------------------------+-------------------------+
          |                               |
          v                               v
   MongoDB Atlas                    Socket.IO rooms
   (2dsphere queries)       request:<token> | donor:<id> | hospital:<id>
```

### 5.2 Components added or changed

| Component | Status | Responsibility |
|---|---|---|
| `donorAlert.service` | **New** | Start a wave: check safeguards, match donors, create `DonorMatch` and `Notification` records, send alerts, write audit log, return counts |
| `donorResponse.service` | **New** | Save a donor's reply, apply the share-phone choice, build the **patient-safe** payload, emit events |
| `safeguards.service` | **New** | Cooldown, wave size, per-donor 24h cap, per-phone and per-IP daily limits |
| `alertWave` job | **New** | Expire old alerts, mark waves finished, unlock "alert more" after `WAVE_WAIT_MIN` |
| `matching.service` | Reuse | Compatibility, proximity, consent, deferral filter, availability. Add `radiusKm`, `limit`, `excludeDonorIds` options |
| `notification.service` | Reuse | Add the `donor:alert` socket emit alongside Web Push |
| Request controller | Extend | New endpoints (section 8) |
| Coordinator dashboard | Extend | Parallel review controls and donor alert panel |
| Patient Find-donors screen | **Change** | Remove hospital-team box, add live donor replies |

### 5.3 Sequence: patient taps, donor replies

```
Patient          Backend                       Donors            Coordinator
  |  tap "Find donors near me"  |                 |                  |
  |---POST /requests/:token/donor-alerts--------->|                  |
  |                 | safeguards.check            |                  |
  |                 | matching.find (wave 1)      |                  |
  |                 | save DonorMatch + Notification (status=notified)
  |                 | audit "donor_alert.sent"    |                  |
  |                 |--donor:alert (socket) + Web Push-->|           |
  |                 |--alerts:sent (socket)-------------------------->|
  |<-- 200 { alertedCount, wave, nextWaveAt } ----|                  |
  |                 |                             |                  |
  |                 |            Donor taps "I'm willing" (+ optional share phone)
  |                 |<--POST /donors/:id/response-|                  |
  |                 | save DonorMatch(status=willing, shareContact)  |
  |                 | audit "donor.responded"     |                  |
  |<-donor:response (patient-safe payload)--------|                  |
  |                 |--donor:response (full payload incl. phone)---->|
  | UI: new row, sound, progress step "Donor replied"                |
```

### 5.4 Data flow rules

1. **Database first.** Write to MongoDB, then emit sockets and push. Never the other way around
2. **Patient-safe payload** (to `request:<token>`): `{ displayName, distanceKm, response, phone? }` where `phone` is included **only if** `shareContact` is true. Counts for waiting and not available
3. **Full payload** (to `hospital:<id>`): includes phone and eligibility notes
4. Sockets never carry data the recipient's role is not allowed to see
5. On reconnect the client calls `GET /requests/:token/donor-responses` to rebuild state
6. Web Push is best effort. The dashboard card and the coordinator's call are the backup

### 5.5 Request status change

`submitted` → `bank_search` → `donor_search` (set when the patient taps the button) → `donor_responded` (first willing reply) → `hospital_coordination` → `medical_screening` → `fulfilled`

Side states: `escalated`, `cancelled` (patient cancel or coordinator flag), `closed`.

`awaiting_verification` and `verified` are **removed from the main path**. Use a separate field `reviewStatus`: `unreviewed` (default), `reviewed`, `flagged`. It never blocks any step.

### 5.6 Deployment for the demo

Everything runs locally (frontend `localhost:5173`, backend `localhost:5000`, Atlas M0). In **mock mode** (section 12) no real push or real donors are needed. A donor simulator replies automatically, so the whole flow can be seen on one laptop.

## 6. Data model changes

**BloodRequest** (add fields)
```
reviewStatus: 'unreviewed' | 'reviewed' | 'flagged'   // default 'unreviewed'
alertWaves: [{ wave: Number, sentAt: Date, radiusKm: Number, alertedCount: Number }]
lastAlertAt: Date
donorAlertsRequestedBy: { ip: String, phone: String }   // for limits, never logged to console
```

**DonorMatch** (add fields)
```
wave: Number
notifiedAt: Date
respondedAt: Date
expiresAt: Date
shareContact: Boolean        // donor opted in to show phone to the patient
```
`status`: `notified` | `willing` | `unavailable` | `expired` | `cancelled`

**Donor** (add field)
```
displayName: String          // first name + initial only, for example "Anita D."
isMock: Boolean              // true for seeded demo data
```

**Notification** (use existing). Add `channel`: `push` | `socket` | `mock`, and `status`: `sent` | `failed` | `skipped`.

**BloodBank / Inventory / Hospital**: add `isMock: Boolean`.

Indexes: compound index on `donormatches` (`requestId`, `donorId`) unique. Index on `notifications` (`donorId`, `createdAt`) for the 24-hour cap.

## 7. Matching rules for a wave

1. Compatible blood group for the requested component
2. Within `radiusKm` of the **hospital location** (default 10 km for wave 1, 25 km for wave 2, then 50 km). Use the patient location only as a tiebreaker. The two locations stay separate fields
3. Donor has recorded consent for contact, location use and notifications
4. Donor availability is `available`
5. Preliminary deferral filter passes (configurable minimum interval since last donation)
6. Donor is under the 24-hour alert cap
7. Donor was not already alerted for this request
8. Sort by distance. Take `ALERT_WAVE_SIZE`

This is a **preliminary filter only**. AI and the matcher never decide medical eligibility.

## 8. API changes

Base: `/api/v1`. Update `API_DOCUMENTATION.md` accordingly.

### POST `/requests/:trackingToken/donor-alerts` (guest with token)
Starts a wave. Checks safeguards.

Response `200`
```json
{
  "success": true,
  "data": { "wave": 1, "alertedCount": 4, "radiusKm": 10, "nextWaveAvailableAt": "2026-12-07T10:20:00Z", "expiresAt": "2026-12-07T11:10:00Z" }
}
```
Errors: `404` bad token, `409` request closed or cancelled, `429 ALERT_COOLDOWN` with `retryAfterSec`, `422 NO_MATCHING_DONORS` (return escalation hint).

### GET `/requests/:trackingToken/donor-responses` (guest with token)
Patient-safe view.
```json
{
  "success": true,
  "data": {
    "alertedCount": 4,
    "waitingCount": 2,
    "unavailableCount": 0,
    "willing": [
      { "displayName": "Anita D.", "distanceKm": 2.5, "phone": null, "respondedAt": "2026-12-07T10:12:00Z" }
    ],
    "nextWaveAvailableAt": "2026-12-07T10:20:00Z"
  }
}
```
`phone` is non-null only when `shareContact` is true.

### POST `/donors/:id/response` (donor)  (extend)
```json
{ "requestRef": "r_9f2", "response": "willing", "sharePhoneWithPatient": false }
```

### PATCH `/requests/:id/review` (coordinator)
```json
{ "reviewStatus": "reviewed" }
```
`flagged` cancels the request, expires pending alerts, notifies donors and writes the audit log.

### Dev only (only when `MOCK_MODE=true`)
- `POST /dev/mock/simulate-donor-response` body `{ "requestId": "...", "donorId": "...", "response": "willing", "sharePhone": true }`
- `POST /dev/mock/reset` re-seeds mock data

### Removed or changed
- `POST /requests/:id/verify` is no longer needed to unlock alerts. Keep it as "mark reviewed", or replace it with `PATCH /requests/:id/review`
- `GET /donors/matches/:requestId` (coordinator) stays unchanged

## 9. Socket events

| Event | Room | Payload |
|---|---|---|
| `donor:alert` | `donor:<id>` | `{ requestRef, bloodGroup, component, area, unreviewed: true, expiresAt }` |
| `alerts:sent` | `request:<token>`, `hospital:<id>` | `{ wave, alertedCount, nextWaveAvailableAt }` |
| `donor:response` | `request:<token>` | patient-safe: `{ displayName, distanceKm, response, phone? , counts }` |
| `donor:response` | `hospital:<id>` | full: adds `donorId`, `phone`, `shareContact` |
| `request:flagged` | `request:<token>`, `donor:<id>` | `{ requestRef }` |
| `alerts:expired` | `request:<token>`, `donor:<id>` | `{ requestRef }` |

## 10. Safeguard config

Put in one file (for example `backend/src/config/alerts.js`), overridable through env:

```js
module.exports = {
  ALERT_WAVE_SIZE: 10,
  WAVE_RADIUS_KM: [10, 25, 50],
  ALERT_COOLDOWN_MIN: 10,
  WAVE_WAIT_MIN: 10,
  ALERT_EXPIRY_MIN: 60,
  MAX_ALERTS_PER_DONOR_24H: 3,
  MAX_ALERT_REQUESTS_PER_PHONE_DAY: 3,
  MAX_ALERT_REQUESTS_PER_IP_DAY: 5,
  DEFERRAL_DAYS_DEFAULT: 90
};
```

## 11. Mock data (all synthetic)

Rules: every record has `"isMock": true`. Phone numbers are fake placeholders. Hospital names are used **only as map locations**. Coordinates are approximate and in GeoJSON order `[longitude, latitude]`. The seed script computes `lastUpdated` as *now minus* `updatedMinutesAgo`. Store these under `backend/src/seed/mock/` as separate JSON files and load them in `npm run seed`.

### 11.1 `hospitals.mock.json`
```json
[
  { "id": "h_aiims", "name": "AIIMS Bhubaneswar", "city": "Bhubaneswar", "location": { "type": "Point", "coordinates": [85.7746, 20.2318] }, "verified": true, "isMock": true },
  { "id": "h_capital", "name": "Capital Hospital Bhubaneswar", "city": "Bhubaneswar", "location": { "type": "Point", "coordinates": [85.8399, 20.2661] }, "verified": true, "isMock": true },
  { "id": "h_scb", "name": "SCB Medical College Cuttack", "city": "Cuttack", "location": { "type": "Point", "coordinates": [85.8330, 20.4690] }, "verified": true, "isMock": true }
]
```

### 11.2 `bloodbanks.mock.json`
```json
[
  { "id": "b_a", "name": "Demo Blood Bank A", "area": "Bhubaneswar Central", "phone": "0674-0000001", "location": { "type": "Point", "coordinates": [85.8250, 20.2700] }, "verified": true, "isMock": true },
  { "id": "b_b", "name": "Demo Blood Bank B", "area": "Patia", "phone": "0674-0000002", "location": { "type": "Point", "coordinates": [85.8200, 20.3550] }, "verified": true, "isMock": true },
  { "id": "b_c", "name": "Demo Blood Bank C", "area": "Cuttack", "phone": "0671-0000003", "location": { "type": "Point", "coordinates": [85.8800, 20.4600] }, "verified": true, "isMock": true },
  { "id": "b_d", "name": "Demo Blood Bank D", "area": "Khandagiri", "phone": "0674-0000004", "location": { "type": "Point", "coordinates": [85.7800, 20.2500] }, "verified": true, "isMock": true },
  { "id": "b_e", "name": "Demo Blood Bank E", "area": "Jatni", "phone": "0674-0000005", "location": { "type": "Point", "coordinates": [85.7000, 20.1600] }, "verified": true, "isMock": true },
  { "id": "b_f", "name": "Demo Blood Bank F", "area": "Chandrasekharpur", "phone": "0674-0000006", "location": { "type": "Point", "coordinates": [85.8100, 20.3200] }, "verified": true, "isMock": true }
]
```

### 11.3 `inventory.mock.json` (default scenario: `no_stock`)

This scenario makes the **donor flow appear**: no bank has fresh O+ PRBC.

```json
[
  { "bloodBankId": "b_a", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 0, "updatedMinutesAgo": 20, "isMock": true },
  { "bloodBankId": "b_a", "bloodGroup": "O-", "component": "prbc", "unitsAvailable": 1, "updatedMinutesAgo": 20, "isMock": true },
  { "bloodBankId": "b_a", "bloodGroup": "A+", "component": "prbc", "unitsAvailable": 5, "updatedMinutesAgo": 20, "isMock": true },
  { "bloodBankId": "b_a", "bloodGroup": "B+", "component": "prbc", "unitsAvailable": 3, "updatedMinutesAgo": 20, "isMock": true },

  { "bloodBankId": "b_b", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 2, "updatedMinutesAgo": 2880, "isMock": true },
  { "bloodBankId": "b_b", "bloodGroup": "A+", "component": "whole_blood", "unitsAvailable": 4, "updatedMinutesAgo": 2880, "isMock": true },

  { "bloodBankId": "b_c", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 6, "updatedMinutesAgo": 30, "isMock": true },
  { "bloodBankId": "b_c", "bloodGroup": "B-", "component": "plasma", "unitsAvailable": 2, "updatedMinutesAgo": 30, "isMock": true },

  { "bloodBankId": "b_d", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 0, "updatedMinutesAgo": 45, "isMock": true },
  { "bloodBankId": "b_d", "bloodGroup": "O+", "component": "platelets", "unitsAvailable": 4, "updatedMinutesAgo": 45, "isMock": true },

  { "bloodBankId": "b_e", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 3, "updatedMinutesAgo": 10080, "isMock": true },

  { "bloodBankId": "b_f", "bloodGroup": "O+", "component": "whole_blood", "unitsAvailable": 1, "updatedMinutesAgo": 60, "isMock": true },
  { "bloodBankId": "b_f", "bloodGroup": "AB+", "component": "prbc", "unitsAvailable": 2, "updatedMinutesAgo": 60, "isMock": true }
]
```

**Alternative scenario `stock_available`:** change `b_a` O+ PRBC to `unitsAvailable: 6` and `updatedMinutesAgo: 15`. Support `npm run seed -- --scenario=stock_available`.

**Expected search result for O+ PRBC, 2 units, hospital AIIMS Bhubaneswar, scenario `no_stock`:**

| Bank | Result badge | Why |
|---|---|---|
| Demo Blood Bank A | 🔴 none | 0 units |
| Demo Blood Bank D | 🔴 none | 0 units of PRBC |
| Demo Blood Bank B | 🟡 not recent | 2 units but updated 2 days ago |
| Demo Blood Bank E | 🟡 not recent | 3 units but updated 7 days ago |
| Demo Blood Bank C | 🟢 in stock but far | 6 units, fresh, but beyond the default radius (shows when widened) |
| Demo Blood Bank F | not shown | has whole blood only, not PRBC |

No fresh, nearby match, so **"Find donors near me" is offered**.

### 11.4 `donors.mock.json`

Test patient: **O+ PRBC at AIIMS Bhubaneswar**. Today is `2026-12-07`.

```json
[
  { "id": "d_01", "displayName": "Anita D.", "phone": "9000000001", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.7900, 20.2400] }, "lastDonationDate": "2026-06-15", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_02", "displayName": "Rahul S.", "phone": "9000000002", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.8100, 20.2500] }, "lastDonationDate": "2026-05-02", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_03", "displayName": "Priya M.", "phone": "9000000003", "bloodGroup": "O-", "location": { "type": "Point", "coordinates": [85.8200, 20.2700] }, "lastDonationDate": null, "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_04", "displayName": "Sanjay K.", "phone": "9000000004", "bloodGroup": "A+", "location": { "type": "Point", "coordinates": [85.8000, 20.2600] }, "lastDonationDate": "2026-04-10", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_05", "displayName": "Meera P.", "phone": "9000000005", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.8400, 20.3000] }, "lastDonationDate": "2026-11-20", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_06", "displayName": "Debasis R.", "phone": "9000000006", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.8800, 20.4600] }, "lastDonationDate": "2026-03-01", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_07", "displayName": "Lopamudra N.", "phone": "9000000007", "bloodGroup": "B+", "location": { "type": "Point", "coordinates": [85.7950, 20.2450] }, "lastDonationDate": "2026-02-14", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_08", "displayName": "Kiran J.", "phone": "9000000008", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.7850, 20.2350] }, "lastDonationDate": "2026-01-20", "availability": "available", "consents": { "contact": true, "location": false, "notifications": true }, "isMock": true },
  { "id": "d_09", "displayName": "Suman B.", "phone": "9000000009", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.8050, 20.2550] }, "lastDonationDate": "2026-02-02", "availability": "unavailable", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_10", "displayName": "Tapan S.", "phone": "9000000010", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.8300, 20.2900] }, "lastDonationDate": "2026-07-25", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true },
  { "id": "d_11", "displayName": "Ritu A.", "phone": "9000000011", "bloodGroup": "O+", "location": { "type": "Point", "coordinates": [85.7700, 20.2200] }, "lastDonationDate": "2026-08-30", "availability": "available", "consents": { "contact": true, "location": true, "notifications": false }, "isMock": true },
  { "id": "d_12", "displayName": "Bikash T.", "phone": "9000000012", "bloodGroup": "AB+", "location": { "type": "Point", "coordinates": [85.8150, 20.2800] }, "lastDonationDate": "2026-05-18", "availability": "available", "consents": { "contact": true, "location": true, "notifications": true }, "isMock": true }
]
```

**Expected matching for O+ PRBC at AIIMS Bhubaneswar (wave 1, 10 km):**

| Donor | Alerted? | Reason |
|---|---|---|
| d_01 Anita D. | ✅ Yes | O+, consent ok, eligible |
| d_02 Rahul S. | ✅ Yes | O+, consent ok, eligible |
| d_03 Priya M. | ✅ Yes | O- is compatible with O+ for PRBC |
| d_10 Tapan S. | ✅ Yes | O+, within range |
| d_04 Sanjay K. | ❌ | A+ not compatible for an O+ patient |
| d_05 Meera P. | ❌ | Donated 17 days ago (deferral filter) |
| d_06 Debasis R. | ❌ in wave 1 | About 25 km away. Appears in wave 3 (50 km) |
| d_07 Lopamudra N. | ❌ | B+ not compatible |
| d_08 Kiran J. | ❌ | Location consent is off |
| d_09 Suman B. | ❌ | Marked unavailable |
| d_11 Ritu A. | ❌ | Notification consent is off |
| d_12 Bikash T. | ❌ | AB+ not compatible |

Wave 1 should alert **4 donors**. If your radius rules differ slightly, adjust the expected table, not the rules.

### 11.5 `users.mock.json` (seed with bcrypt, development only)

```json
[
  { "role": "admin", "name": "Demo Admin", "phone": "9100000001", "password": "Demo@1234", "isMock": true },
  { "role": "coordinator", "name": "Demo Coordinator", "phone": "9100000002", "password": "Demo@1234", "hospitalId": "h_aiims", "isMock": true },
  { "role": "bloodbank", "name": "Demo Bank Staff", "phone": "9100000003", "password": "Demo@1234", "bloodBankId": "b_a", "isMock": true },
  { "role": "donor", "name": "Anita D.", "phone": "9000000001", "password": "Demo@1234", "donorId": "d_01", "isMock": true },
  { "role": "donor", "name": "Rahul S.", "phone": "9000000002", "password": "Demo@1234", "donorId": "d_02", "isMock": true }
]
```
These passwords exist only for local demos. Never use them outside development, and never commit real credentials.

### 11.6 `sampleRequest.mock.json`
```json
{
  "bloodGroup": "O+",
  "component": "prbc",
  "units": 2,
  "urgency": "critical",
  "hospital": { "hospitalId": "h_aiims", "name": "AIIMS Bhubaneswar" },
  "patientLocation": { "type": "Point", "coordinates": [85.8245, 20.2961] },
  "hospitalLocation": { "type": "Point", "coordinates": [85.7746, 20.2318] },
  "contactPhone": "9200000001",
  "language": "hi",
  "createdVia": "form",
  "isMock": true
}
```

## 12. Mock mode and the donor simulator

Goal: see the whole flow (tap, alerts, replies appearing live) on one laptop with no real push and no real donors.

**Environment variables** (add to `.env.example`, blank or default values)
```
MOCK_MODE=true
MOCK_SCENARIO=no_stock          # no_stock | stock_available
MOCK_AUTO_RESPOND=true          # donors reply automatically
MOCK_RESPONSE_DELAY_SEC=5-20    # random delay range
MOCK_WILLING_RATE=0.6           # share of mock donors who say willing
MOCK_SHARE_PHONE_RATE=0.5       # share of willing donors who opt in to share phone
```

**Behaviour in mock mode**
1. Web Push is skipped. The `Notification` record uses `channel: "mock"`, status `sent`
2. The `donor:alert` socket event is still emitted, so a logged-in donor tab shows the card
3. If `MOCK_AUTO_RESPOND=true`, each alerted mock donor replies after a random delay using the same `donorResponse.service` as real replies. No shortcut around the real code path
4. A small **Dev panel** (visible only when `MOCK_MODE=true`) on the patient and coordinator pages has: *Simulate donor reply*, *Reset mock data*, *Switch scenario*
5. Real users and real data are never touched. Only records with `isMock: true` are reset

**Demo script (about 1 minute)**
1. Seed with `no_stock`. Open the patient flow and create the sample request
2. Results show no confirmed nearby stock
3. Tap **Find donors near me**. The screen shows "Alert sent to 4 donors"
4. Within about 20 seconds, willing donors appear live. One shows a Call button (shared phone), one does not
5. In another tab, log in as `Anita D.` and show the alert card and reply
6. In the coordinator tab, show the unreviewed tag, donor panel, and "Flag as fake"

## 13. Docs to update (keep edits small)

| File | Update |
|---|---|
| `PROJECT_CONTEXT.md` | Sections 4 (decisions), 7 (patient journey step 9 to 11), 8, 9, 10 (state machine), 11 |
| `PRD.md` | P-10, D-03, H-03 (verify becomes review), section 7.1 status flow, 7.4 escalation |
| `ARCHITECTURE.md` | Section 4.2 and 4.3 and ADR-05, ADR-06. Add this CR's diagram |
| `API_DOCUMENTATION.md` | Sections 4, 6, 10 as in sections 8 and 9 above |
| `UI_UX.md` | A13 (Find donors), A14 (tracking, add willing donors), B2 (donor alert), C1 (coordinator) |
| `TECH_STACK.md` | New env variables |
| `TASKS.md` | Add the CR tasks below |
| `CHANGELOG.md` | Add entry for this change under `[Unreleased]` |

Record the decision in `ARCHITECTURE.md`: **ADR-10: Patient-triggered donor alerts with safeguards replace hospital-gated alerts, for speed. Hospital review runs in parallel and can flag fake requests.**

## 14. Tasks for this change (do in order, one at a time)

| ID | Task | Done when |
|---|---|---|
| CR1.1 | Add `config/alerts.js` and env variables | Values load from env with defaults |
| CR1.2 | Update models (section 6) and indexes | Seed runs. Unique index on `donormatches` works |
| CR1.3 | Create `safeguards.service` | Unit tests: cooldown, 24h cap, phone and IP limits |
| CR1.4 | Extend `matching.service` with `radiusKm`, `limit`, `excludeDonorIds` | Unit tests reproduce the expected table in 11.4 |
| CR1.5 | Create `donorAlert.service` and `POST /requests/:token/donor-alerts` | Returns counts. Writes `DonorMatch`, `Notification` and audit records |
| CR1.6 | Create `donorResponse.service`, extend `POST /donors/:id/response` and add `GET /requests/:token/donor-responses` | Patient payload contains no phone unless `shareContact` is true |
| CR1.7 | Socket events (section 9) with room checks | Patients never receive coordinator-only data |
| CR1.8 | `alertWave` job: expiry and "alert more" unlock | Expired alerts become `expired` and notify donors |
| CR1.9 | `PATCH /requests/:id/review` with Flag as fake | Flagging cancels request and notifies donors |
| CR1.10 | Update the status state machine (section 5.5) and remove the verify gate | Tests pass. No code path requires verification before alerts |
| CR1.11 | Seed mock data (section 11) with scenarios | `npm run seed` and `--scenario=stock_available` both work |
| CR1.12 | Mock mode: auto-responder, dev endpoints, Dev panel | Demo script (section 12) works end to end |
| CR1.13 | Frontend: update Find donors screen (section 4.1). **Delete the hospital-team box** | Box removed. Live replies appear without refresh |
| CR1.14 | Frontend: donor alert card with share-phone checkbox (section 4.2) | Choice is saved with the reply |
| CR1.15 | Frontend: coordinator panel and review controls (section 4.3) | Counts update live. Flag works |
| CR1.16 | i18n strings in `en`, `hi`, `or` for all new text | No hardcoded strings |
| CR1.17 | Tests and docs updates (section 13) | All tests pass. Docs and changelog updated |

## 15. Acceptance criteria

1. Tapping **Find donors near me** alerts matching donors automatically, with no hospital approval
2. The hospital-team message box is **gone** from the screen
3. A donor's "I'm willing" appears on the patient's screen within seconds, without refresh
4. The patient sees first name and initial plus distance only. Phone shows only when the donor opted in
5. Waiting and not-available donors appear as counts only
6. Safeguards work: cooldown, wave size, 24-hour cap, request limits
7. The coordinator sees the request as "Not yet reviewed" and can flag it. Flagging cancels alerts and informs donors
8. Mock mode shows the full flow on one laptop. Expected matching in section 11.4 passes
9. No real personal data in seeds, tests or logs. No secrets committed

## 16. Notes for the agent

- Do not rewrite unrelated code. Reuse `matching.service`, `notification.service`, the audit service and the existing socket setup
- Follow `AGENTS.md`. Handle errors, validate input, never hardcode keys
- The AI never selects donors or decides eligibility
- Do not display "Blood arranged" or "Fulfilled" unless authorised staff confirmed it
- Explain any architecture change you make in your reply and in `CHANGELOG.md`
