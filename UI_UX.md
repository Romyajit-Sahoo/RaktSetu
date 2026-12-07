# UI_UX.md

UI and UX design for RaktaSetu AI. Every module is described with a simple wireframe. The goal: **anyone, including someone who cannot read or type, can use it in an emergency.**

Read with `PROJECT_CONTEXT.md` and `PRD.md`.

---

## 1. Design principles

1. **One screen, one job.** One question or one action per screen
2. **Big and obvious.** One giant main button per screen
3. **Icons first, words second.** Every label has an icon
4. **Voice everywhere.** Every patient screen can be listened to with a 🔊 button
5. **No sign-up in an emergency.** Patients are guests
6. **Never guess.** AI shows what it understood. The user confirms
7. **Be honest.** Show "Not sent yet", "Reported stock" and "Confirm with the blood bank". Never claim more than we know
8. **Three taps to blood banks.** Home, speak or fill, confirm
9. **Light on data.** No heavy images, animations or large libraries
10. **Calm in a crisis.** Few colours, plenty of space, short sentences

## 2. Design tokens

### 2.1 Colours

| Use | Colour | Hex |
|---|---|---|
| Main action (blood) | Red | `#C62828` |
| Main action hover or pressed | Dark red | `#8E0000` |
| Background | White | `#FFFFFF` |
| Card background | Soft grey | `#F5F5F5` |
| Text | Near black | `#212121` |
| Secondary text | Dark grey | `#4A4A4A` |
| Success, stock available | Green | `#2E7D32` |
| Warning, low or old stock | Amber | `#F9A825` (use dark text on it) |
| Danger, no stock | Red badge | `#B71C1C` |
| Offline, not sent | Orange | `#EF6C00` |
| Info, links | Blue | `#1565C0` |

Rules: never use colour alone to carry meaning. Pair it with an icon and a word. Keep text contrast at 4.5:1 or better.

### 2.2 Typography

| Language | Font |
|---|---|
| Odia | Noto Sans Odia |
| Hindi | Noto Sans Devanagari |
| English | Inter |

| Element | Size |
|---|---|
| Body text | 18px minimum |
| Button label | 20px bold |
| Screen title | 26px bold |
| Small helper text | 16px minimum |

Line height 1.5. Short sentences. No jargon.

### 2.3 Size and spacing

- Buttons: **56px tall minimum**, full width on mobile, 12px rounded corners
- Touch targets: 48px minimum with 8px gap
- Screen padding: 16px. Card padding: 16px. Space between blocks: 16 to 24px
- Icons: 32px in buttons, 24px inline

### 2.4 Layout grid

- **Mobile first** (360px wide) for patients and donors
- Single column, content centred, max width 480px on larger screens
- Dashboards for staff use a desktop layout (sidebar plus content) and collapse to a single column on mobile

## 3. Reusable components

| Component | Description |
|---|---|
| `BigButton` | Full-width, 56px+, icon on the left, label, optional 🔊 |
| `MicButton` | Large round red button (96px) with pulse while recording |
| `OptionCard` | Large tappable card with icon and label (used for choices) |
| `InfoCard` | Value card, for example "🩸 O+" or "2 units" |
| `StockBadge` | 🟢 / 🟡 / 🔴 plus word and last updated time |
| `ProgressSteps` | 5 icon steps with done, current and waiting states |
| `AudioButton` | 🔊 plays the current screen instructions |
| `LanguageSwitcher` | ଓଡ଼ିଆ / हिन्दी / English, always visible in the header |
| `StatusPill` | Coloured pill with an icon and word |
| `OfflineBanner` | Orange bar at the top: "No internet. Your request is saved but NOT sent yet." |
| `ConfirmDialog` | Big Yes and No buttons, used before important actions |
| `EmptyState` | Icon and one short sentence |
| `ErrorState` | Icon, plain message, one retry button, "Get help" button |

## 4. Global screen frame (patient and donor)

```
+----------------------------------+
| 🩸 RaktaSetu     [ଓଡ଼ିଆ|हिन्दी|EN] |  <- header (language always visible)
+----------------------------------+
| (offline banner when needed)     |
+----------------------------------+
|                                  |
|          SCREEN CONTENT          |
|                                  |
+----------------------------------+
| [ 🔊 Listen ]        [ ❓ Help ] |  <- footer on every patient screen
+----------------------------------+
```

