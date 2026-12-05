# QuotePilot

**An approval-first operations copilot for Indian neighbourhood shops.** QuotePilot turns a customer’s order message into a catalogue-backed draft, checks stock and arithmetic, and keeps the shop owner in control of the final quote.

> **Project status:** This repository is a local development/demo application. Telegram, Claude, OpenAI transcription, and other external integrations require credentials and must be verified in the environment where you run the project. A configured integration is not proof of successful live delivery.

## Contents

- [What it does](#what-it-does)
- [Workflow](#workflow)
- [Architecture](#architecture)
- [Technology](#technology)
- [Run locally on Windows](#run-locally-on-windows)
- [Run with Docker Compose](#run-with-docker-compose)
- [Configure integrations](#configure-integrations)
- [Use the dashboard](#use-the-dashboard)
- [Demo grocery-list images](#demo-grocery-list-images)
- [Catalogue CSV](#catalogue-csv)
- [API overview](#api-overview)
- [Database](#database)
- [Tests and build](#tests-and-build)
- [Troubleshooting](#troubleshooting)
- [Security and limitations](#security-and-limitations)

## What it does

- Receives customer enquiries through a Telegram bot or the API’s demo-message endpoint.
- Extracts product names and requested quantities, then asks follow-up questions when required details are missing.
- Matches requests and aliases to the shop catalogue, reads rates and stock, and calculates GST and totals in Python.
- Offers available catalogue alternatives when an item is out of stock. A customer’s choice updates the draft; it does not send a quote by itself.
- Runs guardrail checks and saves drafts, messages, agent explanations, reminders, and approval actions.
- Lets the owner review, edit, reject, or approve a draft. A quote is sent only after an owner approval action and successful blocking checks.
- Provides recurring standing orders, owner reminders, a demo timer, and catalogue management in the dashboard.

QuotePilot is designed for one shop at a time. Its dashboard uses a shared static API key; it does not have user accounts or role-based login.

## Workflow

```mermaid
flowchart TD
    A[Customer sends order] --> B{Entry point}
    B -->|Telegram text, voice or photo| C[Telegram bot]
    B -->|Dashboard demo request| D[FastAPI demo endpoint]
    C --> E[Orchestrator reuses or opens an enquiry]
    D --> E
    E --> F[Intake extracts item facts]
    F --> G{Required information missing?}
    G -->|Yes| H[Ask one clarification question]
    H --> I[Customer replies]
    I --> F
    G -->|No| J[Match catalogue SKU and read stock/rate]
    J --> K{Item available?}
    K -->|No| L[Offer a matching in-stock alternative]
    L --> M{Customer chooses alternative?}
    M -->|Yes| N[Replace line and reprice draft]
    M -->|No or unclear| H
    K -->|Yes| O[Calculate line totals, GST and grand total]
    N --> O
    O --> P[Run guardrails and save draft]
    P --> Q{Blocking check failed?}
    Q -->|Yes| R[Keep draft blocked; owner can edit]
    R --> P
    Q -->|No| S[Owner reviews exact draft]
    S --> T{Owner action}
    T -->|Edit| P
    T -->|Reject| U[Save rejection]
    T -->|Accept| V[Send approved quote when Telegram is configured]
    V --> W[Create follow-up reminder]
```

An alternative is only a proposed substitute until it is chosen and the revised draft passes checks. The owner still approves the resulting quote before it is sent.

### Recorded workflow

[Open the QuotePilot workflow video](demo/quotepilot-workflow.mp4) (`demo/quotepilot-workflow.mp4`). The original recording is stored without re-encoding.

## Architecture

```mermaid
flowchart LR
    Customer[Customer in Telegram] <--> TG[Telegram Bot API]
    TG <--> Bot[aiogram bot process]
    Owner[Shop owner in browser] <--> UI[React + Vite dashboard]
    UI -->|HTTP JSON + X-API-Key| API[FastAPI]
    Bot --> Core[QuotePilot agent workflow]
    API --> Core
    Core --> DB[(SQLModel database)]
    Core --> Claude[Anthropic Claude<br/>optional text extraction / vision]
    Bot --> OpenAI[OpenAI transcription API<br/>optional voice adapter]
    Scheduler[APScheduler process] --> DB
    Scheduler -->|Due reminders / digests| TG
    Core --> DB
    DB --- SQLite[SQLite by default<br/>PostgreSQL URL supported]
```

The browser talks to the API; it does not connect to the database directly. The API, Telegram bot, and scheduler need to point at the same database. In the default Docker Compose setup they share the persistent `backend/data` directory.

### Enquiry data relationships

```mermaid
erDiagram
    CUSTOMER ||--o{ ENQUIRY : submits
    CUSTOMER ||--o{ SESSION_RECORD : has
    CUSTOMER ||--o{ STANDING_ORDER : creates
    CUSTOMER ||--o{ REMINDER : receives
    ENQUIRY ||--o{ MESSAGE : contains
    ENQUIRY ||--o{ DRAFT : produces
    ENQUIRY ||--o{ AGENT_LOG : records
    ENQUIRY ||--o{ REMINDER : schedules
    DRAFT ||--o{ GUARDRAIL_CHECK : validates
    CATALOGUE_ITEM }o--o{ DRAFT : referenced_by_line_items
```

Catalogue SKUs are stored on draft line items as JSON; the last relationship is conceptual rather than a direct foreign-key relation. `Shop` is a single-shop settings record. `DemoRun` stores timer runs.

## Technology

| Area | Implementation |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Backend API | Python 3.11, FastAPI, Pydantic 2, SQLModel |
| Database | SQLite by default; PostgreSQL URL supported when a compatible PostgreSQL driver is installed |
| Telegram | aiogram 3 long-polling bot |
| Scheduling | APScheduler 3 with Asia/Kolkata schedule timezone |
| Catalogue matching | RapidFuzz and catalogue aliases |
| Optional text/vision model | Anthropic Claude; default model ID is `claude-haiku-4-5-20251001` |
| Optional voice transcription | OpenAI Audio Transcriptions API; default model is `gpt-4o-mini-transcribe` |
| Automated backend tests | pytest |

When `ANTHROPIC_API_KEY` is not configured, text intake uses the local rule-based extractor. The model extracts request facts only; rates, stock, GST, and arithmetic are controlled by application code and database values.

## Run locally on Windows

Use three PowerShell terminals from the project root. If you already have a virtual environment or `.env` file, reuse it rather than copying over your settings.

### 1. Configure and start the backend API

```powershell
cd C:\Users\<you>\OneDrive\Desktop\Quotepilot\backend
Copy-Item .env.example .env
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python seed.py
uvicorn quotepilot.main:app --reload
```

The API is at `http://127.0.0.1:8000`; interactive API documentation is at `http://127.0.0.1:8000/docs`.

If PowerShell says it cannot find `.env.example`, first check the current directory with `Get-Location`. From inside `backend`, use `Copy-Item .env.example .env` (do not prefix the path with another `backend\`).

### 2. Start the dashboard

In a second terminal:

```powershell
cd C:\Users\<you>\OneDrive\Desktop\Quotepilot\frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

Open `http://localhost:5173`. The dashboard’s `VITE_API_KEY` must match `DASHBOARD_API_KEY` in `backend/.env`. The default API URL is `http://127.0.0.1:8000/api`.

### 3. Optionally start the Telegram bot

In a third terminal:

```powershell
cd C:\Users\<you>\OneDrive\Desktop\Quotepilot\backend
.venv\Scripts\Activate.ps1
python telegram_bot.py
```

Set `TELEGRAM_BOT_TOKEN` and `OWNER_TELEGRAM_CHAT_ID` in `backend/.env` first. The owner chat ID is the Telegram chat to receive review cards. Keep the process running while testing the bot.

### 4. Optionally start the scheduler

In a fourth terminal:

```powershell
cd C:\Users\<you>\OneDrive\Desktop\Quotepilot\backend
.venv\Scripts\Activate.ps1
python scheduler.py
```

The scheduler needs to run continuously for scheduled reminders and weekly standing-order runs. Telegram delivery of those reminders also requires valid Telegram settings.

## Run with Docker Compose

Docker Desktop must be installed and running. From the project root, create `backend/.env` from `backend/.env.example`, then run:

```powershell
Copy-Item backend/.env.example backend/.env
docker compose up --build
```

This starts the API, dashboard, and a persistent SQLite database. Open `http://localhost:5173` and `http://localhost:8000/docs`.

To start the Telegram bot and scheduler containers too:

```powershell
docker compose --profile integrations up --build
```

To stop containers, press `Ctrl+C` or use `docker compose down`. The SQLite file remains under `backend/data` unless you remove it yourself.

For PostgreSQL, set `DATABASE_URL` to your PostgreSQL SQLAlchemy URL and provide a reachable PostgreSQL server. The default Compose file does not start a PostgreSQL service.

## Configure integrations

Copy the example file once and change values locally. Never commit real API keys or bot tokens.

| Variable | Purpose | Default / notes |
|---|---|---|
| `DASHBOARD_API_KEY` | Shared key required by dashboard API endpoints in `X-API-Key` | Development example only; replace it |
| `VITE_API_KEY` | Key sent by the browser | Must match `DASHBOARD_API_KEY` |
| `VITE_API_BASE_URL` | Frontend API base URL | `http://127.0.0.1:8000/api` |
| `DATABASE_URL` | Database connection | `sqlite:///./data/quotepilot.db` when run from `backend` |
| `FRONTEND_ORIGIN` | CORS origin allowed by the API | `http://localhost:5173` |
| `TELEGRAM_BOT_TOKEN` | Bot token from BotFather | Empty means Telegram is not configured |
| `OWNER_TELEGRAM_CHAT_ID` | Owner chat for approval cards and reminders | Empty means owner Telegram delivery is not configured |
| `ANTHROPIC_API_KEY` | Enables optional Claude text extraction and handwritten-image reading | Without it, text intake uses the local parser |
| `ANTHROPIC_MODEL` | Anthropic model identifier | `claude-haiku-4-5-20251001` |
| `OPENAI_API_KEY` | Enables optional Telegram voice transcription | External API and network access required |
| `OPENAI_TRANSCRIPTION_MODEL` | OpenAI transcription model identifier | `gpt-4o-mini-transcribe` |
| `MOCK_VOICE_TRANSCRIPT` | Offline voice fixture for development | Empty by default; not live transcription |
| `MOCK_PHOTO_TEXT` | Optional fixture used by media adapter | Empty by default; separate from exact-image demo matching |
| `SESSION_MINUTES` | Customer session duration | `10` |
| `LLM_TIMEOUT_SECONDS` | Timeout for optional model requests | `15` |
| `DAILY_MESSAGE_CAP` | Customer message cap used by session checks | `50` |
| `SPAM_COOLDOWN_SECONDS` | Minimum interval used for customer throttling | `3` |

### AI and media behavior

- **Text:** When `ANTHROPIC_API_KEY` is present, intake attempts Claude extraction with bounded timeout/retry behavior. Otherwise it uses a conservative offline parser. Confirm the runtime model and provider from the local environment before describing a particular run as AI-powered.
- **Voice:** Telegram voice transcription uses the optional OpenAI API adapter when configured. `MOCK_VOICE_TRANSCRIPT` is a fixture, not speech recognition. Live voice behavior has not been verified by this README.
- **Photos:** The three bundled demo images are recognized by exact SHA-256 match. Other images use Claude Vision only when configured; otherwise the unreadable-photo fallback is used. Live vision behavior has not been verified by this README.
- **Telegram delivery:** The bot uses long polling. Real customer/owner message delivery requires a valid token, the correct owner chat ID, a running bot process, and an external Telegram connection. The API simulation endpoint does not prove live Telegram delivery.

## Use the dashboard

| Page | Main tasks |
|---|---|
| **Home** | Review pending approvals, reminders, and stock indicators. Some overview/digest figures are demo copy or sample values; verify against API data before using them as business metrics. |
| **Inbox** | Search and filter enquiries by status, customer, language, and mode; open an enquiry to review its transcript and draft. |
| **Enquiry details** | Inspect messages, line items, totals, guardrail results, and agent reasons; edit, reject, approve, clear transcript, delete the case, and manage the packing checklist. |
| **Catalogue & Rates** | Search catalogue entries, edit rates and stock, and import a CSV file. |
| **Standing Orders** | Review the current recurring-order run and accept, edit, or skip it. |
| **Reminders & Tasks** | Add and complete owner tasks and follow-ups. |
| **Demo Timer** | Time manual and QuotePilot demo workflows, record error counts, and view the comparison. A demo timer result is only as valid as the operator’s timing and task setup. |
| **Settings** | Configure the shop profile, mode, owner approval/autonomy rules, languages, session/token settings, and reminder templates. |

### Typical owner workflow

1. Open **Inbox** and select the enquiry.
2. Review the detected products and quantities, transcript, alternative offers, totals, and guardrail explanations.
3. If a check blocks approval, use **Edit** to correct the SKU, quantity, discount, or deadline. The backend reprices and reruns checks.
4. Accept only the draft you intend to send. Telegram delivery requires the bot to be configured and running.
5. Use the packing checklist; mark the order complete after packing is finished.

## Demo grocery-list images

The project includes three generated PNG files:

- `demo/grocery_lists/list1.png`
- `demo/grocery_lists/list2.png`
- `demo/grocery_lists/list3.png`

The demo reader builds a SHA-256 lookup from those bundled files at startup and returns fixed clean text only when the bytes match exactly. To preserve the original bytes, send an image through Telegram as a **file/document**, not as a regular photo. Telegram may recompress regular photos, causing the exact match to fail. Unknown images do not receive the demo lists’ fake text.

Regenerate the deterministic demo images from the project root:

```powershell
cd C:\Users\<you>\OneDrive\Desktop\Quotepilot\backend
.venv\Scripts\Activate.ps1
python ..\scripts\make_demo_lists.py
```

The generator requires Pillow, which is included in `backend/requirements.txt`.

## Catalogue CSV

`quotepilot_catalogue.csv` is an example catalogue with the items shown in the dashboard. The Catalogue page’s **Import from CSV** button opens a file picker and uploads the selected file to the backend. Existing SKUs are updated; new SKUs are inserted.

Expected import fields:

```csv
sku,name,aliases,unit,rate,stock,low_stock_threshold,category
G005,Toned milk 500ml packet,milk alternative|toned milk,packet,30,25,5,dairy
```

- Use plain numbers for `rate`, `stock`, and `low_stock_threshold`; do not include currency symbols.
- Separate aliases with `|`.
- `gst_percent` in the bundled CSV is informational; the backend currently calculates GST using the shop-wide `gst_rate` setting, not a per-item CSV value.
- The import updates catalogue data only. Back up your database before importing over existing SKU records.

## Scheduled work

Run `python scheduler.py` in its own process or start the Compose `scheduler` integration service. The current scheduler:

- Checks due reminders for Telegram delivery about once a minute.
- Creates the owner daily digest at 18:00 Asia/Kolkata, with restock tasks and nudges for enquiries open longer than an hour.
- Creates weekly standing-order runs on Monday at 08:00 Asia/Kolkata.
- Uses schedule keys to avoid duplicate scheduled reminders or standing-order enquiries when a job is retried.

## API overview

Interactive OpenAPI documentation is available at `http://localhost:8000/docs` while the backend is running. Except for `/api/health`, dashboard API routes require the configured `X-API-Key` header.

| Area | Representative routes |
|---|---|
| Health and overview | `GET /api/health`, `GET /api/dashboard/summary` |
| Enquiries and messages | `GET /api/enquiries`, `GET /api/enquiries/{id}`, `DELETE /api/enquiries/{id}`, `DELETE /api/enquiries/{id}/messages` |
| Draft decisions | `POST /api/drafts/{id}/accept`, `/edit`, `/reject` |
| Packing | `POST /api/enquiries/{id}/complete` |
| Catalogue | `GET/POST /api/catalogue`, `PATCH/DELETE /api/catalogue/{id}`, `POST /api/catalogue/import` |
| Standing orders | `GET/POST /api/standing-orders`, `PATCH /api/standing-orders/{id}`, `POST /api/standing-orders/{id}/runs/{run_id}/{action}` |
| Reminders and settings | `GET/POST /api/reminders`, `PATCH /api/reminders/{id}`, `GET/PATCH /api/settings` |
| Demo and sessions | `POST/GET /api/demo/runs`, `POST /api/demo/runs/{id}/stop`, `GET /api/sessions/{telegram_id}`, customer token top-ups |
| Offline customer-message demo | `POST /api/simulate/customer-message` |

The simulation endpoint persists demo data and returns the simulated bot reply. It does not demonstrate live Telegram delivery.

## Database

- **Default:** SQLite at `backend/data/quotepilot.db` when running the API from `backend`.
- **Docker:** the same `backend/data` folder is mounted into the API, Telegram, and scheduler containers.
- **PostgreSQL:** set `DATABASE_URL` to a valid SQLAlchemy PostgreSQL URL and use a reachable server. PostgreSQL provisioning is not included in the default Compose file.
- On startup, the backend creates tables and applies small additive schema upgrades for supported existing databases. This is not a general migration framework; back up important data before upgrades.
- `python seed.py` creates demo data on a fresh database. When catalogue data already exists, it preserves it and adds known multilingual aliases instead of replacing it.

## Tests and build

Run backend tests from `backend`:

```powershell
cd backend
.venv\Scripts\Activate.ps1
python -m pytest -q
```

Build the frontend from `frontend`:

```powershell
cd frontend
npm ci
npm run build
```

Tests and a successful frontend build do not prove live Telegram delivery or external AI/media integrations. Verify those paths separately with test accounts and credentials.

## Troubleshooting

### Dashboard says it cannot connect

- Make sure the API is running at port `8000` and the frontend at port `5173`.
- Confirm `VITE_API_BASE_URL` points to the API and `VITE_API_KEY` matches `DASHBOARD_API_KEY`.
- Keep `FRONTEND_ORIGIN` aligned with the address used to open the dashboard.
- Check that the frontend and API are using the same project environment files you edited.

### Inbox is empty

- On a fresh database, run `python seed.py` from `backend` to load sample enquiries.
- Check the selected Inbox status tab and clear the search filter.
- Confirm the API uses the expected `DATABASE_URL`; a second database file can make the app appear empty.

### Telegram bot does not answer

- Check that the bot terminal is still running and `TELEGRAM_BOT_TOKEN` is valid.
- Send `/start` to the bot, then send a simple text order.
- Confirm the API, bot, and scheduler use the same database URL.
- Restart the bot after changing its `.env` or backend code.
- Check bot logs without sharing tokens or other secrets.

### Draft approval is blocked

Open the enquiry and read the guardrail details. A missing catalogue mapping, stale rate, insufficient stock, unconfirmed deadline, or other blocking check may require an edit before acceptance. Selecting an alternative updates the draft; owner approval is still required.

## Security and limitations

- Do not commit `.env` files, bot tokens, API keys, or database files. The repository `.gitignore` excludes local `.env` and SQLite files.
- The dashboard sends one static `X-API-Key` from the browser. This is suitable for a local single-shop prototype, not a public production deployment; do not expose it to untrusted users.
- CORS is configured for the single `FRONTEND_ORIGIN`. There are no user accounts, login pages, JWTs, or multi-shop tenant controls.
- Back up the SQLite database before importing catalogue data or testing destructive enquiry deletion.
- Real Telegram sends, Claude extraction/vision, and OpenAI transcription depend on provider credentials, network access, and external service availability. This README does not claim those paths were tested live.
- Treat the dashboard’s sample digest text and demo timer results as demonstration content unless measured and verified with real operational runs.

## Repository layout

```text
.
├── backend/
│   ├── quotepilot/              # FastAPI app, database models, agents and adapters
│   ├── tests/                   # Backend pytest suite
│   ├── telegram_bot.py          # Telegram long-polling process
│   ├── scheduler.py             # APScheduler worker
│   ├── seed.py                  # Demo catalogue and enquiry seed data
│   └── requirements.txt
├── demo/grocery_lists/          # Three exact-byte photo demo images
├── frontend/                    # React + TypeScript + Vite dashboard
├── scripts/make_demo_lists.py   # Reproducible demo-image generator
├── docker-compose.yml
└── quotepilot_catalogue.csv     # Example importable catalogue
```
