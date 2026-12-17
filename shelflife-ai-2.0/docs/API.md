# ShelfLife AI 2.0 — API Reference

Base URL for local development: `http://127.0.0.1:8000/api`

Interactive documentation:

- Swagger UI: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>
- OpenAPI JSON: <http://127.0.0.1:8000/openapi.json>

All endpoints except `/api/health`, `/api/public/stats`, `/api/auth/register` and `/api/auth/login` require a bearer token:

```http
Authorization: Bearer <access_token>
```

Tokens are returned by login and registration. The default lifetime is 720 minutes.

---

## 1. Conventions

### Dates

Use `YYYY-MM-DD` for dates such as `received_date` and `expiry_date`. Backend timestamps are naive UTC ISO strings; the frontend appends `Z` when parsing.

### Error format

Validation errors use HTTP 422:

```json
{
  "detail": "quantity_kg: Input should be greater than 0"
}
```

Other errors:

```json
{ "detail": "A readable message explaining the problem." }
```

| Status | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Resource created |
| 401 | Missing, invalid or expired token |
| 403 | Authenticated but not allowed for this role or resource |
| 404 | Resource not found |
| 409 | State conflict, for example duplicate email or a batch already recovered |
| 422 | Validation error |

### Roles

| Role value | UI label | Capabilities |
| --- | --- | --- |
| `admin` | Administrator | All reads, inventory management, approve/reject/inspect requests, audit log |
| `business` | Food Business / Restaurant | Manage own batches, run engines, send approval requests, read dashboards/impact/notifications |
| `retailer` | Supermarket / Retailer | Same as business |
| `ngo` | NGO / Food Bank | Read-only network view; cannot mutate inventory, send approval requests or decide approvals |

### Allowed values

- **Categories:** `Produce`, `Bakery`, `Dairy`, `Meat & Seafood`, `Prepared Meals`, `Pantry`, `Frozen Foods`, `Beverages`
- **Storage types:** `Refrigerated`, `Frozen`, `Ambient`
- **Conditions:** `Excellent`, `Good`, `Fair`, `Poor`, `Spoiled`
- **Pathways:** `DONATION`, `COMPOST`, `BIOGAS`, `ANIMAL_FEED`, `HUMAN_REVIEW`
- **Batch statuses:** `Available`, `Recovered`
- **Approval statuses:** `Pending`, `Approved`, `Rejected`, `Inspection Requested`

---

## 2. Public and Health Endpoints

### `GET /api/health`

Service check. No token required.

```json
{ "status": "ok", "service": "ShelfLife AI 2.0 API" }
```

### `GET /api/public/stats`

Live platform statistics for the landing page. No token required. Values are calculated from the current database.

Returns fields such as:

- `batches_logged`, `active_batches`, `active_recipients`
- `food_saved_kg`, `food_diverted_kg`, `co2_avoided_kg`, `recovery_rate_percent`
- `impact`: `total_diverted_kg`, `co2_avoided_kg`, `donation_kg`, `animal_feed_kg`, `compost_kg`, `biogas_kg`, `food_saved_kg`, `recovery_events`, `donation_share_percent`, `co2_per_kg_diverted`
- `disclaimer`

---

## 3. Authentication

### `POST /api/auth/register`

Creates a partner account. Public roles are `business`, `retailer` and `ngo`; `admin` is rejected.

Request:

```json
{
  "full_name": "Test Partner",
  "organization_name": "Test Organization",
  "email": "partner@example.com",
  "password": "Passw0rd1",
  "role": "business"
}
```

Password rules: 8–128 characters, at least one letter and one number. `full_name` and `organization_name` are 2–120/160 characters. Email must be valid and unique.