- 🔊 Listen reads the screen aloud
- ❓ Help opens "Call a person" with the helpline and hospital coordinator number
- A back arrow appears on every screen except Home

---

# PART A: PATIENT AND FAMILY (no login)

## 5. A1: Home

Purpose: start in one tap.

```
+----------------------------------+
| 🩸 RaktaSetu     [ଓଡ଼ିଆ|हिन्दी|EN] |
+----------------------------------+
|                                  |
|   Do you need blood?             |
|   (spoken automatically on tap)  |
|                                  |
|  +----------------------------+  |
|  |                            |  |
|  |     🩸  I NEED BLOOD       |  |
|  |      ମୋତେ ରକ୍ତ ଦରକାର        |  |
|  |                            |  |
|  +----------------------------+  |
|                                  |
|  [ 🔎 Find blood banks ]         |
|  [ 📍 Track my request ]         |
|  [ ❤️ Become a donor ]           |
|                                  |
+----------------------------------+
| [ 🔊 Listen ]        [ ❓ Help ] |
+----------------------------------+
```

Rules
- One giant red button is the hero. Other options are smaller and below
- Language chosen in the header applies to the entire app and is remembered
- First visit: a short audio line asks the user to pick a language, with large language buttons

## 6. A2: First-time language choice (only on first visit)

```
+----------------------------------+
|   Choose your language           |
|   🔊                             |
|  +----------------------------+  |
|  |          ଓଡ଼ିଆ              |  |
|  +----------------------------+  |
|  |          हिन्दी              |  |
|  +----------------------------+  |
|  |          English           |  |
|  +----------------------------+  |
+----------------------------------+
```

Each language is written in its own script. Tapping plays a short welcome clip in that language.

## 7. A3: Choose how to tell us

```
+----------------------------------+
| ←   How do you want to tell us?  |
+----------------------------------+
|  +----------------------------+  |
|  |  🎤  SPEAK                  |  |
|  |  Say what you need         |  |
|  +----------------------------+  |
|  +----------------------------+  |
|  |  📷  PHOTO OF DOCTOR'S SLIP |  |
|  |  We will read it for you   |  |
|  +----------------------------+  |
|  +----------------------------+  |
|  |  👆  CHOOSE WITH BUTTONS    |  |
|  |  Pick blood group, units   |  |
|  +----------------------------+  |
|  +----------------------------+  |
|  |  🤝  HELPER FILLS FOR ME    |  |
|  |  ASHA worker or relative   |  |
|  +----------------------------+  |
+----------------------------------+
| [ 🔊 Listen ]        [ ❓ Help ] |
+----------------------------------+
```

Four equal cards. Speak is first and slightly highlighted.

## 8. A4: Speak

```
+----------------------------------+
| ←   Tell us what blood you need  |
+----------------------------------+
|                                  |
|   Example: "O positive, 2 units, |
|   AIIMS Bhubaneswar"             |
|                                  |
|          +----------+            |
|          |    🎤    |            |
|          |  (96px)  |            |
|          +----------+            |
|       Press and speak            |
|                                  |
|   ~~~~ listening ~~~~            |
|                                  |
|  [ 👆 Use buttons instead ]      |
+----------------------------------+
```

States
- **Ready:** red mic, text "Press and speak"
- **Listening:** mic pulses, waveform, "Listening..." and a Stop button
- **Working:** spinner, "Understanding..." (max 10 seconds, then offer buttons)
- **Failed or unclear:** "We could not understand. Try again or use buttons" with two big buttons
- **No microphone permission:** icon and one sentence, "Use buttons instead" button

## 9. A5: One question at a time (when something is missing)

```
+----------------------------------+
| ←   Which blood group?     2 of 5|
+----------------------------------+
|  +--------+ +--------+           |
|  |  A+    | |  A-    |           |
|  +--------+ +--------+           |
|  +--------+ +--------+           |
|  |  B+    | |  B-    |           |
|  +--------+ +--------+           |
|  +--------+ +--------+           |
|  |  AB+   | |  AB-   |           |
|  +--------+ +--------+           |
|  +--------+ +--------+           |
|  |  O+    | |  O-    |           |
|  +--------+ +--------+           |
|                                  |
|  [ 🎤 Say it ]  [ I don't know ] |
+----------------------------------+
```

