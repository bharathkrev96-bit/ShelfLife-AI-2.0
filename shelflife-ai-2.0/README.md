# ShelfLife AI 2.0

### Intelligent Food Recovery & Circular Resource Optimization Platform

**Tagline:** Every Food Has a Future.

**Promise:** Predict expiry. Decide recovery. Connect recipients. Measure impact.

ShelfLife AI 2.0 is a full-stack hackathon application that helps food businesses, supermarkets, restaurants, NGOs, food banks and recovery facilities turn surplus food into the best possible next step. It combines an explainable expiry-risk engine, a transparent Circular AI decision engine, safety-aware recipient matching, a human approval workflow, live impact analytics and a notification centre.

The application is not a frontend mock-up. Every dashboard number, chart, map marker, recommendation, approval and notification is served by the FastAPI backend and persisted in SQLite.

> **Responsible AI note:** Expiry risk scores and recovery recommendations are transparent rule-based assessments. They are **not** food-safety certificates, not trained machine-learning predictions and not medical or legal advice. Expired or unsafe food is blocked from donation. No donation is ever approved or executed automatically. Every recovery pathway needs a human administrator decision.

---

## 1. What Is Included

| Area | What works |
| --- | --- |
| Landing page | Premium forest-green marketing page with live platform statistics from `/api/public/stats`, workflow explanation, benefits and CTAs. |
| Authentication | Register, login, logout, bearer-token sessions, role-based access and one-click demo accounts. |
| Dashboard | Eight live KPI cards, 8-week food recovery trend, expiry-risk distribution, recovery pathway mix, urgent batch alerts, recent activity and system status. |
| Smart Inventory | Full batch CRUD, search, category/risk/status filters, sorting, batch detail view, edit/delete permissions and validation. |
| Expiry Risk Engine | Transparent 0–100 score from five explainable factors: expiry proximity, remaining shelf life, storage temperature, food condition and storage requirement. |
| Circular AI Engine | Rule-based pathway decision: Donation, Compost, Biogas, Animal Feed or Human Review. Includes donation safety checks, blocked-reason explanations, alternatives and required human approval. |
| Recipient Matching | Haversine distance, hard eligibility filters and a weighted 7-factor match score, displayed with a Leaflet + OpenStreetMap map. Safety eligibility is re-checked and cannot be overridden. |
| Human Approval Workflow | Request queue, review modal with live risk, AI recommendation and recipient details, Approve / Reject / Request inspection actions, safety re-check at approval time and full audit log. |
| Impact Analytics | Pandas aggregations for diverted kilograms, food saved, pathway totals, CO2e estimates, weekly and monthly trends, recovery mix and configurable impact factors. |
| Notification Centre | Role-aware alerts with severity filters, unread state, mark-one-read and mark-all-read. |
| Seed data | 4 users, 12 recipients, 33 batches, 33 recommendations, 18 approvals, 12 completed transactions, 31 notifications and audit history. |
| Tests | 42 backend tests covering engines, matching, API integration, validation and the exact 8-step judge demo. |

---

## 2. Technology Stack

### Frontend

- React 18 + TypeScript
- Vite 6
- Tailwind CSS 3
- Framer Motion
- React Router 6
- Recharts
- Lucide React
- Leaflet + react-leaflet + OpenStreetMap tiles
- Bundled fonts: Manrope and DM Sans via `@fontsource-variable`

### Backend

- Python + FastAPI + Uvicorn
- Pydantic v2
- SQLAlchemy 2
- PyJWT and stdlib `hashlib.scrypt` for password hashing
- Pandas + NumPy for impact and risk aggregation
- SQLite for the hackathon MVP
- pytest + httpx for API tests

---

## 3. Project Structure

