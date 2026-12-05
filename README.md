# QuotePilot

Full stack operations copilot for Indian micro and small shops. The React dashboard is in `frontend/`; the FastAPI API, typed agent modules, Telegram bot, scheduler, database, and tests are in `backend/`.

## Run locally

Open three PowerShell terminals from the project folder.

1. Configure the backend once:

   ```powershell
   cd backend
   Copy-Item .env.example .env
   python -m venv .venv
   .venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python seed.py
   ```

2. Start the API in that terminal:

   ```powershell
   uvicorn quotepilot.main:app --reload
   ```

3. Start the frontend in another terminal:

   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm ci
   npm run dev
   ```

4. Optionally run Telegram and the scheduler in separate terminals:

   ```powershell
   cd backend
   .venv\Scripts\Activate.ps1
   python telegram_bot.py
   ```

   ```powershell
   cd backend
   .venv\Scripts\Activate.ps1
   python scheduler.py
   ```

Open the dashboard at `http://localhost:5173` and the API docs at `http://localhost:8000/docs`. Keep `VITE_API_KEY` in `frontend/.env` equal to `DASHBOARD_API_KEY` in `backend/.env`. The dashboard reads and updates persisted API data; its default API base URL is `http://localhost:8000/api`.

## Database

SQLite is the default and is stored in `backend/data/quotepilot.db`. `python seed.py` creates the tables and loads demo customers, print and kirana catalogues, standing orders, and sample enquiries. Rerunning it preserves existing shop data and adds known multilingual aliases. Database startup applies additive schema upgrades. Set `DATABASE_URL` to a PostgreSQL SQLAlchemy URL to use PostgreSQL. The Compose setup below uses a persistent SQLite file shared by its services.

## Docker Compose

Copy `backend/.env.example` to `backend/.env`, then run from the project root:

```powershell
docker compose up --build
```

This starts the API, Vite dashboard, and persistent SQLite database. Start the Telegram bot and APScheduler worker too after setting Telegram credentials:

```powershell
docker compose --profile integrations up --build
```

The bot and scheduler share the API's database volume. For PostgreSQL, point `DATABASE_URL` at your PostgreSQL service and add that service to Compose before starting the app.

## Agents and integrations

The enquiry pipeline routes messages, extracts item facts, asks for missing details, matches the catalogue, computes rates/GST in Python, runs guardrails, and stages owner approval. Draft edits are repriced and checked again. Scheduled jobs create quote follow-ups, owner reminders, daily digests, low-stock tasks, and weekly standing-order drafts.

Set `ANTHROPIC_API_KEY` to enable Claude text extraction and handwritten-list vision for non-demo images. The three exact bundled grocery-list images have deterministic demo extraction; send them to Telegram as files/documents so Telegram preserves their bytes. `MOCK_VOICE_TRANSCRIPT` supplies an offline voice fixture. Telegram delivery requires `TELEGRAM_BOT_TOKEN` and `OWNER_TELEGRAM_CHAT_ID`; those external flows are not exercised by the local test suite.

## Checks

```powershell
cd backend
python -m pytest -q
```

```powershell
cd frontend
npm run build
```