Question order: blood group, blood type needed (component), number of units, hospital, location.

**Component screen:** four OptionCards with icons and short explanations: Whole blood, Red cells (PRBC), Platelets, Plasma. Include "I don't know. Ask the doctor" which marks the field as unknown and flags it for the coordinator.

**Units screen:** large number buttons 1 to 6 and "More", plus a stepper (+ and −).

**Hospital screen:** search box with voice input, list of nearby hospitals as cards, or "Not listed".

"I don't know" is always allowed. The AI never forces an answer.

## 10. A6: Photo of doctor's slip

```
+----------------------------------+
| ←   Photo of the doctor's slip   |
+----------------------------------+
|   +-----------------------+      |
|   |   camera frame        |      |
|   |   (hold slip inside)  |      |
|   +-----------------------+      |
|          [ 📷 TAKE PHOTO ]       |
|          [ 🖼 Choose photo ]      |
|   Your photo is private.         |
+----------------------------------+
```

After the photo: "Reading your slip..." and then the **confirmation screen (A7)**. If the slip is unreadable: "We could not read it. Please speak or use buttons" with two big buttons. The photo is stored privately and shown only to the coordinator.

## 11. A7: Confirmation screen (mandatory)

This is the key safety screen. No request is created until the user taps Yes.

```
+----------------------------------+
| ←   Is this correct?        🔊   |
+----------------------------------+
|  +----------+  +----------+      |
|  | 🩸 BLOOD  |  | 🔢 UNITS  |      |
|  |   O+     |  |    2     |      |
|  |  [Change]|  |  [Change]|      |
|  +----------+  +----------+      |
|  +----------------------------+  |
|  | 🧪 TYPE: Red cells (PRBC)   |  |
|  |                  [Change]  |  |
|  +----------------------------+  |
|  +----------------------------+  |
|  | 🏥 AIIMS Bhubaneswar        |  |
|  |                  [Change]  |  |
|  +----------------------------+  |
|                                  |
|  [ ✅ YES, THIS IS CORRECT ]     |
|  [ ✏️ No, let me fix it ]        |
+----------------------------------+
```

Rules
- The page reads the details aloud when it opens
- Each card has a Change button. Tapping it opens the matching question screen
- Missing items show an amber card: "⚠ Not provided" with a Fill button, and Yes stays disabled until required items are filled or marked "I don't know"
- Low-confidence AI fields are highlighted amber with "Please check"

## 12. A8: Location

```
+----------------------------------+
| ←   Where are you?               |
+----------------------------------+
|  [ 📍 USE MY LOCATION ]          |
|  [ 🔢 ENTER PIN CODE ]           |
|  [ 🏙 CHOOSE DISTRICT ]          |
|  [ 🎤 SAY THE PLACE ]            |
|                                  |
|  We use location only to find    |
|  nearby blood banks.             |
+----------------------------------+
```

After capture, show a small map pin and "Is this right?" with Yes and Change. Hospital location and patient location are asked separately: "Where is the patient admitted?" and "Where are you now?"

## 13. A9: Phone number and consent

```
+----------------------------------+
| ←   Your phone number            |
+----------------------------------+
|  So the hospital can call you.   |
|  +----------------------------+  |
|  |  📞 ___ ___ ___ ___        |  |
|  +----------------------------+  |
|  [ 🎤 Say your number ]          |
|  ☐ I agree to be contacted       |
|     about this request           |
|  [ SEND REQUEST ]                |
+----------------------------------+
```

Large number pad. No password. The consent checkbox is separate and unticked by default. In helper mode, extra fields appear (see A10).

## 14. A10: Helper mode

```
+----------------------------------+
| ←   Helper mode                  |
+----------------------------------+
|  Who is helping?                 |
|  ( ) ASHA worker                 |
|  ( ) Volunteer                   |
|  ( ) Relative                    |
|  ( ) Hospital staff              |
|  Helper name:   [__________]     |
|  Helper phone:  [__________]     |
|  ☐ The patient or family agrees  |
|    to share these details        |
|  [ CONTINUE ]                    |
+----------------------------------+
```

Then the flow continues with the same screens. The system records who submitted and whether the patient agreed.