```text
shelflife-ai-2.0/
├── .env.example                  # backend + frontend environment example
├── .gitignore
├── README.md
├── docs/
│   ├── API.md                    # endpoint reference and examples
│   └── DEMO.md                   # judge script, failure demo, troubleshooting
├── backend/
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── shelflife.db              # created on first run (SQLite)
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, error handlers, router wiring
│   │   ├── config.py             # env-backed settings
│   │   ├── database.py           # engine, session, SQLite FK pragma
│   │   ├── seed.py               # deterministic demo seed (python -m app.seed)
│   │   ├── models/entities.py    # 8 database models
│   │   ├── schemas/__init__.py   # Pydantic request validation
│   │   ├── utils/security.py     # scrypt hashing + JWT
│   │   ├── services/
│   │   │   ├── rules.py          # category rules, thresholds, safety configuration
│   │   │   ├── expiry_engine.py  # explainable risk scoring
│   │   │   ├── circular_engine.py# donation gate + pathway decision tree
│   │   │   ├── matching_engine.py# distance, filters, weighted match score
│   │   │   ├── impact_engine.py  # Pandas weekly/monthly/pathway analytics
│   │   │   └── presenters.py     # API serializers
│   │   └── routes/
│   │       ├── auth.py, public.py, dashboard.py, inventory.py
│   │       ├── risk.py, circular_engine.py, recipients.py
│   │       └── approvals.py, analytics.py, notifications.py
│   └── tests/
│       ├── conftest.py
│       ├── test_engines.py
│       ├── test_matching.py
│       └── test_api.py
└── frontend/
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── .env.example
    ├── public/favicon.svg
    └── src/
        ├── App.tsx, main.tsx, index.css
        ├── components/           # shell, modals, charts, map, decision workbench
        ├── context/              # auth + toast providers
        ├── lib/                  # API client, types, formatting, demo accounts
        └── pages/                # landing, login, register, dashboard, inventory,
                                  # batch detail, circular engine, matching,
                                  # approvals, impact, notifications, 404
```

---

## 4. Quick Start on Windows 11

Tested with Python 3.14.6, Node.js 24.21.0 and npm 11.19.0 in PowerShell. Python 3.11+ and Node 20+ are recommended.

### 4.1 Backend (terminal 1)

```powershell
cd shelflife-ai-2.0
Copy-Item .env.example backend\.env
cd backend

py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt

# Optional: reset to clean judge-ready demo data
python -m app.seed --reset

uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks `Activate.ps1`, skip activation and run the virtual environment's Python directly:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seed --reset
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Backend URLs:

- API root: <http://127.0.0.1:8000/>
- Health check: <http://127.0.0.1:8000/api/health>
- Interactive Swagger docs: <http://127.0.0.1:8000/docs>
- ReDoc: <http://127.0.0.1:8000/redoc>

`AUTO_SEED=true` seeds an empty database automatically on first startup. Use `python -m app.seed --reset` whenever you want to restore the clean demo state.

### 4.2 Frontend (terminal 2)

```powershell
cd shelflife-ai-2.0\frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open <http://127.0.0.1:5173/>.

`frontend/.env` defaults to:

```env
VITE_API_URL=http://127.0.0.1:8000/api
```

### 4.3 Production build check

```powershell
cd shelflife-ai-2.0\frontend
npm run build
npm run preview
```

Preview runs at <http://127.0.0.1:4173/>. Vite prints a large-chunk warning because Recharts and Leaflet are bundled; the build succeeds.

---

## 5. Demo Accounts

These accounts are seeded by the backend and shown as one-click cards on the login page.

| Role | Name | Organization | Email | Password | Main ability |
| --- | --- | --- | --- | --- | --- |
| Administrator | Ananya Rao | ShelfLife AI Network | `admin@shelflife.ai` | `Admin@123` | Review and approve / reject / inspect requests, view audit log |
| Food Business / Restaurant | Arjun Mehta | Green Fork Kitchen | `business@shelflife.ai` | `Demo@123` | Manage own batches, run engines, send approval requests |
| Supermarket / Retailer | Meera Nair | FreshMart Retail | `retail@shelflife.ai` | `Demo@123` | Manage own batches, run engines, send approval requests |
| NGO / Food Bank | Kabir Sen | Hope Food Bank | `ngo@shelflife.ai` | `Demo@123` | Read-only exploration of inventory, matching, approvals and impact |

Public registration supports `business`, `retailer` and `ngo` roles only. The administrator role is not available through public registration for security.

Role permissions at a glance:

- `business` / `retailer`: create, edit and delete their own available batches; run risk, Circular AI and matching; send approval requests; view dashboard, impact and notifications.
- `ngo`: read-only view of the network; cannot create or modify batches, send approval requests, or approve decisions.
- `admin`: full inventory visibility and management, approval decisions, audit log access, all dashboards.

---

## 6. Seeded Demo Data

After a reset, the database contains:

- 4 demo users
- 12 recipients (food banks, NGOs, community kitchens, composting and biogas facilities across Bengaluru)
- 33 food batches across 8 categories, with a mix of shelf lives and conditions
- 33 stored recommendations
- 18 approval requests: 12 completed in history, 5 pending/inspection and 1 rejected
- 12 completed recovery transactions
- 31 role-aware notifications
- 102 audit log entries

