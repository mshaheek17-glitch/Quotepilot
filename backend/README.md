# QuotePilot backend

Approval first operations backend for a single Indian micro or small shop. The API is built with Python 3.11, FastAPI, SQLModel, SQLite, Pydantic v2, APScheduler, and aiogram. All dashboard endpoints use the static `X-API-Key` configured in `.env`; there are no user accounts or JWT flows.

## Setup

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env  # Windows; use cp on macOS/Linux
python seed.py
uvicorn quotepilot.main:app --reload
```

OpenAPI and interactive API docs are at `http://localhost:8000/docs`. Include `X-API-Key: dev-secret-change-me` in dashboard requests. Change the development key before exposing the API. Set `DATABASE_URL` to a PostgreSQL SQLAlchemy URL when moving off SQLite.

## Telegram

Create a bot by opening [@BotFather](https://t.me/BotFather), sending `/newbot`, and following its prompts. Put the token in `TELEGRAM_BOT_TOKEN`, your Telegram chat ID in `OWNER_TELEGRAM_CHAT_ID`, then run `python telegram_bot.py`. Customer messages create an enquiry and send an approval card to the owner. Accept sends the quote only after every blocking guardrail passes. Edit supports quantity reduction, SKU substitution, deadline confirmation/change, and discount changes; every edit is repriced and checked again. Out-of-stock alternatives are shown to the owner and are sent to a customer only after the owner taps Offer alternative. `/start`, `/status`, `/mylist`, and `/help` are available.

Voice transcription uses the OpenAI Audio Transcriptions API when `OPENAI_API_KEY` is configured. Handwriting extraction for non-demo images uses Claude Vision when `ANTHROPIC_API_KEY` is configured. `MOCK_VOICE_TRANSCRIPT` is a development fixture, not live transcription. Unknown photos never receive generic mock text; without a configured vision service they follow the existing unreadable-photo response. Failed media extraction records the failure against an enquiry and creates an owner reminder. Photo intake downloads the largest Telegram image and forwards the original to the owner with extracted text for review.

### Exact-image grocery-list demo

The three bundled images in `../demo/grocery_lists/` are handled by an exact SHA-256 lookup and do not call OCR or a vision model. Send them to Telegram as **files/documents** so Telegram preserves their bytes. Sending them as regular Telegram photos may recompress the image, in which case the exact match fails and normal photo handling applies. Every other image uses the existing configured vision/mock fallback or the existing unreadable-photo response. Regenerate the reproducible images with `python ../scripts/make_demo_lists.py` from the backend folder (Pillow is listed in `requirements.txt`).

## Offline demo

Run the API, then call the simulate endpoint:

```bash
curl -X POST http://localhost:8000/api/simulate/customer-message \
  -H "X-API-Key: dev-secret-change-me" -H "Content-Type: application/json" \
  -d '{"telegram_id":"demo-1001","customer_name":"Demo customer","message":"2 kg atta and 1 packet milk, deliver by evening"}'
```

The endpoint persists a message, draft, guardrail report, agent log, and customer session; it never sends a quote. Use `POST /api/drafts/{id}/accept` after reviewing it to send the quote and create a 24-hour owner reminder. Run `python scheduler.py` for reminders or `python telegram_bot.py` for Telegram polling.

## Seed data

`python seed.py` adds a print rate card, 30 kirana items with English/Hindi aliases, three customers, two standing orders, and eight example enquiries including a missing paper-size flyer request, an out-of-stock milk request, and a Kannada request.

## Core safety rules

When `ANTHROPIC_API_KEY` is configured, Claude extracts item names, quantities, language, and clarification needs with bounded timeout/retry behavior. Without the key, a conservative local extractor keeps the offline demo working. Rates come from `CatalogueItem`, stock is read from that table, and totals/GST are computed in Python. Draft acceptance is a separate owner action; the guardrail agent cannot send. An unconfirmed requested deadline remains blocking until the owner confirms or changes it. Edits create a new version, price from the rate card again, and rerun checks. Agent actions include plain-language reasons in `AgentLog`.

## Docker

The full stack compose file is in the project root. From the project root, copy `backend/.env.example` to `backend/.env`, then run:

```bash
docker compose up --build
```

The dashboard starts at `http://localhost:5173` and API at `http://localhost:8000`. Add `--profile integrations` to start Telegram polling and the reminder scheduler when credentials are configured.

## Tests

```bash
pytest
```