## 15. A11: Request sent and tracking link

```
+----------------------------------+
|       ✅ REQUEST SENT             |
|   Your request code:             |
|   +----------------------------+ |
|   |  K3JX-9...  (QR code)      | |
|   +----------------------------+ |
|   [ 📸 SAVE THIS SCREEN ]        |
|   [ 📋 COPY LINK ]               |
|   [ 🔎 SEE BLOOD BANKS ]         |
+----------------------------------+
```

The words "Request sent" appear **only after the server confirms**. If offline, see state S1.

## 16. A12: Blood bank results

```
+----------------------------------+
| ←   Blood banks near you    🔊   |
+----------------------------------+
|  [ List ]  [ Map ]               |
|  +----------------------------+  |
|  | 🏥 Blood Bank A             |  |
|  | 📍 3.2 km                   |  |
|  | 🟢 Stock: 4 units (O+ PRBC) |  |
|  | 🕒 Updated 20 minutes ago   |  |
|  | [ 📞 CALL ]  [ 🧭 DIRECTIONS ]|  |
|  +----------------------------+  |
|  | 🏥 Blood Bank B             |  |
|  | 📍 5.8 km                   |  |
|  | 🟡 Not updated for 2 days   |  |
|  | [ 📞 CALL ]  [ 🧭 DIRECTIONS ]|  |
|  +----------------------------+  |
|  ⚠ Reported stock. Please call   |
|    to confirm before you go.     |
|                                  |
|  [ ❤️ FIND DONORS NEAR ME ]      |
+----------------------------------+
```

Rules
- Sorted by distance. Badge colours: 🟢 enough and recent, 🟡 low or older, 🔴 none or outdated
- The warning line is always visible
- Map view uses OpenStreetMap pins, with the same cards in a bottom sheet
- The Find Donors button is always available, and is highlighted when no green result exists or the nearest bank is far

## 17. A13: Find donors (live wave alerts — CR-001)

```
Pre-tap:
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

After tap (live via Socket.IO):
+----------------------------------+
| ←   Donors near you         🔊   |
+----------------------------------+
|  🔔 Alert sent to 4 donors       |
|  Waiting for replies...          |
|  ✅ Willing to help (2)          |
|   - Anita D. · 2.5 km [📞 CALL]  | (Call only if shared)
|   - Rahul S. · 4.1 km            | (Hospital will contact)
|  ⏳ Waiting: 2   ✖ Not avail: 0  |
|  [ 🔔 ALERT MORE DONORS ]        | (disabled countdown until wave wait)
+----------------------------------+
```

- The hospital-team waiting box is removed. Tapping `Find donors near me` alerts consenting nearby donors immediately.
- Patient sees first name + initial and distance only (`Call` appears only when that donor opted in); waiting and unavailable appear as counts only.
- When a donor replies willing, the card updates live, plays a chime/announcement, and marks the `Donor replied` step green.

## 18. A14: Track my request

```
+----------------------------------+
| ←   Your request            🔊   |
+----------------------------------+
|   🩸 O+  ·  2 units  ·  AIIMS    |
|   Review: Not yet reviewed       |
|                                  |
|   ✅ 1. Request received         |
|   ✅ 2. Blood banks checked      |
|   ✅ 3. Donors alerted           |
|   ○  4. Donor replied            |
|   ○  5. Done                     |
|                                  |
|   ❤️ Willing to help (2)         |
|   - Anita D. · 2.5 km [📞 CALL]  |
|   Last updated: 10:30            |
|   [ 📞 CALL HOSPITAL TEAM ]      |
|   [ 🔎 SEE BLOOD BANKS AGAIN ]   |
+----------------------------------+
```

Rules
- Steps map to real backend statuses only
- "Done" and "Blood arranged" appear only after authorised staff confirm
- Updates arrive live. A "Refreshing..." line shows on reconnect
- Opened by tracking link, or by "Track my request" on Home (paste or scan the code)

## 19. A15: Escalation screen (failure path)

```
+----------------------------------+
|   ⚠ We need more help            |
|   We have not found blood yet.   |
|   The hospital team is working   |
|   on it.                         |
|   [ 📞 CALL HOSPITAL TEAM ]      |
|   [ 📞 STATE BLOOD HELPLINE ]    |
|   [ 🔎 OTHER BLOOD BANKS ]       |
+----------------------------------+
```