Seeded impact totals (from `GET /api/public/stats`):

| Metric | Seeded value |
| --- | --- |
| Food batches logged | 33 |
| Active batches | 21 |
| Active recipients | 12 |
| Total diverted from waste | 491 kg |
| Food saved (donations + permitted animal feed) | 467 kg |
| Donation | 410 kg |
| Animal feed | 57 kg |
| Compost | 14 kg |
| Biogas | 10 kg |
| Estimated CO2e avoided | 1107.4 kg |
| Recovery success rate | 46.2% |
| Pending donation requests | 3 |
| High-risk active batches | 5 |

The same seeded records drive the dashboard, inventory, Circular AI queue, matching map, approvals, notifications and impact charts.

---

## 7. How the Decision Engines Work

### 7.1 Expiry Risk Intelligence Engine

`backend/app/services/expiry_engine.py` returns a score from 0 to 100 with five factor contributions:

1. **Expiry proximity** — days until expiry or days since expiry; expired food receives the maximum expiry penalty.
2. **Remaining shelf life** — remaining life compared with the typical shelf life for the food category.
3. **Storage temperature** — recorded temperature compared with the allowed range for the storage type.
4. **Food condition** — Excellent / Good / Fair / Poor / Spoiled.
5. **Storage requirement** — whether the storage type matches the category requirement.

Risk levels:

- Low: 0–24.9
- Medium: 25–49.9
- High: 50–74.9
- Critical: 75–100

Every response includes the factors, points, plain-language details, remaining days, storage compliance, an immediate recommended action and a disclaimer. It is rule-based decision support, not a food-safety certificate.

### 7.2 Circular AI Decision Engine

`backend/app/services/circular_engine.py` uses a deterministic decision tree:

1. Evaluate expiry, condition, risk, storage and temperature.
2. Run donation safety checks. Donation is blocked when any of these hold:
   - the batch is expired (`remaining_days < 0`);
   - it expires today;
   - condition is Poor or Spoiled;
   - storage type does not meet the category requirement;
   - storage temperature is far outside tolerance;
   - risk score is above 49.9 (High or Critical).
3. Fair condition or high-risk-but-not-blocked cases route to `HUMAN_REVIEW`.
4. Category rules determine allowed alternatives:
   - **Compost** is the preferred organic alternative for blocked or unsuitable produce, dairy, prepared meals, bakery and similar categories.
   - **Biogas** is an alternative for suitable organic material.
   - **Animal Feed** is only recommended for eligible unspoiled expired Bakery batches and is always conditional on local law, an approved operator and human approval.
5. The engine persists the recommendation and returns the pathway, risk score, reason, eligibility status, donation checks, blocked reasons, alternatives and human-approval note.

Human approval is required for every pathway. The engine never executes a recovery.

### 7.3 Safety-Aware Recipient Matching

`backend/app/services/matching_engine.py`:

- Re-runs pathway eligibility before matching, so matching cannot override an expiry, condition, storage or risk block.
- Filters recipients by operating status, pathway acceptance, category acceptance, quantity and storage compatibility.
- Computes Haversine distance from the batch pickup location.
- Produces an explainable 0–100 match score from seven weighted factors: category acceptance, pathway acceptance, distance, available capacity, quantity fit, storage compatibility and operating status.
- Defaults to the recommended pathway. An allowed alternative pathway can be explored from the UI or API, for example Compost or Biogas. Requesting a blocked pathway returns a blocked response with an explanation and no matches.

### 7.4 Human Approval Workflow

- A food business, retailer or administrator sends a recommendation for approval. The request is created as `Pending`. Nothing moves yet.
- An administrator opens the request in the Approval Centre and reviews the batch data, live risk assessment, AI recommendation, recipient details and requester trail.
- **Approve** re-runs the donation safety gate for donation requests. Approving a normal recovery pathway marks the batch `Recovered`, records a completed `RecoveryTransaction`, updates impact analytics and writes audit and notification records.
- Approving a `HUMAN_REVIEW` escalation closes the review only (`review_only`); it does not move food or change impact. The batch remains available for a new decision.
- **Reject** requires a note of at least 3 characters.
- **Request additional inspection** requires a note of at least 3 characters and keeps the request open as `Inspection Requested`.
- Every action is stored in the audit log. Only administrators can approve, reject or inspect.

