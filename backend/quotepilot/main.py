from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import asyncio
import csv
import io
import json
import logging
import math
import re
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field as PydField
from sqlmodel import Session, select

from .agents import compute_totals, extract_request, extract_request_with_llm, match_catalogue, run_guardrails
from .agent_system import (ApprovalAgent, ClarificationAgent, GuardrailAgent, IntakeAgent,
                           OrchestratorAgent, PricingAgent, SessionManager)
from .config import get_settings
from .database import create_db_and_tables, engine, get_session
from .models import (AgentLog, CatalogueItem, Customer, DemoRun, Draft, DraftStatus,
                     Enquiry, EnquiryStatus, GuardrailCheck, Message, MessageType,
                     Reminder, ReminderTarget, Sender, SessionRecord, Shop, ShopMode,
                     StandingOrder, utcnow)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("quotepilot")
settings = get_settings()
events: asyncio.Queue[str] = asyncio.Queue()
intake_agent = IntakeAgent()
clarification_agent = ClarificationAgent()
pricing_agent = PricingAgent()
guardrail_agent = GuardrailAgent()
approval_agent = ApprovalAgent()
orchestrator_agent = OrchestratorAgent()
session_manager = SessionManager()


@asynccontextmanager
async def lifespan(_: FastAPI):
    create_db_and_tables()
    yield


app = FastAPI(title="QuotePilot API", version="0.1.0", description="Approval-first operations copilot for Indian micro and small shops.", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[settings.frontend_origin], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])


def api_key(x_api_key: str | None = Header(default=None)) -> None:
    if not settings.dashboard_api_key or x_api_key != settings.dashboard_api_key:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key")


class EnquiryIn(BaseModel):
    telegram_id: str = "demo-customer"
    customer_name: str = "Demo Customer"
    message: str
    message_type: MessageType = MessageType.text
    enquiry_id: int | None = None


class DraftEdit(BaseModel):
    quantities: dict[str, float] = PydField(default_factory=dict, description="Quantity changes keyed by SKU")
    lines: list[dict[str, Any]] | None = PydField(default=None, description="Replacement line items; only SKU and quantity are used, rates are re-read from the catalogue")
    discount_percent: float = PydField(default=0, ge=0, le=100)
    deadline_confirmed: bool | None = None
    deadline_text: str | None = None


class RejectIn(BaseModel):
    reason: str = ""


class CompleteOrderIn(BaseModel):
    packed_items: list[str]


class CatalogueIn(BaseModel):
    sku: str
    name: str
    aliases: list[str] = []
    unit: str = "piece"
    rate: float = PydField(ge=0)
    stock: float = PydField(default=0, ge=0)
    low_stock_threshold: float = PydField(default=5, ge=0)
    category: str = "general"


class ReminderIn(BaseModel):
    target: ReminderTarget = ReminderTarget.owner
    kind: str
    due_at: datetime
    enquiry_id: int | None = None
    customer_id: int | None = None
    note: str = ""


class StandingOrderIn(BaseModel):
    customer_id: int
    items: list[dict[str, Any]]
    weekday: int = PydField(ge=0, le=6)
    next_run: datetime | None = None
    active: bool = True


class SettingsPatch(BaseModel):
    name: str | None = None
    mode: ShopMode | None = None
    gst_rate: float | None = PydField(default=None, ge=0, le=100)
    languages: list[str] | None = None
    session_minutes: int | None = PydField(default=None, ge=1, le=240)
    token_limit: int | None = PydField(default=None, ge=100, le=10000000)
    auto_approve_amount: float | None = PydField(default=None, ge=0)
    reminder_hours: int | None = PydField(default=None, ge=1, le=720)
    owner_name: str | None = None
    city: str | None = None
    telegram_handle: str | None = None
    telegram_connected: bool | None = None
    daily_token_budget: int | None = PydField(default=None, ge=100, le=10000000)
    always_ask_new_customer: bool | None = None
    always_ask_on_discount: bool | None = None
    reminder_template_quote: str | None = None
    reminder_template_payment: str | None = None
    enabled_languages: dict[str, bool] | None = None


def log_agent(db: Session, enquiry_id: int, agent: str, action: str, reason: str) -> None:
    db.add(AgentLog(enquiry_id=enquiry_id, agent=agent, action=action, reasoning=reason))
    logger.info("agent=%s enquiry=%s action=%s reason=%s", agent, enquiry_id, action, reason)


def add_reminder_once(db: Session, reminder: Reminder) -> Reminder:
    if reminder.schedule_key:
        existing = db.exec(select(Reminder).where(Reminder.schedule_key == reminder.schedule_key)).first()
        if existing:
            return existing
    db.add(reminder)
    return reminder


def _serialize(model: Any) -> dict[str, Any]:
    return model.model_dump(mode="json")