Appears when verification or donor response times out. Shows real helpline numbers from configuration.

## 20. System states for patients

| Code | State | Design |
|---|---|---|
| S1 | **Offline, draft saved** | Orange banner "No internet. Saved on your phone but NOT sent yet." Orange 🟠 badge "Not sent yet". Button: "Send when internet returns" (automatic). Never shows "Request sent" |
| S2 | **Syncing** | Banner "Sending..." with spinner |
| S3 | **Sync done** | Banner turns green "✅ Sent". Tracking link appears |
| S4 | **Slow network** | Text-only fallback, "Loading is slow. Please wait or call the hospital team." |
| S5 | **AI unavailable** | "Voice is not working now. Please use buttons." Opens buttons flow |
| S6 | **Error** | Icon, plain sentence, Retry and Get help buttons |
| S7 | **Empty results** | "No blood banks found nearby." Buttons: Find donors, Search wider, Call hospital team |
| S8 | **Permission denied** | One sentence and the alternative (PIN code, buttons) |

---

# PART B: DONOR

## 21. B1: Donor registration

Login is phone and password. Registration is a short multi-step flow.

```
Step 1 of 4: Your details
 name, phone, password (big fields)

Step 2 of 4: Blood group
 8 big buttons, "I don't know" (we will ask you to check)

Step 3 of 4: Where do you live? (approximate)
 [ 📍 Use my location ]  [ 🔢 PIN code ]

Step 4 of 4: Your choices (consent)
 +------------------------------------------+
 | ☐ You may contact me about blood needs   |
 | ☐ You may use my area to find requests   |
 |   near me                                |
 | ☐ Send me alerts on this phone           |
 | You can change these any time.           |
 +------------------------------------------+
 Last donation date: [ date picker ] [ Never donated ]
 [ FINISH ]
```

Each consent is separate, unticked by default, and explained in one sentence with audio.

## 22. B2: Donor dashboard

```
+----------------------------------+
| ❤️ Hello, Anita            [Menu] |
+----------------------------------+
|  Your blood group: 🩸 O+         |
|  Status: 🟢 I can help           |
|  [ Switch to "Not available" ]   |
|                                  |
|  🔔 New request near you         |
|  +----------------------------+  |
|  | 🩸 O+ red cells needed       |  |
|  | 📍 Near Bhubaneswar          |  |
|  | Ref: R-9F2                   |  |
|  | ⚠ Not yet reviewed by hospital|
|  | ☐ Share my phone number with |  |
|  |   the patient's family       |  |
|  | [ ✅ I'M WILLING ]           |  |
|  | [ ✖ NOT AVAILABLE ]         |  |
|  +----------------------------+  |
|                                  |
|  My choices (consent)  >         |
|  My history  >                   |
+----------------------------------+
```

- The alert shows only blood group, type, general area, reference, and `"Not yet reviewed by hospital"` badge when unreviewed.
- The `"Share my phone number with the patient's family"` checkbox is **unticked by default**.
- After tapping "I'm willing": `"Thank you. The patient's family or the hospital team may contact you. Final screening is done by qualified professionals."`
- Expired alerts show `"This request has ended"`; flagged/cancelled requests show `"Request cancelled"`.
- Consent screen lets the donor withdraw anything instantly

## 23. B3: Donor alert (push notification)

```
🩸 RaktaSetu
O+ blood needed near Cuttack.
Can you help? Tap to reply.
```

No names or hospital details in the push text.

---

# PART C: STAFF DASHBOARDS (desktop first)

Common layout:

```
+--------+-------------------------------------------+
| LOGO   |  Page title                  [lang] [user]|
| ------ |-------------------------------------------|
| Menu   |                                           |
|  Home  |              CONTENT                      |
|  ...   |                                           |
+--------+-------------------------------------------+
```

On mobile, the sidebar becomes a bottom bar. Staff screens can be denser but keep 16px minimum text and clear status pills.

## 24. C1: Hospital coordinator dashboard

**Main screen: live requests**

