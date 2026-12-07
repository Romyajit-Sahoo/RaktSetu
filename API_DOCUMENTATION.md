# API_DOCUMENTATION.md

REST and Socket.IO contract for RaktaSetu AI. This is the planned contract. Update it whenever an endpoint changes.

**Base URL (local):** `http://localhost:5000/api/v1`

---

## 1. Conventions

### Authentication
- `Authorization: Bearer <accessToken>` for protected routes
- Guests (patients) use a **tracking token**, not a login
- Roles: `donor`, `coordinator`, `bloodbank`, `admin`

### Response format

Success:
```json
{ "success": true, "data": { } }
```

Error:
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Human readable message", "details": [] } }
```

### Error codes

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Input failed schema validation |
| 401 | `UNAUTHENTICATED` | Missing or invalid token |
| 403 | `FORBIDDEN` | Role not allowed |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Invalid state change |
| 422 | `AI_LOW_CONFIDENCE` | AI could not extract reliably, ask the user |
| 429 | `RATE_LIMITED` | Too many requests |
| 502 | `AI_PROVIDER_ERROR` | Speech or extraction provider failed |
| 500 | `INTERNAL_ERROR` | Unexpected error |

### Enums
- `bloodGroup`: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`
- `component`: `whole_blood`, `prbc`, `platelets`, `plasma`
- `urgency`: `critical`, `urgent`, `planned`
- `status`: `submitted`, `awaiting_verification`, `verified`, `bank_search`, `donor_search`, `donor_responded`, `hospital_coordination`, `medical_screening`, `fulfilled`, `escalated`, `cancelled`, `closed`
- `matchStatus`: `notified`, `willing`, `unavailable`
- `language`: `or`, `hi`, `en`

### Location format
GeoJSON Point with `[longitude, latitude]`:
```json
{ "type": "Point", "coordinates": [85.815, 20.296] }
```

---

## 2. Access matrix

| Endpoint group | Guest | Donor | Coordinator | Blood bank | Admin |
|---|---|---|---|---|---|
| Create request, view by token | Yes | Yes | Yes | Yes | Yes |
| Blood-bank search | Yes | Yes | Yes | Yes | Yes |
| AI endpoints | Yes | Yes | Yes | Yes | Yes |
| Donor register, respond, consent | | Yes | | | |
| Verify, status update, view matches | | | Yes | | |
| Update inventory | | | | Yes | |
| Approve institutions, audit logs | | | | | Yes |

---

## 3. Auth

### POST `/auth/register`
Creates a donor, or a staff user pending admin approval.

Request:
```json
{ "name": "Anita Das", "phone": "9XXXXXXXXX", "password": "********", "role": "donor" }
```
Response `201`:
```json
{ "success": true, "data": { "userId": "u_123", "role": "donor" } }
```

### POST `/auth/login`
```json
{ "phone": "9XXXXXXXXX", "password": "********" }
```
Response `200`:
```json
{ "success": true, "data": { "accessToken": "...", "refreshToken": "...", "role": "coordinator" } }
```

### POST `/auth/refresh`
```json
{ "refreshToken": "..." }
```
Response `200`: new `accessToken`.

---

## 4. Blood requests

### POST `/requests` (guest allowed, rate limited)
Called only **after the user confirms** on the confirmation screen.

Request:
```json
{
  "bloodGroup": "O+",
  "component": "prbc",
  "units": 2,
  "urgency": "critical",
  "hospital": { "hospitalId": "h_12", "name": "AIIMS Bhubaneswar" },
  "patientLocation": { "type": "Point", "coordinates": [86.42, 20.50] },
  "hospitalLocation": { "type": "Point", "coordinates": [85.77, 20.23] },
  "contactPhone": "9XXXXXXXXX",
  "language": "or",
  "createdVia": "voice",
  "submittedBy": { "type": "helper", "helperName": "ASHA worker", "patientAgreed": true }
}
```
`createdVia`: `voice`, `photo`, `form`, `helper`.

Response `201`:
```json
{
  "success": true,
  "data": {
    "requestId": "r_9f2",
    "trackingToken": "k3Jx9...long-random...",
    "status": "awaiting_verification",
    "bankResults": []
  }
}
```

### GET `/requests/:trackingToken`
Returns patient-safe view only (no donor phones).

Response `200`:
```json
{
  "success": true,
  "data": {
    "status": "donor_search",
    "steps": [
      { "key": "received", "done": true },
      { "key": "banks_searched", "done": true },
      { "key": "coordinator_notified", "done": true },
      { "key": "arrangement", "done": false },
      { "key": "completed", "done": false }
    ],
    "willingDonorCount": 2,
    "updatedAt": "2026-12-06T10:30:00Z"
  }
}
```

### POST `/requests/:id/verify` (coordinator)
Marks the request verified and unlocks donor alerts.

Response `200`: `{ "success": true, "data": { "status": "verified" } }`

### PATCH `/requests/:id/status` (coordinator)
```json
{ "status": "hospital_coordination", "note": "Called donor 1" }
```
Rules: transitions follow the state machine. `fulfilled` needs coordinator or blood-bank confirmation. Invalid transitions return `409`.

### POST `/requests/:id/cancel`
Allowed for coordinator or by tracking token holder.

### GET `/requests` (coordinator)
Query: `status`, `hospitalId`, `page`, `limit`. Returns requests for that hospital.

---

## 5. Blood banks and inventory

### GET `/bloodbanks/search` (public)
Query: `bloodGroup`, `component`, `units`, `lat`, `lng`, `radiusKm` (default 25)