Response `201`:

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "user": {
    "id": 5,
    "email": "partner@example.com",
    "full_name": "Test Partner",
    "organization_name": "Test Organization",
    "role": "business",
    "role_label": "Food Business",
    "is_active": true,
    "created_at": "2026-12-17T10:00:00"
  }
}
```

### `POST /api/auth/login`

Request:

```json
{
  "email": "business@shelflife.ai",
  "password": "Demo@123"
}
```

Response `200`: same shape as registration. Invalid credentials return `401`.

### `GET /api/auth/me`

Returns the signed-in user. Requires a token.

---

## 4. Dashboard

### `GET /api/dashboard/summary`

Returns all dashboard metrics, chart data, alerts, activity and system status for the signed-in user. Requires a token.

The response includes:

- `metrics`: `total_batches`, `active_batches`, `total_surplus_kg`, `food_saved_kg`, `waste_prevented_kg`, `co2_avoided_kg`, `pending_donations`, `high_risk_batches`, `recovery_success_rate`, `active_recipients`
- `recovery_trend`: 8 weekly rows with recovered kilograms and food saved
- `risk_distribution`: counts and kilograms by Low / Medium / High / Critical
- `pathway_distribution`: diverted kilograms and counts by pathway
- `urgent_batches`: active batches needing attention, with live risk
- `recent_activity`: recent audit/approval activity
- `system_status`: live backend/database state

All values are computed from database records. There are no frontend-hardcoded statistics.

---

## 5. Smart Inventory

### `GET /api/batches`

Lists food batches. Requires a token.

Query parameters:

| Parameter | Values | Default |
| --- | --- | --- |
| `search` | text matching food name, batch code, supplier or location | none |
| `category` | one allowed category | all |
| `risk_level` | `Low`, `Medium`, `High`, `Critical` | all |
| `status` | `Available`, `Recovered` | all |
| `sort` | `expiry_asc`, `expiry_desc`, `risk_desc`, `newest` | `expiry_asc` |

Each batch includes its live risk assessment, latest recommendation reference and latest approval reference.

### `POST /api/batches`

Creates a surplus batch. Allowed for `business`, `retailer` and `admin`. NGOs receive `403`.

Request:

```json
{
  "food_name": "Fresh Tomatoes",
  "category": "Produce",
  "quantity_kg": 45,
  "storage_type": "Refrigerated",
  "storage_temp_c": 4,
  "condition": "Good",
  "received_date": "2026-12-16",
  "expiry_date": "2026-12-19",
  "location": "Indiranagar, Bengaluru 560038",
  "latitude": 12.9719,
  "longitude": 77.6412,
  "supplier": "Local Farm Collective"
}
```

Validation rules:

- `quantity_kg`: greater than 0 and at most 100,000.
- `storage_temp_c`: between -40 and 60 °C.
- `expiry_date` cannot be before `received_date`.
- Latitude and longitude must both be provided or both omitted.
- `supplier`, `location` and `food_name`: at least 2 characters.

Response `201`: the batch with generated code such as `SL-CE78FC74`, initial status `Available`, live risk and `can_manage`.

> **Expired-batch demo:** to create an expired batch for the failure demo, set `received_date` earlier than `expiry_date`, and set `expiry_date` to yesterday or earlier. For example `received_date: 2026-12-14`, `expiry_date: 2026-12-16` when today is 2026-12-17. In the UI, the **Expired** quick-set button sets both dates safely.

### `GET /api/batches/{id}`

Returns one batch with live risk, latest recommendation, latest approval and permissions. Requires a token.

### `PUT /api/batches/{id}`

Updates an available batch. Allowed for the owning business/retailer or an administrator. Recomputes live risk. Rejects edits to recovered batches and rejects cross-organization edits.

Accepts a partial subset of the create fields.

### `DELETE /api/batches/{id}`

Deletes an available batch that has no approval history. Allowed for the owning business/retailer or an administrator. Returns `409` when approval history exists; recover or reject instead.

---

## 6. Expiry Risk Intelligence

### `POST /api/risk/evaluate/{id}`

Runs the explainable rule-based risk engine, updates the stored score and returns the assessment. Requires a token. No request body is needed.

Response shape:

```json
{
  "batch_id": 34,
  "score": 44.0,
  "level": "Medium",
  "remaining_days": 2,
  "expired": false,
  "storage_compliant": true,
  "immediate_action": "Prioritise recovery. Run the Circular AI engine and request approval early.",
  "factors": [
    {
      "key": "expiry_proximity",
      "label": "Expiry proximity",
      "points": 34.0,
      "max_points": 60.0,
      "impact": "high",
      "detail": "2 day(s) remain before the expiry date."
    }
  ],
  "disclaimer": "This rule-based assessment supports decisions. It is not a food-safety certificate or a trained machine-learning prediction. A qualified person must confirm fitness before any donation or recovery action."
}
```

Risk score bands: Low 0–24.9, Medium 25–49.9, High 50–74.9, Critical 75–100.

---

## 7. Circular AI Decision Engine

### `POST /api/circular/recommend/{id}`

Evaluates and persists the recovery decision for an available batch. Requires a token. No request body is needed. Returns `201` with the recommendation.

Response includes:

- `recommended_pathway`, `pathway_label`
- `eligibility_status` (`Eligible`, `Conditional`, `Blocked`), `eligibility_label`
- `risk_score`, `risk_level`, `risk`
- `reason`
- `donation_checks`: list of `{ name, state: pass|review|fail, detail }`
- `blocked_reasons`: list of strings explaining why donation is blocked
- `alternatives`: list of `{ pathway, label, note }`
- `human_approval_required`: true
- `human_approval_note`
- `factors`

Decision summary:

1. Expired, expires-today, Poor/Spoiled, storage-mismatched, temperature-deviated or risk-above-49.9 batches are blocked from donation.
2. Fair condition or high-risk unblocked cases route to `HUMAN_REVIEW`.
3. Eligible batches route to `DONATION` with alternative pathways listed.
4. Blocked organic material routes to `COMPOST` or `BIOGAS` with blocked reasons and donation checks retained for transparency.
5. `ANIMAL_FEED` is only recommended for unspoiled expired Bakery batches, conditional on local law, an approved operator and human approval.

No recommendation is auto-approved or executed.

---

## 8. Recipients and Matching

### `GET /api/recipients`

Lists recovery recipients and facilities. Requires a token.

Optional query parameters: `pathway` and `category`. Useful for browsing the directory; `POST /api/matching/recommend/{id}` performs safety-aware ranking for a specific batch.

Each recipient includes name, organization type, address, coordinates, accepted categories, accepted pathways, operating status, available capacity, cold-storage flag, operating hours and contact email.

### `POST /api/matching/recommend/{id}`

Ranks recipients for the batch. Requires a token.

Request body (optional):

```json
{
  "pathway": "DONATION",
  "limit": 6
}
```

- Omit `pathway` (or pass `null`) to match against the batch's recommended pathway.
- Pass an alternative pathway to explore it only if the Circular AI engine permits it for the batch.
- `limit`: 1–20, default 6.

Response includes:

- `evaluated_pathway` and label
- `blocked`: true when the requested pathway is not permitted
- `message`: explanation when blocked or when no match exists
- `matches`: ranked list with `match_score`, `distance_km`, `available_capacity_kg`, `accepted_categories`, `reasons` and weighted `factors` (category acceptance, pathway acceptance, distance, available capacity, quantity fit, storage compatibility, operating status)

Safety rule: matching re-checks donation eligibility. Requesting `DONATION` for expired food returns `blocked: true`, an empty match list and a message explaining that expired food is blocked from donation. Requesting a pathway not allowed for the category, such as animal feed for produce, is also blocked.

---

## 9. Human Approval Workflow

### `GET /api/approvals`

Lists approval requests visible to the signed-in user. Requires a token.

Query parameters:

- `status`: `pending`, `Approved`, `Rejected`, `all` (default `pending`)
- `search`: optional text filter

Response:

```json
{
  "items": [],
  "counts": {
    "awaiting_decision": 5,
    "approved": 12,
    "rejected": 1,
    "all": 18
  },
  "viewer_can_decide": false
}
```

Each item includes the batch summary, live risk, pathway, status, requester, recipient and `is_pending`.

### `POST /api/approvals`

Sends a recommendation for human approval. Allowed for `business`, `retailer` and `admin`. NGOs receive `403`.

Request:

```json
{
  "batch_id": 34,
  "recipient_id": 1,
  "pathway": "DONATION",
  "notes": "Pickup this evening."
}
```

- `batch_id` is required.
- `recipient_id` is required for a donation request and optional for other pathways; for `HUMAN_REVIEW` it is ignored or omitted.
- `pathway` is optional; the latest recommendation is used when omitted. If supplied, the backend validates that the pathway is permitted for the batch.
- `notes`: optional, maximum 1000 characters.

Response `201`: the created request with status `Pending`. It is never automatically approved.

### `GET /api/approvals/{id}`

Returns one approval request with batch details, live risk, latest recommendation, recipient details and requester trail. Requires a token.

### `POST /api/approvals/{id}/approve`

Administrator only. Optional body:

```json
{ "notes": "Inspected and cleared for pickup." }
```

Behavior:

- Re-runs the donation safety gate for donation requests. If the batch has expired or fails a check, approval is blocked with a `409` and a reason.
- For a normal recovery pathway, marks the batch `Recovered`, records a completed recovery transaction, updates impact analytics and writes audit and notification records.
- For a `HUMAN_REVIEW` escalation, closes the review only (`review_only: true`) without moving food or changing impact.
- A request that is not pending or already decided cannot be approved again.

### `POST /api/approvals/{id}/reject`

Administrator only. Body requires a note of at least 3 characters:

```json
{ "notes": "Batch condition could not be verified before pickup." }
```

Marks the request `Rejected`, leaves the batch available, writes the audit log and notifies the requester.

### `POST /api/approvals/{id}/inspect`

Administrator only. Body requires a note of at least 3 characters:

```json
{ "notes": "Please confirm cold-chain temperature log." }
```

Marks the request `Inspection Requested`; the request stays open. Writes the audit log and notifies the requester.

### `GET /api/approvals/audit`

Administrator only. Returns the audit log entries recording request creation, approval, rejection, inspection requests and recovery transactions.

---

## 10. Impact Analytics

### `GET /api/analytics/impact`

Returns Pandas-based environmental impact analytics computed from completed recovery transactions. Requires a token.

Response includes:

- `totals`: `total_diverted_kg`, `food_saved_kg`, `donation_kg`, `animal_feed_kg`, `compost_kg`, `biogas_kg`, `co2_avoided_kg`, `recovery_events`, `donation_share_percent`, `co2_per_kg_diverted`
- `pathway_comparison`: quantity, share, transaction count and estimated CO2e per pathway
- `weekly_trend`: last 8 weeks grouped by Monday week start, with kilograms by pathway and total diverted
- `monthly_trend`: last 6 months with total diverted and CO2e avoided
- `highlights`: largest pathway, best week and similar computed highlights
- `active_recipients`, `active_batches`
- `methodology`: factors, units, `is_estimate: true` flags and a disclaimer

Impact factors are configurable with the `IMPACT_FACTOR_*` environment variables. Values are planning estimates, not independently verified measurements.

---

## 11. Notification Centre

All notification endpoints require a token. Visible notifications depend on role and user.

### `GET /api/notifications`

Query parameters:

- `unread_only`: `true` to return only unread notifications
- `severity`: `critical`, `warning`, `success` or `info`

Response:

```json
{
  "items": [
    {
      "id": 1,
      "title": "High-risk batch: Fresh Tomatoes",
      "message": "Risk score 66 (High). Prioritise recovery.",
      "severity": "warning",
      "is_read": false,
      "batch_id": 2,
      "created_at": "2026-12-17T10:00:00"
    }
  ],
  "total": 31,
  "unread_count": 16
}
```

### `POST /api/notifications/{id}/read`

Marks one visible notification as read.

### `POST /api/notifications/read-all`

Marks all visible notifications as read and returns `{ "updated": <count> }`.

### `POST /api/notifications/demo-alert`

Creates a test notification for the signed-in user. Useful for verifying the notification bell and centre.

---

## 12. Quick API Walkthrough

PowerShell example for the core flow. Adjust dates to today.

```powershell
$api = "http://127.0.0.1:8000/api"