> **MVP simplification:** approving a normal recovery pathway immediately records the resulting completed transaction. This keeps the live demo end-to-end in one session. A production deployment would typically add a separate dispatch and handover confirmation step.

### 7.5 Impact Analytics

`backend/app/services/impact_engine.py` uses Pandas to aggregate completed `RecoveryTransaction` records into:

- total diverted kilograms and food saved;
- quantities by pathway and recovery mix;
- estimated CO2e avoided per pathway;
- 8-week weekly trends and 6-month monthly trends;
- highlights, active recipient counts and active batch counts.

Impact factors are configurable and clearly labelled as planning estimates, not verified measurements:

| Variable | Default | Meaning |
| --- | --- | --- |
| `IMPACT_FACTOR_DONATION` | `2.5` | kg CO2e avoided per kg donated |
| `IMPACT_FACTOR_ANIMAL_FEED` | `1.2` | kg CO2e avoided per kg of permitted animal feed |
| `IMPACT_FACTOR_COMPOST` | `0.5` | kg CO2e avoided per kg composted |
| `IMPACT_FACTOR_BIOGAS` | `0.7` | kg CO2e avoided per kg processed through biogas |

The API returns the factors and a disclaimer. Do not present these figures as audited carbon credits.

---

## 8. Main User Flow

1. Open the landing page and select **Open dashboard** or **Launch the live demo**.
2. Sign in with a demo account card or credentials.
3. Review live metrics on the dashboard.
4. Go to **Smart Inventory**, add a batch, or open an existing batch.
5. On the batch page, view the expiry risk score and factor breakdown.
6. Click **Run Circular AI decision** to generate and persist a recommendation.
7. Review the interactive recipient map and ranked matches, then select a recipient.
8. Click **Send ... for approval**. The request becomes pending; nothing is auto-approved.
9. Sign in as the administrator, open **Approval Centre**, review the request and approve, reject or request inspection.
10. Return to **Overview** or **Impact Analytics** to see updated metrics, charts and notifications.

The full judge walkthrough, including exact expected numbers and the failure demonstration, is in [`docs/DEMO.md`](docs/DEMO.md).

---

## 9. API Documentation

Base URL: `http://127.0.0.1:8000/api`

Interactive documentation is available at `/docs` and `/redoc` when the backend is running. A readable endpoint reference with payloads, roles and examples is in [`docs/API.md`](docs/API.md).

Key endpoints:

```text
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me

GET    /api/dashboard/summary

GET    /api/batches
POST   /api/batches
GET    /api/batches/{id}
PUT    /api/batches/{id}
DELETE /api/batches/{id}

POST   /api/risk/evaluate/{id}
POST   /api/circular/recommend/{id}

GET    /api/recipients
POST   /api/matching/recommend/{id}

GET    /api/approvals
POST   /api/approvals
GET    /api/approvals/{id}
POST   /api/approvals/{id}/approve
POST   /api/approvals/{id}/reject
POST   /api/approvals/{id}/inspect
GET    /api/approvals/audit

GET    /api/analytics/impact

GET    /api/notifications
POST   /api/notifications/{id}/read
POST   /api/notifications/read-all
POST   /api/notifications/demo-alert
```

Protected routes use `Authorization: Bearer <token>`. Validation errors return HTTP 422 with a readable `detail` string. Role violations return 403. Missing resources return 404. Unauthenticated requests return 401.

---

## 10. Environment Variables