Response `200`:
```json
{
  "success": true,
  "data": [
    {
      "bloodBankId": "b_7",
      "name": "Example Blood Bank",
      "distanceKm": 3.2,
      "phone": "0674-XXXXXXX",
      "reportedUnits": 4,
      "stockBadge": "green",
      "lastUpdated": "2026-12-06T09:40:00Z",
      "directions": { "lat": 20.296, "lng": 85.815 }
    }
  ]
}
```
`stockBadge`: `green` (enough and recent), `yellow` (low or older), `red` (none or outdated). The client always shows "confirm with the blood bank".

### PUT `/inventory` (blood bank)
```json
{ "bloodBankId": "b_7", "bloodGroup": "O+", "component": "prbc", "unitsAvailable": 4 }
```
`lastUpdated` is set by the server. Emits `inventory:updated`.

---

## 6. Donors

### POST `/donors/register` (donor)
```json
{
  "bloodGroup": "O+",
  "location": { "type": "Point", "coordinates": [85.82, 20.30] },
  "lastDonationDate": "2026-08-01",
  "consents": { "contact": true, "location": true, "notifications": true }
}
```
Consent records are created with timestamps. Missing consent means the donor is excluded from matching.

### PATCH `/donors/consent` (donor)
```json
{ "contact": false }
```
Withdrawal takes effect immediately.

### POST `/donors/:id/response` (donor)
```json
{ "requestRef": "r_9f2", "response": "willing" }
```
`response`: `willing`, `unavailable`. Emits `donor:responded` to the hospital room.

### POST `/donors/push-subscription` (donor)
Stores the Web Push subscription.

### GET `/donors/matches/:requestId` (coordinator)
Returns potential donors with phone numbers for tap-to-call. These are **potential** donors, not medically eligible donors.

```json
{
  "success": true,
  "data": [
    { "donorId": "d_44", "bloodGroup": "O+", "distanceKm": 2.5, "status": "willing", "phone": "9XXXXXXXXX" }
  ]
}
```

---

## 7. AI endpoints (guest allowed, rate limited)

### POST `/ai/transcribe`
`multipart/form-data`: `audio` (file), `language` (`or`, `hi`, `en`)

Response `200`:
```json
{ "success": true, "data": { "text": "...", "provider": "whisper-flow", "confidence": 0.86 } }
```
Falls back to the IndicConformer service for Odia when needed. Audio is deleted after processing.

### POST `/ai/extract`
```json
{ "text": "...", "language": "or", "context": { "alreadyKnown": { "bloodGroup": "O+" } } }
```
Response `200`:
```json
{
  "success": true,
  "data": {
    "fields": { "bloodGroup": "O+", "component": null, "units": null, "hospital": "AIIMS Bhubaneswar", "location": null },
    "missing": ["component", "units"],
    "nextQuestion": "component",
    "confidence": 0.82
  }
}
```
Low confidence returns `422 AI_LOW_CONFIDENCE`.

### POST `/ai/read-slip`
`multipart/form-data`: `image`. Returns the same `fields` shape. The user must confirm before any request is created.

---

## 8. Hospitals

### GET `/hospitals/search`
Query: `q`, `lat`, `lng`. Used to pick a hospital by name or nearby.

### GET `/hospitals/:id`
Basic public details.

---

## 9. Admin

### GET `/admin/pending`
Hospitals, blood banks and staff users awaiting approval.

### PATCH `/admin/approve/:id`
```json
{ "approved": true }
```

### GET `/admin/audit-logs`
Query: `entityId`, `actor`, `action`, `from`, `to`, `page`, `limit`.

```json
{
  "success": true,
  "data": [
    { "actor": "u_8", "role": "coordinator", "action": "request.verified", "entity": "bloodrequest", "entityId": "r_9f2", "timestamp": "2026-12-06T10:05:00Z" }
  ]
}
```

---

## 10. Socket.IO

**Connection:** `io(url, { auth: { token } })` for staff and donors. Patients use `auth: { trackingToken }`.

### Rooms
`hospital:<id>`, `bloodbank:<id>`, `donor:<id>`, `request:<token>`

### Server to client events

| Event | Room | Payload |
|---|---|---|
| `request:created` | `hospital:<id>` | `{ requestId, bloodGroup, component, units, urgency }` |
| `request:verified` | `request:<token>` | `{ status }` |
| `status:changed` | `request:<token>`, `hospital:<id>` | `{ requestId, status, updatedAt }` |
| `donor:responded` | `hospital:<id>` | `{ requestId, donorId, response }` |
| `donor:alert` | `donor:<id>` | `{ requestRef, bloodGroup, component, area }` |
| `inventory:updated` | `bloodbank:<id>` | `{ bloodBankId, bloodGroup, component, unitsAvailable }` |
| `escalation:triggered` | `hospital:<id>` | `{ requestId, reason }` |

### Rules
- Events are emitted **after** the database write succeeds
- The database is the source of truth. Clients re-fetch status on reconnect
- Donor alerts contain only blood group, component, general area and request reference

---

## 11. Rate limits (suggested defaults)

| Route group | Limit |
|---|---|
| `POST /requests` | 5 per hour per IP and phone |
| `/ai/*` | 20 per minute per IP |
| `/auth/login` | 10 per 15 minutes per IP |
| General | 100 per minute per IP |

---

## 12. Versioning and changes

- Prefix `/api/v1`. Breaking changes require `/v2`
- Every change to this contract is recorded in `CHANGELOG.md`