# 1. Sign in as the demo food business
$login = Invoke-RestMethod -Method Post -Uri "$api/auth/login" `
  -ContentType "application/json" `
  -Body '{"email":"business@shelflife.ai","password":"Demo@123"}'
$businessHeaders = @{ Authorization = "Bearer $($login.access_token)" }

# 2. Add a 45 kg Fresh Tomatoes batch expiring in 2 days
$today = Get-Date
$body = @{
  food_name = "Fresh Tomatoes"
  category = "Produce"
  quantity_kg = 45
  storage_type = "Refrigerated"
  storage_temp_c = 4
  condition = "Good"
  received_date = $today.AddDays(-1).ToString("yyyy-MM-dd")
  expiry_date = $today.AddDays(2).ToString("yyyy-MM-dd")
  location = "Indiranagar, Bengaluru 560038"
  latitude = 12.9719
  longitude = 77.6412
  supplier = "Local Farm Collective"
} | ConvertTo-Json
$batch = Invoke-RestMethod -Method Post -Uri "$api/batches" -Headers $businessHeaders -ContentType "application/json" -Body $body
$batchId = $batch.id

# 3. Run risk and Circular AI
$risk = Invoke-RestMethod -Method Post -Uri "$api/risk/evaluate/$batchId" -Headers $businessHeaders
$rec = Invoke-RestMethod -Method Post -Uri "$api/circular/recommend/$batchId" -Headers $businessHeaders