def make_draft(db: Session, enquiry: Enquiry, customer_message: str, extracted: Any | None = None,
               quantities: dict[str, float] | None = None, discount: float = 0,
               customer_reply: str | None = None) -> Draft:
    shop = db.get(Shop, 1) or Shop()
    catalogue = list(db.exec(select(CatalogueItem)).all())
    request = extracted or intake_agent.run_offline(customer_message, shop.mode.value)
    prior = db.exec(select(Draft).where(Draft.enquiry_id == enquiry.id).order_by(Draft.version.desc())).first()
    # Treat a catalogue clarification reply as a correction for the item being discussed.
    # Otherwise the original unmatched text remains in the conversation and gets asked again.
    if prior and customer_reply:
        previous_catalogue_question = db.exec(select(Message).where(
            Message.enquiry_id == enquiry.id,
            Message.sender == Sender.bot,
            Message.content.like("Which catalogue item did you mean by%"),
        ).order_by(Message.created_at.desc())).first()
        question_match = re.search(
            r"Which catalogue item did you mean by [‘'](.+?)[’']\?",
            previous_catalogue_question.content if previous_catalogue_question else "",
            re.I,
        )
        if question_match:
            unresolved_name = question_match.group(1).strip().casefold()
            unresolved = next((item for item in request.items
                               if str(item.get("query", "")).strip().casefold() == unresolved_name), None)
            answer = extract_request(customer_reply, shop.mode.value)
            resolved_items = []
            for item in answer.items:
                matched, score = match_catalogue(str(item.get("query", "")), catalogue)
                if matched and score >= 62:
                    resolved_items.append(item)
            if resolved_items:
                request.items = [item for item in request.items
                                  if str(item.get("query", "")).strip().casefold() != unresolved_name]
                for item in resolved_items:
                    replacement = dict(item)
                    if unresolved:
                        replacement["quantity"] = replacement.get("quantity") or unresolved.get("quantity")
                        replacement["unit_hint"] = replacement.get("unit_hint") or unresolved.get("unit_hint")
                    duplicates = [
                        existing for existing in request.items
                        if str(existing.get("query", "")).strip().casefold() == str(replacement.get("query", "")).strip().casefold()
                        and existing.get("quantity") == replacement.get("quantity")
                    ]
                    if duplicates:
                        duplicates[0].update(replacement)
                        for duplicate in duplicates[1:]:
                            request.items.remove(duplicate)
                    else:
                        request.items.append(replacement)
    # A numeric-only reply answers the first pending quantity question for list-based
    # enquiries. Keep the remaining products quantity-free for the next clarification.
    last_line = customer_message.strip().splitlines()[-1] if customer_message.strip() else ""
    quantity_answer = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*", last_line)
    if prior and quantity_answer:
        missing = next((item for item in request.items if item.get("quantity") is None), None)
        numeric_item = next((item for item in request.items if str(item.get("query", "")).strip() == last_line.strip()), None)
        if missing:
            missing["quantity"] = float(quantity_answer.group(1))
            if numeric_item and numeric_item is not missing:
                request.items.remove(numeric_item)
    # A bare size answer fills the first pending milk/oil specification, not a product line.
    size_answer = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*(ml|millilit(?:re|er)s?|l|lit(?:re|er)s?)\s*", last_line, re.I)
    if prior and size_answer:
        unresolved = next((item for item in request.items
                           if str(item.get("query", "")).casefold() in {"milk", "doodh", "दूध", "oil", "tel", "तेल"}), None)
        if unresolved:
            unresolved["unit_hint"] = size_answer.group(2)
            size_item = next((item for item in request.items if item is not unresolved and str(item.get("query", "")).strip().casefold() == last_line.strip().casefold()), None)
            if size_item:
                request.items.remove(size_item)
    if prior and prior.alternatives and customer_reply:
        # Accept only an alternative that was actually offered to this customer.
        # Offers can be sent either by the regular clarification flow or by the
        # owner's explicit Telegram action.
        alternative = prior.alternatives[0]
        offer_message = db.exec(select(Message).where(
            Message.enquiry_id == enquiry.id,
            Message.sender == Sender.bot,
            Message.content.contains(alternative["requested_name"]),
            Message.content.contains(alternative["name"]),
            Message.content.contains("out of stock"),
        ).order_by(Message.created_at.desc())).first()
        was_offered = prior.alternative_offer_sent or offer_message is not None
        affirmative = bool(re.fullmatch(
            r"\s*(yes|yeah|yep|ok|okay|sure|haan|ಹೌದು|ஆம்|అవును)[.! ]*\s*",
            customer_reply, re.I,
        ))
        explicitly_chosen = alternative["name"].casefold() in customer_reply.casefold()
        if was_offered and (affirmative or explicitly_chosen):
            for requested in request.items:
                matched, score = match_catalogue(str(requested["query"]), catalogue)
                if matched and score >= 62 and matched.sku == alternative["requested_sku"]:
                    requested["query"] = alternative["name"]
                    requested["unit_hint"] = alternative.get("unit")
                    request.clarification = None
    priced = pricing_agent.run(request, catalogue, shop.gst_rate, quantities, discount)
    lines, alternatives, unmatched = priced.lines, priced.alternatives, priced.unmatched
    request.clarification = clarification_agent.next_question(request, shop.mode.value, customer_message, unmatched,
                                                               alternatives=alternatives,
                                                               missing_quantities=priced.missing_quantities,
                                                               missing_details=priced.missing_details)
    subtotal, gst, total = priced.subtotal, priced.gst, priced.total
    latest_customer_message = db.exec(select(Message).where(Message.enquiry_id == enquiry.id,
        Message.sender == Sender.customer).order_by(Message.created_at.desc())).first()
    latest_deadline = extract_request(latest_customer_message.content, shop.mode.value).deadline_text if latest_customer_message else None
    if latest_deadline and latest_deadline != enquiry.deadline_text:
        enquiry.deadline_text = latest_deadline
        enquiry.deadline_confirmed = False
    elif not enquiry.deadline_text and request.deadline_text:
        enquiry.deadline_text = request.deadline_text
    report = guardrail_agent.run(lines, subtotal, gst, total, shop.gst_rate, catalogue,
                                 enquiry.deadline_confirmed, customer_message, discount, unmatched, enquiry.deadline_text)
    checks = report.checks
    draft = Draft(enquiry_id=enquiry.id, version=(prior.version + 1 if prior else 1), lines=lines,
                  subtotal=subtotal, gst=gst, total=total, packing_list=[f"{x['quantity']:g} {x['unit']} {x['name']}" for x in lines],
                  alternatives=alternatives, guardrail_report=checks, discount_percent=discount, status=DraftStatus.pending)
    db.add(draft)
    db.flush()
    for check in checks:
        db.add(GuardrailCheck(draft_id=draft.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
    hard_fail = not report.is_safe_to_send
    enquiry.status = EnquiryStatus.needs_details if request.clarification or not lines else EnquiryStatus.awaiting_approval
    log_agent(db, enquiry.id, "intake", "extract_request", f"Detected {request.language}; parsed item names and quantities without setting commercial values.")
    log_agent(db, enquiry.id, "catalogue_pricing", "match_and_price", "Matched aliases, read rates and stock from the database, and computed totals in Python.")
    log_agent(db, enquiry.id, "guardrail", "check_draft", "Recomputed totals and checked rate card, stock, deadline, injection risk, and tenant scope.")
    if request.clarification:
        db.add(Message(enquiry_id=enquiry.id, sender=Sender.bot, content=request.clarification))
        action = "not_understood" if not request.items else "ask_missing_quantity" if priced.missing_quantities else "clarify_missing_spec" if priced.missing_details else "ask_customer"
        log_agent(db, enquiry.id, "clarification", action, "A specific required detail is missing; asked one short follow-up question.")
    elif hard_fail:
        enquiry.status = EnquiryStatus.needs_details
    else:
        log_agent(db, enquiry.id, "approval", "prepare_owner_card", "Draft is staged for owner review; it cannot be sent to the customer before acceptance.")
    return draft


def get_draft(db: Session, draft_id: int) -> Draft:
    draft = db.get(Draft, draft_id)
    if draft is None:
        raise HTTPException(404, "Draft not found")
    return draft


async def send_approved_quote(telegram_id: str, text: str) -> bool:
    """Deliver only after an explicit owner approval; return False in offline demo mode."""
    if not settings.telegram_bot_token:
        return False
    from aiogram import Bot
    bot = Bot(settings.telegram_bot_token)
    try:
        await bot.send_message(int(telegram_id), text)
        return True
    finally:
        await bot.session.close()


def format_customer_quote(draft: Draft) -> str:
    rows = [f"{line['quantity']:g} {line['unit']} {line['name']} × ₹{line['rate']:.2f} = ₹{line['quantity'] * line['rate']:.2f}" for line in draft.lines]
    return "Your approved quote:\n" + "\n".join(rows) + f"\nSubtotal: ₹{draft.subtotal:.2f}\nGST: ₹{draft.gst:.2f}\nTotal: ₹{draft.total:.2f}"


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "quotepilot"}


@app.get("/api/dashboard/summary", dependencies=[Depends(api_key)])
def summary(db: Session = Depends(get_session)):
    today = utcnow().date()
    pending = list(db.exec(select(Enquiry).where(Enquiry.status == EnquiryStatus.awaiting_approval)).all())
    sent_today = db.exec(select(Enquiry).where(Enquiry.status == EnquiryStatus.sent)).all()
    followups = list(db.exec(select(Reminder).where(Reminder.done == False, Reminder.due_at <= utcnow())).all())
    low_stock = list(db.exec(select(CatalogueItem).where(CatalogueItem.stock <= CatalogueItem.low_stock_threshold)).all())
    return {"pending_approvals": len(pending), "quotes_sent_today": sum(1 for e in sent_today if e.created_at.date() == today),
            "followups_due": len(followups), "low_stock_items": [_serialize(x) for x in low_stock],
            "daily_digest": {"pending": len(pending), "sent_today": sum(1 for e in sent_today if e.created_at.date() == today), "followups_due": len(followups)}}


@app.get("/api/enquiries", dependencies=[Depends(api_key)])
def list_enquiries(status: EnquiryStatus | None = None, db: Session = Depends(get_session)):
    statement = select(Enquiry).order_by(Enquiry.created_at.desc())
    if status:
        statement = statement.where(Enquiry.status == status)
    return [_serialize(e) for e in db.exec(statement).all()]


@app.get("/api/customers", dependencies=[Depends(api_key)])
def list_customers(db: Session = Depends(get_session)):
    return [_serialize(customer) for customer in db.exec(select(Customer).order_by(Customer.name)).all()]


@app.get("/api/enquiries/{enquiry_id}", dependencies=[Depends(api_key)])
def enquiry_detail(enquiry_id: int, db: Session = Depends(get_session)):
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise HTTPException(404, "Enquiry not found")
    drafts = db.exec(select(Draft).where(Draft.enquiry_id == enquiry_id).order_by(Draft.version.desc())).all()
    messages = db.exec(select(Message).where(Message.enquiry_id == enquiry_id).order_by(Message.created_at)).all()
    logs = db.exec(select(AgentLog).where(AgentLog.enquiry_id == enquiry_id).order_by(AgentLog.created_at)).all()
    customer = db.get(Customer, enquiry.customer_id) if enquiry.customer_id else None
    return {"enquiry": _serialize(enquiry), "messages": [_serialize(x) for x in messages],
            "current_draft": _serialize(drafts[0]) if drafts else None, "drafts": [_serialize(x) for x in drafts],
            "agent_log": [_serialize(x) for x in logs], "customer": _serialize(customer) if customer else None}


@app.delete("/api/enquiries/{enquiry_id}", dependencies=[Depends(api_key)])
def delete_enquiry(enquiry_id: int, db: Session = Depends(get_session)):
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise HTTPException(404, "Enquiry not found")
    drafts = db.exec(select(Draft).where(Draft.enquiry_id == enquiry_id)).all()
    draft_ids = [draft.id for draft in drafts if draft.id is not None]
    if draft_ids:
        for check in db.exec(select(GuardrailCheck).where(GuardrailCheck.draft_id.in_(draft_ids))).all():
            db.delete(check)
    for draft in drafts:
        db.delete(draft)
    for model in (Message, AgentLog, Reminder):
        for record in db.exec(select(model).where(model.enquiry_id == enquiry_id)).all():
            db.delete(record)
    db.delete(enquiry)
    db.commit()
    return {"enquiry_id": enquiry_id, "deleted": True, "message": "Enquiry, drafts, transcript, reminders, and audit logs deleted."}


@app.delete("/api/enquiries/{enquiry_id}/messages", dependencies=[Depends(api_key)])
def clear_enquiry_messages(enquiry_id: int, db: Session = Depends(get_session)):
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise HTTPException(404, "Enquiry not found")
    messages = db.exec(select(Message).where(Message.enquiry_id == enquiry_id)).all()
    for message in messages:
        db.delete(message)
    db.add(AgentLog(enquiry_id=enquiry_id, agent="owner", action="clear_chat",
                    reasoning=f"Owner permanently removed {len(messages)} saved transcript message(s). The enquiry, quote, and other audit records remain."))
    db.commit()
    return {"enquiry_id": enquiry_id, "deleted_messages": len(messages), "message": "Saved chat messages deleted."}


@app.post("/api/enquiries/{enquiry_id}/complete", dependencies=[Depends(api_key)])
def complete_enquiry(enquiry_id: int, body: CompleteOrderIn, db: Session = Depends(get_session)):
    enquiry = db.get(Enquiry, enquiry_id)
    if not enquiry:
        raise HTTPException(404, "Enquiry not found")
    if enquiry.completed:
        return {"enquiry_id": enquiry_id, "completed": True, "message": "Order is already completed."}
    if enquiry.status != EnquiryStatus.sent:
        raise HTTPException(409, "Only an approved and sent order can be marked completed.")
    draft = db.exec(select(Draft).where(Draft.enquiry_id == enquiry_id).order_by(Draft.version.desc())).first()
    expected_items = {f"{line.get('sku')}:{index}" for index, line in enumerate(draft.lines if draft else [])}
    if not expected_items:
        raise HTTPException(409, "This order has no packing items to complete.")
    if not expected_items.issubset(set(body.packed_items)):
        raise HTTPException(409, "Mark every packing-list item complete before finishing this order.")
    enquiry.completed = True
    db.add(AgentLog(enquiry_id=enquiry_id, agent="owner", action="mark_order_completed",
                    reasoning="Owner confirmed all packing-list items are complete. The accepted quote remains in the enquiry history."))
    db.add(enquiry)
    db.commit()
    return {"enquiry_id": enquiry_id, "completed": True, "message": "Order marked completed."}


@app.post("/api/drafts/{draft_id}/accept", dependencies=[Depends(api_key)])
async def accept_draft(draft_id: int, db: Session = Depends(get_session)):
    draft = get_draft(db, draft_id)
    if draft.status not in {DraftStatus.pending, DraftStatus.edited}:
        raise HTTPException(409, f"Draft in {draft.status.value} state cannot be accepted")
    enquiry = db.get(Enquiry, draft.enquiry_id)
    shop = db.get(Shop, 1) or Shop()
    catalogue_items = list(db.exec(select(CatalogueItem)).all())
    customer_message = db.exec(select(Message).where(Message.enquiry_id == enquiry.id, Message.sender == Sender.customer).order_by(Message.created_at)).all()
    source_text = " ".join(message.content for message in customer_message)
    draft.guardrail_report = run_guardrails(draft.lines, draft.subtotal, draft.gst, draft.total, shop.gst_rate,
                                            catalogue_items, enquiry.deadline_confirmed, source_text, draft.discount_percent, enquiry.deadline_text)
    if any(not x["passed"] for x in draft.guardrail_report if x["name"] in {"totals", "catalogue", "rate_card", "stock", "deadline", "prompt_injection", "scope_safety"}):
        db.add(draft)
        for check in draft.guardrail_report:
            db.add(GuardrailCheck(draft_id=draft.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
        db.commit()
        advice = {
            "totals": "correct the line quantities or discount and save the draft",
            "catalogue": "select a real catalogue SKU for every line",
            "rate_card": "save the draft again to refresh catalogue rates",
            "stock": "reduce the affected quantity to available stock or swap to the listed alternative",
            "deadline": "confirm or change the requested deadline using Edit",
            "prompt_injection": "review the customer request and remove unsafe instructions",
            "scope_safety": "keep this case to a catalogue based quote for this shop",
        }
        failures = [f"{check['detail']} Owner action: {advice.get(check['name'], 'review and edit the draft')}" for check in draft.guardrail_report if not check["passed"] and check["name"] in advice]
        log_agent(db, enquiry.id, "approval", "block_accept", "; ".join(failures))
        db.commit()
        raise HTTPException(409, "Cannot accept yet. " + " ".join(failures))
    for check in draft.guardrail_report:
        db.add(GuardrailCheck(draft_id=draft.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
    draft.status = DraftStatus.accepted
    enquiry.status = EnquiryStatus.sent
    customer = db.get(Customer, enquiry.customer_id) if enquiry.customer_id else None
    if customer and settings.telegram_bot_token:
        try:
            await send_approved_quote(customer.telegram_id, format_customer_quote(draft))
        except Exception as exc:
            raise HTTPException(502, "Quote was approved but Telegram delivery failed; retry acceptance after checking the bot connection.") from exc
    db.add(Reminder(target=ReminderTarget.owner, kind="quote_followup", due_at=utcnow()+timedelta(hours=24), enquiry_id=enquiry.id, customer_id=enquiry.customer_id, note="Follow up on accepted quote"))
    delivery_note = format_customer_quote(draft)
    db.add(Message(enquiry_id=enquiry.id, sender=Sender.bot, content=delivery_note))
    log_agent(db, enquiry.id, "approval", "accept_and_send", "Owner accepted the draft; only now was the quote sent to the customer.")
    db.commit()
    db.refresh(draft); db.refresh(enquiry)
    return {"draft": _serialize(draft), "enquiry_status": enquiry.status.value, "message": "Quote sent and 24-hour follow-up scheduled."}


@app.post("/api/drafts/{draft_id}/edit", dependencies=[Depends(api_key)])
def edit_draft(draft_id: int, body: DraftEdit, db: Session = Depends(get_session)):
    draft = get_draft(db, draft_id)
    if draft.status not in {DraftStatus.pending, DraftStatus.edited}:
        raise HTTPException(409, f"Draft in {draft.status.value} state cannot be edited")
    enquiry = db.get(Enquiry, draft.enquiry_id)
    if body.deadline_text is not None:
        enquiry.deadline_text = body.deadline_text.strip() or None
        enquiry.deadline_confirmed = False
    if body.deadline_confirmed is not None:
        if body.deadline_confirmed and not enquiry.deadline_text:
            raise HTTPException(422, "Add the confirmed deadline text before confirming it")
        enquiry.deadline_confirmed = body.deadline_confirmed
    original_messages = db.exec(select(Message).where(Message.enquiry_id == enquiry.id, Message.sender == Sender.customer).order_by(Message.created_at)).all()
    source_text = "\n".join(message.content for message in original_messages)
    shop = db.get(Shop, 1) or Shop()
    catalogue = list(db.exec(select(CatalogueItem)).all())
    by_sku = {item.sku: item for item in catalogue}
    requested_lines = body.lines or [dict(line, quantity=body.quantities.get(line["sku"], line["quantity"])) for line in draft.lines]
    lines: list[dict[str, Any]] = []
    for requested in requested_lines:
        item = by_sku.get(str(requested.get("sku", "")))
        try:
            quantity = float(requested.get("quantity", 0))
        except (TypeError, ValueError) as exc:
            raise HTTPException(422, "Each line requires a numeric quantity") from exc
        if item is None or quantity <= 0:
            raise HTTPException(422, "Each line requires a real catalogue SKU and positive quantity")
        lines.append({"sku": item.sku, "name": item.name, "quantity": quantity, "unit": item.unit, "rate": float(item.rate)})
    subtotal, gst, total = compute_totals(lines, shop.gst_rate, body.discount_percent)
    checks = run_guardrails(lines, subtotal, gst, total, shop.gst_rate, catalogue, enquiry.deadline_confirmed,
                            source_text, body.discount_percent, enquiry.deadline_text)
    remaining_alternatives = [alternative for alternative in draft.alternatives
                              if any(line["sku"] == alternative.get("requested_sku")
                                     and float(line["quantity"]) > float(by_sku[alternative["requested_sku"]].stock)
                                     for line in lines if alternative.get("requested_sku") in by_sku)]
    edited = Draft(enquiry_id=enquiry.id, version=draft.version+1, lines=lines, subtotal=subtotal, gst=gst,
                   total=total, packing_list=[f"{x['quantity']:g} {x['unit']} {x['name']}" for x in lines],
                   alternatives=remaining_alternatives, guardrail_report=checks, discount_percent=body.discount_percent,
                   status=DraftStatus.edited)
    db.add(edited); db.flush()
    for check in checks:
        db.add(GuardrailCheck(draft_id=edited.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
    log_agent(db, enquiry.id, "guardrail", "recheck_owner_edit", "Owner edit was repriced from catalogue rates and guardrails were rerun.")
    log_agent(db, enquiry.id, "approval", "owner_resolved_draft", "Owner action saved; the draft was rebuilt and each guardrail was rerun.")
    db.commit()
    db.refresh(edited)
    return {"draft": _serialize(edited), "guardrail_report": checks}


@app.post("/api/drafts/{draft_id}/reject", dependencies=[Depends(api_key)])
def reject_draft(draft_id: int, body: RejectIn, db: Session = Depends(get_session)):
    draft = get_draft(db, draft_id)
    if draft.status not in {DraftStatus.pending, DraftStatus.edited}:
        raise HTTPException(409, f"Draft in {draft.status.value} state cannot be rejected")
    enquiry = db.get(Enquiry, draft.enquiry_id)
    draft.status = DraftStatus.rejected
    enquiry.status = EnquiryStatus.awaiting_approval
    if body.reason:
        db.add(Message(enquiry_id=enquiry.id, sender=Sender.owner, content=f"Rejected: {body.reason}"))
    shop = db.get(Shop, 1) or Shop()
    catalogue = list(db.exec(select(CatalogueItem)).all())
    source_messages = db.exec(select(Message).where(Message.enquiry_id == enquiry.id, Message.sender == Sender.customer)).all()
    checks = run_guardrails(draft.lines, draft.subtotal, draft.gst, draft.total, shop.gst_rate,
                            catalogue, enquiry.deadline_confirmed, " ".join(m.content for m in source_messages), draft.discount_percent, enquiry.deadline_text)
    replacement = Draft(enquiry_id=enquiry.id, version=draft.version + 1, lines=draft.lines,
                        subtotal=draft.subtotal, gst=draft.gst, total=draft.total,
                        packing_list=draft.packing_list, alternatives=draft.alternatives,
                        guardrail_report=checks, discount_percent=draft.discount_percent,
                        status=DraftStatus.pending)
    db.add(replacement); db.flush()
    for check in replacement.guardrail_report:
        db.add(GuardrailCheck(draft_id=replacement.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
    log_agent(db, enquiry.id, "approval", "replace_rejected_draft", "Owner requested a replacement; created a new version for review." + (f" Reason: {body.reason}" if body.reason else ""))
    db.commit()
    db.refresh(draft); db.refresh(enquiry); db.refresh(replacement)
    return {"draft": _serialize(draft), "replacement_draft": _serialize(replacement), "enquiry_status": enquiry.status.value}


@app.get("/api/catalogue", dependencies=[Depends(api_key)])
def catalogue(db: Session = Depends(get_session)):
    return [_serialize(i) for i in db.exec(select(CatalogueItem).order_by(CatalogueItem.name)).all()]


@app.post("/api/catalogue", dependencies=[Depends(api_key)])
def create_catalogue_item(body: CatalogueIn, db: Session = Depends(get_session)):
    if db.exec(select(CatalogueItem).where(CatalogueItem.sku == body.sku)).first():
        raise HTTPException(409, "SKU already exists")
    item = CatalogueItem(**body.model_dump()); db.add(item); db.commit(); db.refresh(item)
    return _serialize(item)


@app.patch("/api/catalogue/{item_id}", dependencies=[Depends(api_key)])
def patch_catalogue_item(item_id: int, body: dict[str, Any], db: Session = Depends(get_session)):
    item = db.get(CatalogueItem, item_id)
    if not item: raise HTTPException(404, "Catalogue item not found")
    allowed = set(CatalogueIn.model_fields)
    for key, value in body.items():
        if key not in allowed: raise HTTPException(400, f"Unknown field: {key}")
        setattr(item, key, value)
    db.add(item); db.commit(); db.refresh(item); return _serialize(item)


@app.delete("/api/catalogue/{item_id}", dependencies=[Depends(api_key)])
def delete_catalogue_item(item_id: int, db: Session = Depends(get_session)):
    item = db.get(CatalogueItem, item_id)
    if not item: raise HTTPException(404, "Catalogue item not found")
    db.delete(item); db.commit(); return {"deleted": item_id}


@app.post("/api/catalogue/import", dependencies=[Depends(api_key)])
async def import_catalogue(file: UploadFile = File(...), db: Session = Depends(get_session)):
    try:
        rows = csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig")))
        count = 0
        for row in rows:
            item = CatalogueItem(sku=row["sku"], name=row["name"], aliases=[x.strip() for x in row.get("aliases", "").split("|") if x.strip()],
                                 unit=row.get("unit") or "piece", rate=float(row["rate"]), stock=float(row.get("stock") or 0),
                                 low_stock_threshold=float(row.get("low_stock_threshold") or 5), category=row.get("category") or "general")
            existing = db.exec(select(CatalogueItem).where(CatalogueItem.sku == item.sku)).first()
            if existing:
                for k, v in item.model_dump(exclude={"id"}).items(): setattr(existing, k, v)
            else: db.add(item)
            count += 1
        db.commit(); return {"imported": count}
    except (ValueError, KeyError, UnicodeDecodeError) as exc:
        raise HTTPException(400, f"Invalid catalogue CSV: {exc}") from exc


@app.get("/api/standing-orders", dependencies=[Depends(api_key)])
def standing_orders(db: Session = Depends(get_session)):
    return [_serialize(x) for x in db.exec(select(StandingOrder)).all()]


@app.post("/api/standing-orders", dependencies=[Depends(api_key)])
def create_standing_order(body: StandingOrderIn, db: Session = Depends(get_session)):
    order = StandingOrder(customer_id=body.customer_id, items=body.items, weekday=body.weekday,
                          next_run=(body.next_run.date() if body.next_run else utcnow().date()), active=body.active)
    db.add(order); db.commit(); db.refresh(order); return _serialize(order)


@app.patch("/api/standing-orders/{order_id}", dependencies=[Depends(api_key)])
def patch_standing_order(order_id: int, body: dict[str, Any], db: Session = Depends(get_session)):
    order = db.get(StandingOrder, order_id)
    if not order: raise HTTPException(404, "Standing order not found")
    for key, value in body.items():
        if key not in {"items", "weekday", "next_run", "active"}: raise HTTPException(400, f"Unknown field: {key}")
        if key == "next_run" and isinstance(value, str): value = datetime.fromisoformat(value).date()
        setattr(order, key, value)
    db.add(order); db.commit(); db.refresh(order); return _serialize(order)


@app.post("/api/standing-orders/{order_id}/runs/{run_id}/{action}", dependencies=[Depends(api_key)])
async def standing_order_run(order_id: int, run_id: str, action: str, db: Session = Depends(get_session)):
    if action not in {"accept", "edit", "skip"}: raise HTTPException(404, "Action must be accept, edit, or skip")
    order = db.get(StandingOrder, order_id)
    if not order: raise HTTPException(404, "Standing order not found")
    source = f"standing_order:{order.id}:{run_id}"
    enquiry = db.exec(select(Enquiry).where(Enquiry.source == source)).first()
    if action in {"accept", "edit", "skip"} and not enquiry:
        raise HTTPException(409, "This standing-order run has not been staged yet")
    if action == "accept" and enquiry:
        draft = db.exec(select(Draft).where(Draft.enquiry_id == enquiry.id).order_by(Draft.version.desc())).first()
        if not draft: raise HTTPException(409, "Standing-order run has no draft")
        await accept_draft(draft.id, db)
        packing = ", ".join(draft.packing_list)
        add_reminder_once(db, Reminder(target=ReminderTarget.owner, kind="wholesaler_dispatch",
            due_at=utcnow(), enquiry_id=enquiry.id, customer_id=order.customer_id,
            note=f"Standing order #{order.id} accepted. Pack and dispatch: {packing}",
            schedule_key=f"wholesaler-dispatch:{order.id}:{run_id}"))
    elif action == "skip" and enquiry:
        enquiry.status = EnquiryStatus.rejected
        for draft in db.exec(select(Draft).where(Draft.enquiry_id == enquiry.id)).all():
            draft.status = DraftStatus.rejected; db.add(draft)
        db.add(enquiry)
    order.status_this_week = "accepted" if action == "accept" else "skipped" if action == "skip" else "pending"
    db.add(order); db.commit(); db.refresh(order)
    return {"order_id": order_id, "run_id": run_id, "status": action, "message": "Run recorded; fulfilment always requires owner review."}


@app.get("/api/reminders", dependencies=[Depends(api_key)])
def reminders(db: Session = Depends(get_session)):
    return [_serialize(x) for x in db.exec(select(Reminder).order_by(Reminder.due_at)).all()]


@app.post("/api/reminders", dependencies=[Depends(api_key)])
def create_reminder(body: ReminderIn, db: Session = Depends(get_session)):
    item = Reminder(**body.model_dump()); db.add(item); db.commit(); db.refresh(item); return _serialize(item)


@app.patch("/api/reminders/{reminder_id}", dependencies=[Depends(api_key)])
def patch_reminder(reminder_id: int, body: dict[str, Any], db: Session = Depends(get_session)):
    item = db.get(Reminder, reminder_id)
    if not item: raise HTTPException(404, "Reminder not found")
    for k, v in body.items():
        if k not in {"done", "due_at", "note", "kind", "target"}: raise HTTPException(400, f"Unknown field: {k}")
        setattr(item, k, v)
    db.add(item); db.commit(); db.refresh(item); return _serialize(item)


@app.post("/api/demo/runs", dependencies=[Depends(api_key)])
def start_demo(body: dict[str, str], db: Session = Depends(get_session)):
    mode = body.get("mode", "quotepilot")
    if mode not in {"manual", "quotepilot"}: raise HTTPException(400, "mode must be manual or quotepilot")
    run = DemoRun(mode=mode); db.add(run); db.commit(); db.refresh(run); return _serialize(run)


@app.post("/api/demo/runs/{run_id}/stop", dependencies=[Depends(api_key)])
def stop_demo(run_id: int, body: dict[str, float] | None = None, db: Session = Depends(get_session)):
    run = db.get(DemoRun, run_id)
    if not run: raise HTTPException(404, "Demo run not found")
    run.stopped_at = utcnow(); run.errors = int((body or {}).get("errors", run.errors)); run.completed_quotes = int((body or {}).get("completed_quotes", run.completed_quotes)); run.time_saved_minutes = float((body or {}).get("time_saved_minutes", run.time_saved_minutes)); db.add(run); db.commit(); db.refresh(run); return _serialize(run)


@app.get("/api/demo/runs", dependencies=[Depends(api_key)])
def demo_runs(db: Session = Depends(get_session)):
    runs = list(db.exec(select(DemoRun).order_by(DemoRun.started_at.desc())).all())
    return {"runs": [_serialize(x) for x in runs], "comparison": {mode: {"runs": sum(1 for x in runs if x.mode == mode), "errors": sum(x.errors for x in runs if x.mode == mode), "time_saved_minutes": sum(x.time_saved_minutes for x in runs if x.mode == mode)} for mode in ("manual", "quotepilot")}}


@app.get("/api/settings", dependencies=[Depends(api_key)])
def get_shop_settings(db: Session = Depends(get_session)):
    shop = db.get(Shop, 1) or Shop(); return {**_serialize(shop), "session_minutes": settings.session_minutes}


@app.patch("/api/settings", dependencies=[Depends(api_key)])
def patch_shop_settings(body: SettingsPatch, db: Session = Depends(get_session)):
    shop = db.get(Shop, 1) or Shop()
    values = body.model_dump(exclude_unset=True)
    for key in ("name", "mode", "gst_rate", "languages"):
        if key in values: setattr(shop, key, values.pop(key))
    shop.settings = {**shop.settings, **values}
    db.add(shop); db.commit(); db.refresh(shop); return {**_serialize(shop), "session_minutes": shop.settings.get("session_minutes", settings.session_minutes)}


@app.get("/api/events", dependencies=[Depends(api_key)])
async def sse_events():
    async def stream():
        yield "event: connected\ndata: {}\n\n"
        while True:
            try: payload = await asyncio.wait_for(events.get(), timeout=20)
            except asyncio.TimeoutError: yield ": keep-alive\n\n"
            else: yield f"data: {payload}\n\n"
    return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/simulate/customer-message", dependencies=[Depends(api_key)])
async def simulate_customer_message(body: EnquiryIn, db: Session = Depends(get_session)):
    customer = db.exec(select(Customer).where(Customer.telegram_id == body.telegram_id)).first()
    if not customer:
        customer = Customer(telegram_id=body.telegram_id, name=body.customer_name); db.add(customer); db.flush()
    now = utcnow()
    latest_session = db.exec(select(SessionRecord).where(SessionRecord.customer_id == customer.id).order_by(SessionRecord.started_at.desc())).first()
    shop = db.get(Shop, 1) or Shop()
    shop_settings = shop.settings or {}
    session_minutes = int(shop_settings.get("session_minutes", settings.session_minutes))
    access = session_manager.admit(customer, latest_session, body.message, session_minutes=session_minutes,
                                   daily_cap=settings.daily_message_cap, cooldown_seconds=settings.spam_cooldown_seconds, now=now)
    if not access.allowed and not access.soft_landing:
        raise HTTPException(429, access.reason)
    enquiry = db.get(Enquiry, body.enquiry_id) if body.enquiry_id else db.exec(
        select(Enquiry).where(Enquiry.customer_id == customer.id,
                              Enquiry.status.in_([EnquiryStatus.needs_details, EnquiryStatus.awaiting_approval]))
        .order_by(Enquiry.created_at.desc())).first()
    if enquiry and enquiry.customer_id != customer.id:
        raise HTTPException(404, "Enquiry not found")
    route = orchestrator_agent.route_customer_message(enquiry)
    if not route.accept_message:
        raise HTTPException(409, route.reason)
    if not route.reuse_enquiry:
        enquiry = Enquiry(customer_id=customer.id, status=EnquiryStatus.new, source="simulate")
        db.add(enquiry); db.flush()
    log_agent(db, enquiry.id, "orchestrator", "route_customer_message", route.reason)
    msg = Message(enquiry_id=enquiry.id, sender=Sender.customer, type=body.message_type, content=body.message)
    db.add(msg)
    original_messages = db.exec(select(Message).where(Message.enquiry_id == enquiry.id, Message.sender == Sender.customer).order_by(Message.created_at)).all()
    full_text = "\n".join(m.content for m in original_messages)
    extracted = await intake_agent.run(full_text, shop.mode.value, body.message_type.value) if access.allowed else intake_agent.run_offline(full_text, shop.mode.value)
    draft = make_draft(db, enquiry, full_text, extracted=extracted)
    session_exhausted = access.soft_landing
    active = access.session
    if session_exhausted:
        enquiry.status = EnquiryStatus.needs_details
        db.add(Message(enquiry_id=enquiry.id, sender=Sender.bot, content=access.reason))
        add_reminder_once(db, Reminder(target=ReminderTarget.owner, kind="session_followup", due_at=now, enquiry_id=enquiry.id,
                        customer_id=customer.id, note="Customer session or token allowance ended; follow up on the saved request.",
                        schedule_key=f"session-followup:{enquiry.id}:{now.date()}"))
    if active:
        db.add(active)
    db.add(customer); db.commit(); db.refresh(enquiry); db.refresh(draft)
    bot_reply = db.exec(select(Message).where(Message.enquiry_id == enquiry.id, Message.sender == Sender.bot).order_by(Message.created_at.desc())).first()
    payload = {"event": "enquiry.created", "enquiry_id": enquiry.id, "draft_id": draft.id, "status": enquiry.status.value}
    try: events.put_nowait(json.dumps(payload))
    except asyncio.QueueFull: pass
    session_expiry = active.expires_at if active else None
    if session_expiry and session_expiry.tzinfo is None:
        session_expiry = session_expiry.replace(tzinfo=timezone.utc)
    minutes_left = max(0, math.ceil((session_expiry - utcnow()).total_seconds() / 60)) if session_expiry else 0
    return {"enquiry": _serialize(enquiry), "draft": _serialize(draft), "session": {"expires_at": session_expiry.isoformat() if session_expiry else None, "minutes_left": minutes_left, "tokens_remaining": customer.tokens_remaining},
            "customer_reply": bot_reply.content if bot_reply else "Your request is saved for shop owner review.",
            "owner_approval_required": True, "soft_landing": session_exhausted}


@app.get("/api/sessions/{telegram_id}", dependencies=[Depends(api_key)])
def session_status(telegram_id: str, db: Session = Depends(get_session)):
    customer = db.exec(select(Customer).where(Customer.telegram_id == telegram_id)).first()
    if not customer: raise HTTPException(404, "Customer not found")
    record = db.exec(select(SessionRecord).where(SessionRecord.customer_id == customer.id).order_by(SessionRecord.started_at.desc())).first()
    if not record: raise HTTPException(404, "Session not found")
    expiry = record.expires_at.replace(tzinfo=timezone.utc) if record.expires_at.tzinfo is None else record.expires_at
    return {"active": expiry > utcnow(), "expires_at": expiry, "tokens_used": record.tokens_used, "tokens_remaining": customer.tokens_remaining}


@app.post("/api/customers/{customer_id}/tokens", dependencies=[Depends(api_key)])
def top_up_customer_tokens(customer_id: int, body: dict[str, int], db: Session = Depends(get_session)):
    customer = db.get(Customer, customer_id)
    if not customer: raise HTTPException(404, "Customer not found")
    amount = body.get("amount", 0)
    if amount <= 0 or amount > 10_000_000: raise HTTPException(422, "amount must be between 1 and 10000000")
    customer.tokens_remaining += amount
    db.add(customer); db.commit(); db.refresh(customer)
    return {"customer_id": customer.id, "tokens_remaining": customer.tokens_remaining}