Copy `.env.example` to `backend/.env`. The backend loads `backend/.env` on startup without overriding variables already set in the shell.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./shelflife.db` | SQLAlchemy database URL. Relative SQLite paths resolve from the folder where Uvicorn starts. |
| `JWT_SECRET` | dev fallback | Signing key for bearer tokens. Change before any real deployment. |
| `ACCESS_TOKEN_MINUTES` | `720` | Token lifetime in minutes. |
| `AUTO_SEED` | `true` | Seed demo data automatically when the database has no users. |
| `CORS_ORIGINS` | local Vite origins | Comma-separated allowed browser origins. |
| `IMPACT_FACTOR_DONATION` | `2.5` | Donation CO2e planning factor. |
| `IMPACT_FACTOR_ANIMAL_FEED` | `1.2` | Animal feed CO2e planning factor. |
| `IMPACT_FACTOR_COMPOST` | `0.5` | Compost CO2e planning factor. |
| `IMPACT_FACTOR_BIOGAS` | `0.7` | Biogas CO2e planning factor. |

Frontend variable:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | Base URL the React app uses for API calls. |

---

## 11. Tests and Verification

### Backend tests

```powershell
cd shelflife-ai-2.0\backend
.\.venv\Scripts\python.exe -m pytest
```

Result on this machine:

```text
42 passed in ~14s
```

Test coverage includes:

- expired food donation blocking and human review routing;
- high-risk batch identification and risk factor explanations;
- donation eligibility checks, category rules and alternative pathways;
- animal feed restrictions;
- recipient matching filters, safety re-check, distances and weighted scores;
- approval workflow: create, approve, reject, inspect, re-check at approval time and audit log;
- impact calculations, configurable factors and aggregated trends;
- invalid input handling and role permissions;
- the exact 8-step judge demo scenario;
- expired-food failure demonstration APIs.

### Frontend build

```powershell
cd shelflife-ai-2.0\frontend
npm run build
```

Result on this machine: TypeScript check passed and Vite production build succeeded in ~12s. Vite reports a non-blocking warning that the main JS chunk is larger than 500 kB because of charting and map dependencies.

### Live browser verification performed

- Landing page rendered with live `/api/public/stats` data.
- Demo business login, dashboard, inventory, Circular AI page, matching page with 12 Leaflet markers, approvals, impact analytics and notifications pages loaded.
- Added a 45 kg `Fresh Tomatoes` batch through the UI, ran Circular AI (Donation, eligible), confirmed ranked recipients, sent request #19 for approval, logged in as administrator and approved it.
- Impact totals updated from 491 kg to 536 kg diverted and from 1107.4 kg to 1219.9 kg estimated CO2e.
- Created an expired batch, ran Circular AI in the UI, verified donation was blocked, Compost was recommended, alternatives were shown and 2 compost recipients were ranked.
- Verified mark-all-read notifications and the mobile 390 px layout (no horizontal overflow; mobile navigation drawer present).
- Reset the database to clean seeded demo data after verification.

Some OpenStreetMap tile hosts intermittently failed DNS resolution in the test environment while other tile requests succeeded; the map, markers and recipient list remain functional, and tiles retry normally in a browser with normal internet access.

---

## 12. Migration Path to Supabase

The app is structured for a low-friction move from SQLite to Supabase PostgreSQL:

1. Create a Supabase project and copy the pooled PostgreSQL connection URL.
2. Install a PostgreSQL driver such as `psycopg[binary]` in the backend environment.
3. Set `DATABASE_URL` in `backend/.env`, for example:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
   ```
4. Start the backend once so SQLAlchemy creates the tables, or generate Alembic migrations from `Base.metadata` for production schema control.
5. Keep the existing SQLAlchemy models and service layer. Avoid SQLite-specific SQL in new code.
6. The current MVP keeps authentication in the FastAPI app with JWTs. For production Supabase, consider Supabase Auth, row-level security policies, and server-side role checks in Supabase Edge Functions or the existing API.
7. Store secrets in environment variables, never in the repository.

---

## 13. Project Assumptions and Limitations

- This is a hackathon MVP. Approval records the completed transaction immediately for a normal recovery pathway; there is no separate dispatch, pickup confirmation or recipient receipt step.
- Risk scores are deterministic rules over recorded data. They do not inspect food, test pathogens or certify safety.
- A qualified person and the receiving organization remain responsible for confirming fitness at handover.
- Animal feed suggestions are conditional on local law and an approved operator, and still need human approval.
- CO2e values are planning estimates from configurable factors, not verified measurements or audited credits.
- Recipient locations and organizations are synthetic demo data around Bengaluru.
- OpenStreetMap tiles require internet access; the rest of the app runs fully locally.
- Public registration does not allow creating administrator accounts.

---

## 14. Deliverables Checklist

- [x] Complete React + TypeScript frontend source in `frontend/`
- [x] Complete FastAPI backend source in `backend/`
- [x] Database models, seed script and reset command
- [x] `backend/requirements.txt`
- [x] `frontend/package.json`
- [x] `.env.example` files for backend and frontend
- [x] `README.md`
- [x] Windows 11 install and run instructions
- [x] API documentation in `docs/API.md` and live Swagger at `/docs`
- [x] Judge demonstration and failure-case instructions in `docs/DEMO.md`
- [x] Demo login credentials
- [x] Backend tests with passing results
- [x] Production frontend build passing