```
+--------+----------------------------------------------------+
| LOGO   | Requests                       🔔 live   [user ▾]  |
| ------ |----------------------------------------------------|
| Requests| Filters: [All] [Needs verification] [In progress]  |
| Donors  |                                                    |
| History | +------------------------------------------------+ |
|         | | 🔴 CRITICAL  O+ PRBC x2   AIIMS   10 min ago   | |
|         | | Review: ⚠ Not yet reviewed · Sent: 4 · Willing: 1| |
|         | | [ ✅ MARK REVIEWED ] [ 🚩 FLAG AS FAKE ] [ OPEN ] | |
|         | +------------------------------------------------+ |
|         | | 🟠 URGENT    B+ Platelets x1   Capital  35 min | |
|         | | Status: Donor search   2 donors willing        | |
|         | | [ OPEN ]                                       | |
|         | +------------------------------------------------+ |
+--------+----------------------------------------------------+
```

- New requests appear instantly (Socket.IO) with a sound, highlight, `"Not yet reviewed"` tag, and live Donor Alert Panel (sent, willing, waiting, unavailable)
- Sorted by urgency, then age. Overdue items show a red "Escalate" tag

**Request detail**

```
+----------------------------------------------------------+
| ← Request R-9F2          Review: Not yet reviewed        |
|----------------------------------------------------------|
| 🩸 O+  ·  PRBC  ·  2 units  ·  AIIMS Bhubaneswar         |
| Created via: Voice (Odia)   Helper: ASHA worker           |
| Contact: 9XXXXXXXXX   [ 📞 CALL ]                         |
| Slip photo: [ view ]                                      |
|----------------------------------------------------------|
| [ ✅ MARK REVIEWED ]   [ 🚩 FLAG AS FAKE ]                |
|----------------------------------------------------------|
| Donor Alert Panel: Sent 4 · Willing 1 · Wait 3 · No 0    |
| Blood bank results           | Potential donors           |
| Bank A 🟢 4 units  [call]    | Donor 1 · 2.5 km · ✅ willing|
| Bank B 🟡 old     [call]     |   [ 📞 CALL ]               |
|                              | Donor 2 · 4.1 km · notified |
|----------------------------------------------------------|
| Update status: [ ▾ Hospital coordination ] [ SAVE ]       |
| Timeline / audit: 10:01 submitted · 10:05 verified ...    |
+----------------------------------------------------------+
```

- Potential donors are labelled "Potential donor. Eligibility to be checked by professionals"
- Verify and Close ask for confirmation
- Every action appears in the timeline

## 25. C2: Blood bank dashboard

```
+--------+----------------------------------------------------+
| LOGO   | Stock                                 [user ▾]     |
| ------ |----------------------------------------------------|
| Stock  | Last updated: 10:00                                |
| Asked  |  Group | Whole | PRBC | Platelets | Plasma         |
|        |  O+    | [ 3 ] | [ 4 ]| [ 1 ]     | [ 0 ]          |
|        |  O-    | [ 1 ] | [ 0 ]| [ 0 ]     | [ 0 ]          |
|        |  ...                                               |
|        |  [ SAVE STOCK ]   ✔ saved at 10:12                 |
|        |----------------------------------------------------|
|        | Requests asking about your stock                   |
|        |  O+ PRBC x2  AIIMS   [ CONFIRM AVAILABLE ]         |
+--------+----------------------------------------------------+
```

A grid of number steppers. Save sets the "last updated" time on the server.

## 26. C3: Admin dashboard

```
+--------+----------------------------------------------------+
| LOGO   | Admin                                 [user ▾]     |
| ------ |----------------------------------------------------|
| Pending| Awaiting approval (3)                              |
| Users  |  City Hospital  (hospital)   [ APPROVE ] [ REJECT ]|
| Audit  |  Red Cross Bank (blood bank) [ APPROVE ] [ REJECT ]|
|        |----------------------------------------------------|
|        | Audit log   [actor ▾][action ▾][date ▾]            |
|        | 10:05 coordinator u_8  request.verified  R-9F2     |
|        | 10:07 system  escalation.triggered  R-9A1          |
+--------+----------------------------------------------------+
```

---

# PART D: CROSS-CUTTING

## 27. Navigation map