# 4. Match recipients and send for approval
$matches = Invoke-RestMethod -Method Post -Uri "$api/matching/recommend/$batchId" -Headers $businessHeaders -ContentType "application/json" -Body '{}'
$approvalBody = @{
  batch_id = $batchId
  recipient_id = $matches.matches[0].id
  pathway = "DONATION"
  notes = "Pickup this evening."
} | ConvertTo-Json
$request = Invoke-RestMethod -Method Post -Uri "$api/approvals" -Headers $businessHeaders -ContentType "application/json" -Body $approvalBody

# 5. Sign in as administrator and approve
$admin = Invoke-RestMethod -Method Post -Uri "$api/auth/login" `
  -ContentType "application/json" `
  -Body '{"email":"admin@shelflife.ai","password":"Admin@123"}'
$adminHeaders = @{ Authorization = "Bearer $($admin.access_token)" }
$decision = Invoke-RestMethod -Method Post -Uri "$api/approvals/$($request.id)/approve" -Headers $adminHeaders -ContentType "application/json" -Body '{}'

# 6. Check updated impact
$impact = Invoke-RestMethod -Method Get -Uri "$api/analytics/impact" -Headers $adminHeaders
$impact.totals
```

Expected values for the fresh tomatoes batch: risk `44` (`Medium`), donation eligible, 4 ranked recipients, top match Hope Food Bank with match score about `97`. After administrator approval, diverted kilograms increase by 45 kg and estimated CO2e avoided increases by 112.5 kg with the default donation factor of 2.5.
