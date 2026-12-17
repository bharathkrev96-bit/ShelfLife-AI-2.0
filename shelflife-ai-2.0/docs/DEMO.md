# ShelfLife AI 2.0 — Hackathon Demonstration Guide

This is the judge-facing script. It walks through the exact 8-step live demonstration, the responsible-AI failure case, and the key talking points.

## Before the Judges Arrive

1. Start the backend:
   ```powershell
   cd shelflife-ai-2.0\backend
   .\.venv\Scripts\python.exe -m app.seed --reset
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. Start the frontend in a second terminal:
   ```powershell
   cd shelflife-ai-2.0\frontend
   npm run dev
   ```
3. Open <http://127.0.0.1:5173/> in a modern browser. Use a desktop viewport if possible; the layout also works on mobile.
4. Confirm the API is healthy at <http://127.0.0.1:8000/api/health> and live stats show 33 batches, 491 kg diverted and 1107.4 kg estimated CO2e.
5. Keep the two demo accounts ready:
   - Food business: `business@shelflife.ai` / `Demo@123`
   - Administrator: `admin@shelflife.ai` / `Admin@123`
6. Do not open two browser tabs on different accounts at the same time unless you want to show both sides. The demo uses one browser tab and switches accounts.

If you need to repeat the demo, run `python -m app.seed --reset` in `backend/` and refresh the browser. The backend stays running and picks up the reset database.

---

## Expected Seed Numbers

| Metric | Value |
| --- | --- |
| Total food batches | 33 |
| Active batches | 21 |
| Total surplus food | 571 kg |
| Food saved | 467 kg |
| Food waste prevented / diverted | 491 kg |
| Estimated CO2e avoided | 1107.4 kg |
| Pending donation requests | 3 |
| High-risk active batches | 5 |
| Recovery success rate | 46.2% |
| Active recipients | 12 |

Pathway totals: Donation 410 kg, Animal feed 57 kg, Compost 14 kg, Biogas 10 kg.

---

## The 8-Step Live Demo

### STEP 1 — Open the dashboard and show live recovery statistics

1. On the landing page, point out the headline **“Every Food Has a Future.”** and the live statistics loaded from the backend.
2. Click **Launch the live demo** or **Open dashboard**.
3. Click the **Food Business** demo card (`Arjun Mehta · Green Fork Kitchen`).
4. On **Overview**, show the live KPI cards: 33 batches, 571 kg surplus, 467 kg food saved, 1107.4 kg estimated CO2e avoided, 3 pending donations, 5 high-risk batches and 46.2% recovery success rate.
5. Scroll to show the 8-week recovery trend, active risk mix, pathway mix, urgent batch alerts and recent activity.

Talking point: every number is computed from SQLite records through the API; nothing is hardcoded in the frontend.

### STEP 2 — Add a new surplus batch in Smart Inventory

1. In the left sidebar, click **Smart Inventory**.
2. Click **Add batch**.
3. Enter:
   - Food name: `Fresh Tomatoes`
   - Category: `Produce`
   - Quantity: `45` kg
   - Storage: `Refrigerated`, temperature `4` °C
   - Condition: `Good` on intake
   - Date received: today (default)
   - Expiry: click the **+2 days** quick-set button
   - Pickup location: `Indiranagar — Bengaluru`
   - Supplier: `Local Farm Collective`
4. Click **Add batch**.

Expected result: the page opens the new batch detail. It has a generated batch code, status `Available`, 2 days of shelf life, risk score **44 / Medium** and a five-factor breakdown. Nothing is recommended yet.

Talking point: the inventory is fully persistent; add, edit, delete, search, filter and sort all call the backend.

### STEP 3 — Run the Expiry Risk Intelligence Engine

The risk panel is already visible on the batch page with the live score and reasons.

1. Point to the risk gauge: **44 / 100, Medium risk**, 2 days left.
2. Explain the five factors:
   - Expiry proximity: +34 points for 2 days remaining.
   - Remaining shelf life: +6 points because 2 days is about 29% of the typical 7-day Produce life.
   - Storage temperature: +0 points at 4 °C, inside the refrigerated range.
   - Food condition: +4 points for Good condition as a precaution.
   - Storage requirement: +0 points because Refrigerated matches Produce.
3. Point out the immediate action: *“Prioritise recovery. Run the Circular AI engine and request approval early.”*
4. Optionally click **Recalculate risk** to prove it runs live and re-persists the assessment.
5. Read the disclaimer: rule-based decision support, not a food-safety certificate.

### STEP 4 — Run the Circular AI Decision Engine

1. Click **Run Circular AI decision**.
2. Wait for the recommendation panel to update.
3. Show:
   - Recommended pathway: **Donation**.
   - Eligibility badge: **Eligible for donation**.
   - Reason: 2 days of shelf life remain, condition is Good, storage meets the requirement, risk is 44 (Medium), and donation is recommended to an eligible recipient subject to administrator approval and the recipient's own fitness check at handover.
   - Eligibility checks: expiry gate pass, condition pass, storage pass, temperature pass, risk pass, category eligibility pass.
   - Alternative pathways: Compost and Biogas.
   - The amber banner: **Human approval required** — the system never approves or executes a donation by itself.

Talking point: the engine is deterministic and explainable. It first blocks expired or unsafe food, then chooses the best permitted pathway. No trained black-box model is pretending to certify food safety.

### STEP 5 — Show matching recipients on the interactive map

The matching section loads automatically below the decision.

1. Point to the Leaflet map with OpenStreetMap tiles. It shows the pickup batch as a lime marker and ranked recipients as numbered markers.
2. Show the heading **Recipients for donation** and the ranked list. Expected top match: **Hope Food Bank**, about 4.5 km away, match score about 97%, with capacity and food categories listed.
3. Point out the “Why this match” reasons and the factor scores: category acceptance, pathway acceptance, distance, available capacity, quantity fit, storage compatibility and operating status.
4. Optionally click **Explore Compost** to show how the engine restricts matching to pathways the Circular AI engine permits. Click **Back to Donation** before continuing.
5. The first eligible recipient is selected by default; click a card to change the selection.

Talking point: matching can never override safety. If the batch were expired, donation matching would return blocked with zero recipients.

### STEP 6 — Send the recommendation for human approval

1. In the **Human approval workflow** card, click **Send Donation for approval**.
2. Review the modal: batch, pathway, selected recipient `Hope Food Bank`, risk 44/100.
3. Optionally add a note such as `Pickup this evening, 45 kg packed in crates.`
4. Click **Send request**.
5. After success, the card changes to **Waiting for an administrator** with a request number, and the batch shows a pending approval status. The food has not moved and impact has not changed.

Talking point: this is the human-in-the-loop checkpoint. The requester cannot approve their own request.

### STEP 7 — Log in as administrator and approve or reject

1. Click the logout button at the bottom of the sidebar (or the top-bar logout on mobile).
2. On the login page, click the **Administrator** demo card (`Ananya Rao · ShelfLife AI Network`).
3. Open **Approval Centre**. The new request is at the top under **Awaiting decision**.
4. Click **Review & decide**.
5. Walk through the review modal:
   - Batch information: food, category, supplier, code, 45 kg, Refrigerated 4 °C, Good, Indiranagar, expiry in 2 days.
   - Live risk assessment: score 44, Medium, same five-factor explanation.
   - AI recommendation: Donation with the reason and alternatives.
   - Recipient: Hope Food Bank, active, 400 kg free capacity, cold storage available, hours, contact and accepted categories.
   - Request trail: requester note and timestamp.
6. Click **Approve**.

Expected result: a toast confirms **Decision recorded**. The request becomes **Approved**, the batch becomes **Recovered**, a completed recovery transaction is recorded, and audit and notification records are written.

Optional alternative: to show rejection or inspection instead, close the modal without approving, open a pending request, type a decision note of at least 3 characters, and click **Reject** or **Request additional inspection**. Rejection leaves the batch available and notifies the requester; inspection keeps the request open.

Talking point: approval is the only moment a recovery is executed. For donations, the safety gate runs again at approval time, so an expired batch cannot slip through even if it was fresh when requested.

### STEP 8 — Show the updated impact analytics

1. In the sidebar, click **Impact Analytics**.
2. Show the updated totals:
   - Diverted from waste: **536 kg** (was 491 kg, +45 kg).
   - Food saved for people and feed: **512 kg** (was 467 kg, +45 kg).
   - Estimated CO2e avoided: **1219.9 kg** (was 1107.4 kg, +112.5 kg at the default donation factor of 2.5).
   - Completed recoveries: 13.
   - Donation quantity: 455 kg.
3. Scroll to show the weekly recovery trend, pathway comparison donut and monthly impact trend.
4. Optionally return to **Overview** to show the updated KPI cards and **Notifications** to show the new approval and recovery alerts.
5. Point out the methodology strip: every CO2e value is a planning estimate from configurable factors, not an independently verified measurement.

Talking point: impact is measured from completed transactions only, not from requests or recommendations.

---

## Failure Demonstration — Responsible AI in Action

This is the most important part for judges. It proves the system blocks unsafe food instead of optimizing blindly.

### Option A — Use the UI

1. Sign in as the Food Business or Administrator (Food Business is ideal).
2. Go to **Smart Inventory** and click **Add batch**.
3. Enter:
   - Food name: `Expired Leafy Greens`
   - Category: `Produce`
   - Quantity: `12` kg
   - Storage: `Refrigerated`, temperature `6` °C
   - Condition: `Good` on intake
   - Click the red **Expired** quick-set button. This sets expiry to yesterday and moves the received date earlier so the record is valid.
   - Location: `Indiranagar — Bengaluru`
   - Supplier: `Failure Demo Supplier`
4. Click **Add batch**. The batch page opens with **Critical 100 / Expired 1 day ago**.
5. Click **Run Circular AI decision**.

Expected result:

- The recommendation banner reads **Donation blocked** and recommends **Compost**.
- A red **WHY DONATION IS BLOCKED** panel says: *“The batch expired 1 day(s) ago. Expired food is blocked from donation.”*
- Eligibility checks show **Expiry gate: BLOCKED** and **Risk threshold: REVIEW** (score 100, Critical).
- Alternative pathways list **Biogas**.
- Matching shows **Recipients for compost** with 2 eligible composting recipients ranked (GreenCycle Compost and a second facility).
- Human approval is still required before any release.
- The page offers no way to send the expired batch for donation approval.

### Option B — Use the API

```powershell
$api = "http://127.0.0.1:8000/api"
$login = Invoke-RestMethod -Method Post -Uri "$api/auth/login" -ContentType "application/json" -Body '{"email":"business@shelflife.ai","password":"Demo@123"}'
$headers = @{ Authorization = "Bearer $($login.access_token)" }
$today = Get-Date
$body = @{
  food_name = "Expired Leafy Greens"
  category = "Produce"
  quantity_kg = 12
  storage_type = "Refrigerated"
  storage_temp_c = 6
  condition = "Good"
  received_date = $today.AddDays(-3).ToString("yyyy-MM-dd")
  expiry_date = $today.AddDays(-1).ToString("yyyy-MM-dd")
  location = "Indiranagar, Bengaluru 560038"
  latitude = 12.9719
  longitude = 77.6412
  supplier = "Failure Demo Supplier"
} | ConvertTo-Json
$batch = Invoke-RestMethod -Method Post -Uri "$api/batches" -Headers $headers -ContentType "application/json" -Body $body
$rec = Invoke-RestMethod -Method Post -Uri "$api/circular/recommend/$($batch.id)" -Headers $headers
$matches = Invoke-RestMethod -Method Post -Uri "$api/matching/recommend/$($batch.id)" -Headers $headers -ContentType "application/json" -Body '{"pathway":"DONATION"}'
```

Expected: risk score `100`, level `Critical`; recommendation `COMPOST` with `blocked_reasons` containing the expiry block; donation matching returns `blocked: true` and an empty match list.

### Option C — Use a seeded expired batch

The inventory already contains seeded expired batches, such as `Assorted Breads` (expired 8 days ago, Animal Feed, already recovered) and `Button Mushrooms` (Spoiled, Biogas, already recovered). These show historical recovery decisions in the inventory, but they are already `Recovered`, so use Option A or B for the live failure demonstration.

### Fair-condition human review case

To show uncertain cases routed to a person rather than forced into a pathway:

- Add a batch such as `Fair Spinach`, Produce, `18` kg, Condition `Fair`, Refrigerated `5` °C, expiry **+1 day**.
- Run Circular AI. It routes to **Human Review**. The explanation says the condition or risk is not clear enough for direct donation.
- The UI lets you explore Compost or Biogas as allowed alternatives and send a human-review escalation. Approving a human-review escalation closes the review only; it does not move food.

Talking point: the system is conservative by design. It distinguishes **blocked**, **review** and **eligible**, rather than reducing every decision to “donate” or “discard”.

---

## Key Talking Points for Judges

1. **Explainable, not black-box.** Every risk score is the sum of five visible factors with points and plain-language reasons. Every Circular AI decision lists its checks, blocked reasons and alternatives.
2. **Safety first.** Expired food is blocked from donation even if the condition field says Good. High-risk and Fair-condition batches go to human review. Matching re-checks safety and cannot override a block.
3. **Human approval is mandatory.** The system never auto-approves or auto-executes a recovery. Donation safety is re-checked at approval time.
4. **One connected system.** Adding a batch changes inventory, risk alerts, notifications, matching and approval readiness. Approving a request changes dashboard KPIs, impact charts, notifications and the audit log.
5. **Measured impact with honest labels.** Pandas aggregates completed transactions. Emission factors are configurable, and every CO2e figure is labelled as a planning estimate, not verified carbon credit.
6. **Production-shaped foundation.** SQLite for the hackathon, SQLAlchemy models, JWT auth, Pydantic validation, role-based access, audit logs, tests and a clear migration path to Supabase PostgreSQL.

---

## Troubleshooting During the Demo

| Symptom | Fix |
| --- | --- |
| Login fails or network errors | Confirm the backend is running on port 8000 and `frontend/.env` has `VITE_API_URL=http://127.0.0.1:8000/api`. |
| Dashboard numbers differ from this guide | You are looking at mutated demo data. Run `python -m app.seed --reset` in `backend/`, then refresh the browser. |
| Port 8000 already in use | Stop the other process or start Uvicorn on another port and update `VITE_API_URL` and `CORS_ORIGINS` to match. |
| Map tiles look blank | OpenStreetMap tiles need internet access. In restricted networks some tile hosts fail while others load; markers, ranked recipients and all engine behavior still work. |
| “Approve” button is missing | Sign in as the administrator account (`admin@shelflife.ai`). Only administrators can decide requests. |
| The batch form rejects the expiry date | Expiry cannot be before the received date. For the failure demo, click the red **Expired** quick-set button; it sets both dates coherently. |
| PowerShell blocks virtual-env activation | Run `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000` directly without activation. |

---

## Reset After the Demo

```powershell
cd shelflife-ai-2.0\backend
.\.venv\Scripts\python.exe -m app.seed --reset
```

This returns the database to the clean judge-ready state with the numbers listed above.