```
Home
 ├─ I need blood
 │    ├─ Language (first visit)
 │    ├─ Choose method: Speak | Photo | Buttons | Helper
 │    ├─ Questions (one at a time)
 │    ├─ Confirmation  (mandatory)
 │    ├─ Location
 │    ├─ Phone + consent
 │    ├─ Request sent + tracking link
 │    ├─ Blood bank results
 │    │    └─ Find donors
 │    └─ Tracking (live)  ── Escalation
 ├─ Find blood banks (no request)
 ├─ Track my request
 └─ Become a donor ── Donor dashboard
Staff login ── Coordinator | Blood bank | Admin
```

## 28. Audio and voice design

- Pre-recorded clips in Odia, Hindi and English for every fixed screen. Browser speech synthesis is the fallback
- Audio never autoplays loudly. A screen's audio plays on first open only if the user enabled sound, otherwise the 🔊 button is highlighted
- The confirmation screen always offers read-back
- Spoken numbers and blood groups are slow and clear ("O positive")
- Respect the phone's silent mode and volume

## 29. Microcopy (short, simple, translated)

| Key | English | Hindi | Odia |
|---|---|---|---|
| need_blood | I need blood | मुझे रक्त चाहिए | ମୋତେ ରକ୍ତ ଦରକାର |
| speak | Speak | बोलिए | କୁହନ୍ତୁ |
| confirm_yes | Yes, this is correct | हाँ, यह सही है | ହଁ, ଏହା ଠିକ୍ |
| not_sent | Not sent yet | अभी भेजा नहीं गया | ଏପର୍ଯ୍ୟନ୍ତ ପଠାଯାଇନାହିଁ |

> Final Odia and Hindi text must be reviewed by a native speaker before release. Keep every string in `i18n/*.json`.

Rules: sentences under 12 words, one idea per line, active voice, no medical jargon (say "red cells" with the term PRBC in brackets), never blame the user.

## 30. Accessibility checklist

- [ ] Body text 18px or larger, buttons 56px or taller
- [ ] Contrast 4.5:1 or better
- [ ] No information by colour alone
- [ ] 🔊 on every patient screen
- [ ] Every image has alt text. Every button has an accessible name
- [ ] Full keyboard use on staff dashboards
- [ ] Works with screen readers (labels, headings, focus order)
- [ ] Focus visible, no time-limited actions
- [ ] Zoom to 200% without breaking layout
- [ ] Reduced motion respected

## 31. Low-bandwidth and offline design

- First load under a small budget (target under 200 KB of JavaScript for the patient flow, to be measured)
- No hero images. Icons are inline SVG
- Lazy-load maps, charts and dashboards
- App shell and audio clips cached by the service worker
- Draft requests saved in IndexedDB with the orange "Not sent yet" state (S1)
- Staff dashboards load only after login so patients never download them

## 32. Responsive behaviour

| Width | Behaviour |
|---|---|
| Under 480px | Single column, full-width buttons. Primary design target |
| 480 to 768px | Centred column, max 480px |
| Over 768px (patients) | Same centred column with side whitespace |
| Over 768px (staff) | Sidebar and multi-column dashboards |

## 33. Motion

Minimal. Allowed: mic pulse while listening, a small spinner, a soft highlight on new live items. No page transitions or parallax. Respect "reduce motion".

## 34. Loading, empty and error patterns

| Situation | Pattern |
|---|---|
| Loading under 1 second | Nothing |
| Loading over 1 second | Spinner and one short line |
| Loading over 10 seconds | Offer an alternative ("Call hospital team") |
| Empty list | EmptyState with a next action |
| Error | ErrorState with retry and help |

## 35. UX success checks (usability test script)

Test with 3 to 5 people who are not technical, ideally one who prefers Odia or Hindi.

1. Can they find and press the main button without help?
2. Can they complete a request by voice in under 2 minutes?
3. Do they notice and correct a wrong value on the confirmation screen?
4. Do they understand the difference between "reported stock" and "confirmed"?
5. Can they find the tracking page again later?
6. Do they understand the offline "Not sent yet" state?

Record where people hesitate and fix those screens first.

## 36. Build notes for the coding agent

- Build the components in section 3 first and reuse them across all screens
- Keep layouts in `features/<role>/` and shared pieces in `components/`
- Every string uses i18n keys
- Never show "submitted", "sent" or "arranged" before the matching backend confirmation
- Follow `AGENTS.md` for code rules
