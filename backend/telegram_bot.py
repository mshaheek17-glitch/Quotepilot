"""Optional aiogram long-polling adapter. Set credentials in .env to enable it."""
import asyncio
import logging
from io import BytesIO
import math
import re

from aiogram import Bot, Dispatcher, F
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import Command
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from fastapi import HTTPException
from sqlmodel import Session, select

from quotepilot.config import get_settings
from quotepilot.database import create_db_and_tables, engine
from quotepilot.main import DraftEdit, RejectIn, accept_draft, edit_draft, log_agent, make_draft, reject_draft
from quotepilot.agents import extract_request, extract_request_with_llm, match_catalogue
from quotepilot.agent_system import ApprovalAgent, OrchestratorAgent, SessionManager
from quotepilot.agent_system.demo_photo_reader import extract_photo_text
from quotepilot.agent_system.media import ClaudeHandwritingVision, OpenAISpeechToText
from quotepilot.models import (CatalogueItem, Customer, Draft, Enquiry, EnquiryStatus, Shop, StandingOrder,
                               Message as StoredMessage, MessageType, Reminder, ReminderTarget, Sender,
                               SessionRecord, utcnow)

cfg = get_settings()
logger = logging.getLogger("quotepilot.telegram")
bot = Bot(cfg.telegram_bot_token) if cfg.telegram_bot_token else None
dp = Dispatcher()
pending_edits: dict[int, int] = {}
orchestrator = OrchestratorAgent()
session_manager = SessionManager()
approval_agent = ApprovalAgent()


async def acknowledge_callback(callback: CallbackQuery, text: str = "", *, show_alert: bool = False) -> bool:
    """Acknowledge live taps before doing work; expired inline buttons must not mutate drafts."""
    try:
        await callback.answer(text, show_alert=show_alert)
        return True
    except TelegramBadRequest as exc:
        message = str(exc).lower()
        if "query is too old" in message or "query id is invalid" in message:
            logger.info("Ignoring expired callback query; no action was applied.")
            return False
        raise


def draft_card(draft: Draft) -> str:
    rows = [f"{x['quantity']:g} {x['unit']} {x['name']} × ₹{x['rate']:.2f} = ₹{x['quantity']*x['rate']:.2f}" for x in draft.lines]
    warnings = [x["detail"] for x in draft.guardrail_report if not x["passed"]]
    alternatives = [f"Option: swap {x['requested_name']} (stock {x.get('requested_stock', 0):g}) for {x['name']} "
                    f"(₹{x['rate']:.2f}/{x['unit']}, stock {x.get('stock_available', 0):g}, "
                    f"{x['price_difference']:+.2f} per {x['unit']}). Only offered after owner approval."
                    for x in draft.alternatives]
    return ("QuotePilot approval required\n" + ("\n".join(rows) or "No catalogue match yet") +
            f"\nSubtotal ₹{draft.subtotal:.2f} | GST ₹{draft.gst:.2f} | Total ₹{draft.total:.2f}" +
            ("\nGuardrail failures: " + "; ".join(warnings) if warnings else "\nGuardrails: all checks passed.") +
            ("\n" + "\n".join(alternatives) if alternatives else ""))


def draft_keyboard(draft: Draft) -> InlineKeyboardMarkup:
    blocked = any(not check["passed"] for check in draft.guardrail_report
                  if check["name"] in {"totals", "catalogue", "rate_card", "stock", "deadline", "prompt_injection", "scope_safety"})
    buttons = []
    if not blocked:
        buttons.append(InlineKeyboardButton(text="Accept", callback_data=f"accept:{draft.id}"))
    buttons.extend([InlineKeyboardButton(text="Edit", callback_data=f"edit:{draft.id}"),
                    InlineKeyboardButton(text="Reject", callback_data=f"reject:{draft.id}")])
    rows = [buttons]
    if any(check["name"] == "deadline" and not check["passed"] for check in draft.guardrail_report):
        rows.append([InlineKeyboardButton(text="Confirm deadline", callback_data=f"deadline:{draft.id}")])
    if draft.alternatives:
        rows.append([InlineKeyboardButton(text="Offer alternative", callback_data=f"offeralt:{draft.id}")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


@dp.message(Command("start"))
async def start(message: Message) -> None:
    inputs = ["text"]
    if cfg.openai_api_key or cfg.mock_voice_transcript:
        inputs.append("voice note (transcription configured)")
    inputs.append("a bundled demo photo as a file")
    if cfg.anthropic_api_key:
        inputs.append("another photo of your list (image reading configured)")
    await message.answer(f"Namaste! Send your order as {' or '.join(inputs)}. A shop owner reviews every quote before it is sent.")


@dp.message(Command("help"))
async def help_command(message: Message) -> None:
    await message.answer("Send your order or list. Use /status to check your latest request and /mylist for saved standing orders.")


@dp.message(Command("status"))
async def status(message: Message) -> None:
    with Session(engine) as db:
        customer = db.exec(select(Customer).where(Customer.telegram_id == str(message.from_user.id))).first()
        if not customer:
            await message.answer("No requests found yet."); return
        enquiry = db.exec(select(Enquiry).where(Enquiry.customer_id == customer.id).order_by(Enquiry.created_at.desc())).first()
        await message.answer(f"Latest request: {enquiry.status.value if enquiry else 'none'}")


@dp.message(Command("mylist"))
async def mylist(message: Message) -> None:
    with Session(engine) as db:
        customer = db.exec(select(Customer).where(Customer.telegram_id == str(message.from_user.id))).first()
        orders = db.exec(select(StandingOrder).where(StandingOrder.customer_id == customer.id)).all() if customer else []
        await message.answer("No standing orders saved." if not orders else "Saved orders: " + " | ".join(", ".join(x['sku'] for x in o.items) for o in orders))


async def process_incoming(message: Message, text: str, message_type: MessageType = MessageType.text) -> None:
    with Session(engine) as db:
        customer = db.exec(select(Customer).where(Customer.telegram_id == str(message.from_user.id))).first()
        if not customer:
            customer = Customer(telegram_id=str(message.from_user.id), name=message.from_user.full_name or "Customer")
            db.add(customer); db.flush()
        latest_session = db.exec(select(SessionRecord).where(SessionRecord.customer_id == customer.id)
                                 .order_by(SessionRecord.started_at.desc())).first()
        shop = db.get(Shop, 1)
        shop_settings = shop.settings if shop else {}
        session_minutes = int(shop_settings.get("session_minutes", cfg.session_minutes))
        open_enquiry = db.exec(select(Enquiry).where(Enquiry.customer_id == customer.id,
            Enquiry.status.in_([EnquiryStatus.needs_details, EnquiryStatus.awaiting_approval]))
            .order_by(Enquiry.created_at.desc())).first()
        mode = shop.mode.value if shop else "kirana"
        previous_messages = db.exec(select(StoredMessage).where(StoredMessage.enquiry_id == open_enquiry.id,
            StoredMessage.sender == Sender.customer).order_by(StoredMessage.created_at)).all() if open_enquiry else []
        preflight_text = "\n".join([*(item.content for item in previous_messages), text])
        preflight = extract_request(preflight_text, mode)
        catalogue = list(db.exec(select(CatalogueItem)).all())
        understood = any(match_catalogue(str(item["query"]), catalogue)[1] >= 62 for item in preflight.items)
        access = session_manager.admit(customer, latest_session, text, session_minutes=session_minutes,
                                       daily_cap=cfg.daily_message_cap, cooldown_seconds=cfg.spam_cooldown_seconds,
                                       charge_tokens=understood)
        if not access.allowed and not access.soft_landing:
            await message.answer(access.reason)
            return
        route = orchestrator.route_customer_message(open_enquiry)
        if route.reuse_enquiry and route.accept_message:
            enquiry = open_enquiry
        else:
            enquiry = Enquiry(customer_id=customer.id, language=customer.language)
            db.add(enquiry); db.flush()
        customer_message = StoredMessage(enquiry_id=enquiry.id, sender=Sender.customer, type=message_type, content=text)
        db.add(customer_message)
        db.flush()
        reply_after_id = customer_message.id or 0
        prior_messages = db.exec(select(StoredMessage).where(StoredMessage.enquiry_id == enquiry.id, StoredMessage.sender == Sender.customer).order_by(StoredMessage.created_at)).all()
        full_text = "\n".join(item.content for item in prior_messages)
        extracted = await extract_request_with_llm(full_text, mode, message_type.value) if access.allowed else None
        prior_draft = db.exec(select(Draft).where(Draft.enquiry_id == enquiry.id)
                              .order_by(Draft.version.desc())).first()
        accepted_alternative = None
        if prior_draft and prior_draft.alternatives:
            candidate = prior_draft.alternatives[0]
            offered_in_chat = db.exec(select(StoredMessage).where(
                StoredMessage.enquiry_id == enquiry.id,
                StoredMessage.sender == Sender.bot,
                StoredMessage.content.contains(candidate["requested_name"]),
                StoredMessage.content.contains(candidate["name"]),
                StoredMessage.content.contains("out of stock"),
            )).first()
            affirmative = bool(re.fullmatch(
                r"\s*(yes|yeah|yep|ok|okay|sure|haan|ಹೌದು|ஆம்|అవును)[.! ]*\s*", text, re.I,
            ))
            explicit_choice = candidate["name"].casefold() in text.casefold()
            if (prior_draft.alternative_offer_sent or offered_in_chat) and (affirmative or explicit_choice):
                accepted_alternative = candidate
        draft = make_draft(db, enquiry, full_text, extracted=extracted, customer_reply=text)
        if access.soft_landing:
            enquiry.status = EnquiryStatus.needs_details
            db.add(StoredMessage(enquiry_id=enquiry.id, sender=Sender.bot, content=access.reason))
            schedule_key = f"session-followup:{enquiry.id}:{utcnow().date()}"
            exists = db.exec(select(Reminder).where(Reminder.schedule_key == schedule_key)).first()
            if not exists:
                db.add(Reminder(target=ReminderTarget.owner, kind="session_followup", due_at=utcnow(), enquiry_id=enquiry.id,
                                customer_id=customer.id, note=access.reason, schedule_key=schedule_key))
        if access.session:
            db.add(access.session)
        db.add(customer)
        db.flush()
        decision = approval_agent.decide(customer=customer, total=draft.total, settings=shop_settings,
            guardrail_checks=draft.guardrail_report, alternatives=draft.alternatives,
            discount_percent=draft.discount_percent, is_fully_qualified=enquiry.status == EnquiryStatus.awaiting_approval)
        log_agent(db, enquiry.id, "approval", "require_owner_review", "This Telegram quote requires an explicit owner Accept action regardless of autonomy settings. " + decision.reason)
        db.flush()
        bot_replies = db.exec(select(StoredMessage).where(
            StoredMessage.enquiry_id == enquiry.id,
            StoredMessage.sender == Sender.bot,
            StoredMessage.id > reply_after_id,
        ).order_by(StoredMessage.id)).all()
        bot_reply_texts = [reply.content for reply in bot_replies]
        if accepted_alternative and any(line["sku"] == accepted_alternative["sku"] for line in draft.lines):
            # Send one consolidated customer message with the updated, still-pending draft bill.
            for reply in bot_replies:
                db.delete(reply)
            bill_lines = "\n".join(
                f"{line['quantity']:g} {line['unit']} {line['name']} × ₹{line['rate']:.2f} = ₹{line['quantity'] * line['rate']:.2f}"
                for line in draft.lines
            )
            confirmation = (
                f"Added {accepted_alternative['name']} to your draft.\n\n"
                f"Draft bill (owner approval pending)\n{bill_lines}\n"
                f"Subtotal ₹{draft.subtotal:.2f} | GST ₹{draft.gst:.2f} | Total ₹{draft.total:.2f}\n\n"
                "The shop owner will review this draft before a quote is sent."
            )
            db.add(StoredMessage(enquiry_id=enquiry.id, sender=Sender.bot, content=confirmation))
            bot_reply_texts = [confirmation]
        db.commit()
        db.refresh(draft); db.refresh(enquiry)
        if bot and cfg.owner_telegram_chat_id:
            await bot.send_message(int(cfg.owner_telegram_chat_id), draft_card(draft), reply_markup=draft_keyboard(draft))
        customer_replies = bot_reply_texts
        if not customer_replies:
            customer_replies.append("I’ve saved this request for the shop owner to review. Nothing is sent as a quote until they approve it.")
        if access.allowed and access.session:
            expiry = access.session.expires_at
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=utcnow().tzinfo)
            remaining = max(0, math.ceil((expiry - utcnow()).total_seconds() / 60))
            customer_replies[-1] += f"\n\nYour active session has about {remaining} min left."
    await message.answer("\n\n".join(customer_replies))


async def record_media_failure(message: Message, message_type: MessageType, reason: str,
                               customer_reply: str, failure_type: str) -> None:
    """Persist a typed media failure and notify the owner without consuming session tokens."""
    with Session(engine) as db:
        customer = db.exec(select(Customer).where(Customer.telegram_id == str(message.from_user.id))).first()
        if not customer:
            customer = Customer(telegram_id=str(message.from_user.id), name=message.from_user.full_name or "Customer")
            db.add(customer); db.flush()
        enquiry = db.exec(select(Enquiry).where(Enquiry.customer_id == customer.id,
            Enquiry.status.in_([EnquiryStatus.needs_details, EnquiryStatus.awaiting_approval]))
            .order_by(Enquiry.created_at.desc())).first()
        if not enquiry:
            enquiry = Enquiry(customer_id=customer.id, status=EnquiryStatus.needs_details)
            db.add(enquiry); db.flush()
        db.add(StoredMessage(enquiry_id=enquiry.id, sender=Sender.customer, type=message_type,
                             content=f"[{message_type.value} received; {failure_type}]") )
        db.add(StoredMessage(enquiry_id=enquiry.id, sender=Sender.bot, content=customer_reply))
        log_agent(db, enquiry.id, "media_intake", failure_type, reason)
        key = f"media-failure:{enquiry.id}:{failure_type}:{utcnow().date()}"
        if not db.exec(select(Reminder).where(Reminder.schedule_key == key)).first():
            db.add(Reminder(target=ReminderTarget.owner, kind=failure_type, due_at=utcnow(),
                            enquiry_id=enquiry.id, customer_id=customer.id, note=reason, schedule_key=key))
        db.commit()
        enquiry_id = enquiry.id
    await message.answer(customer_reply)
    if bot and cfg.owner_telegram_chat_id:
        await bot.send_message(int(cfg.owner_telegram_chat_id), f"QuotePilot case #{enquiry_id}: {reason}")


@dp.message(Command("cancel"))
async def cancel_edit(message: Message) -> None:
    if str(message.from_user.id) != str(cfg.owner_telegram_chat_id):
        await message.answer("Only the shop owner can cancel a draft edit.")
        return
    if pending_edits.pop(message.from_user.id, None) is None:
        await message.answer("There is no draft edit waiting for a reply.")
        return
    await message.answer("Draft edit cancelled. Send a new order as a normal message, or use /help.")


@dp.message(F.text)
async def incoming_text(message: Message) -> None:
    if str(message.from_user.id) == str(cfg.owner_telegram_chat_id) and message.from_user.id in pending_edits:
        qty_match = re.search(r"\bqty\s+([A-Za-z0-9_-]+\s+)?([0-9]+(?:\.[0-9]+)?)", message.text or "", re.I)
        discount_match = re.search(r"\bdiscount\s+([0-9]+(?:\.[0-9]+)?)\s*%?", message.text or "", re.I)
        swap_match = re.search(r"\bswap\s+([A-Za-z0-9_-]+)\s+([A-Za-z0-9_-]+)", message.text or "", re.I)
        deadline_match = re.search(r"\bdeadline\s+(confirm|.+)$", message.text or "", re.I)
        if not any((qty_match, discount_match, swap_match, deadline_match)):
            await message.answer("Send `qty SKU 3`, `swap OLD_SKU NEW_SKU`, `deadline confirm`, `deadline Friday`, or `discount 5%`. Use /cancel to leave edit mode.", parse_mode="Markdown")
            return
        draft_id = pending_edits.pop(message.from_user.id)
        with Session(engine) as db:
            draft = db.get(Draft, draft_id)
            if not draft:
                await message.answer("That draft is no longer available."); return
            quantities: dict[str, float] = {}
            lines = [dict(line) for line in draft.lines]
            if qty_match:
                sku = (qty_match.group(1) or "").strip()
                if not sku and draft.lines:
                    sku = draft.lines[0]["sku"]
                if sku:
                    quantities[sku] = float(qty_match.group(2))
            if swap_match:
                old_sku, new_sku = swap_match.group(1), swap_match.group(2)
                for line in lines:
                    if line["sku"].casefold() == old_sku.casefold():
                        line["sku"] = new_sku
            result = edit_draft(draft_id, DraftEdit(quantities=quantities,
                                   lines=lines if swap_match else None,
                                   discount_percent=float(discount_match.group(1)) if discount_match else draft.discount_percent,
                                   deadline_confirmed=True if deadline_match and deadline_match.group(1).casefold() == "confirm" else None,
                                   deadline_text=(deadline_match.group(1) if deadline_match and deadline_match.group(1).casefold() != "confirm" else None)), db)
            updated = db.get(Draft, result["draft"]["id"])
            await message.answer(draft_card(updated), reply_markup=draft_keyboard(updated))
        return
    await process_incoming(message, message.text or "")


@dp.callback_query(F.data.startswith("edit:"))
async def edit(callback: CallbackQuery) -> None:
    if str(callback.from_user.id) != str(cfg.owner_telegram_chat_id):
        await acknowledge_callback(callback, "Owner only", show_alert=True); return
    if not await acknowledge_callback(callback, "Reply with your edit"):
        return
    pending_edits[callback.from_user.id] = int(callback.data.split(":", 1)[1])
    await callback.message.answer("Send `qty SKU 3`, `swap OLD_SKU NEW_SKU`, `deadline confirm`, `deadline Friday`, or `discount 5%`.", parse_mode="Markdown")


@dp.message(F.voice)
async def incoming_voice(message: Message) -> None:
    if message.voice and message.voice.duration < 1:
        await message.answer("I couldn't hear that. Please try again or type your order.")
        return
    transcript = cfg.mock_voice_transcript
    if bot and message.voice:
        audio_file = await bot.get_file(message.voice.file_id)
        content = BytesIO()
        await bot.download_file(audio_file.file_path, destination=content)
        media_result = await OpenAISpeechToText().transcribe(content.getvalue(), mock_text=transcript)
        transcript = media_result.text
    if not transcript.strip():
        if message.voice and message.voice.duration <= 1:
            await message.answer("I couldn't hear that. Please try again or type your order.")
            return
        await record_media_failure(message, MessageType.voice, "Voice transcription failed or was unavailable.",
                                   "I couldn't transcribe that voice note. Please type your order; the shop owner has been notified.", "transcription_failed")
        return
    await process_incoming(message, transcript, MessageType.voice)


@dp.message(F.photo)
async def incoming_photo(message: Message) -> None:
    image_bytes = b""
    if bot and message.photo:
        image_file = await bot.get_file(message.photo[-1].file_id)
        content = BytesIO()
        await bot.download_file(image_file.file_path, destination=content)
        image_bytes = content.getvalue()
    await process_photo_input(message, image_bytes, "image/jpeg")


async def process_photo_input(message: Message, image_bytes: bytes, mime_type: str) -> None:
    # Exact bundled demo images are resolved first and never sent to a vision model.
    recognized = extract_photo_text(image_bytes) if image_bytes else None
    if recognized is None:
        recognized = ""
        if bot and image_bytes:
            media_result = await ClaudeHandwritingVision().read(image_bytes, mime_type=mime_type,
                                                                  mock_text="")
            recognized = media_result.text
    if not recognized.strip() and not (message.caption or "").strip():
        await record_media_failure(message, MessageType.photo, "Photo could not be read.",
                                   "I couldn't read that photo. Please retake it clearly or type your list; the shop owner has been notified.", "photo_unreadable")
        return
    await process_incoming(message, recognized or message.caption or "", MessageType.photo)
    if bot and cfg.owner_telegram_chat_id and message.photo:
        await bot.send_photo(int(cfg.owner_telegram_chat_id), message.photo[-1].file_id,
                             caption=f"Original customer list photo. Extracted text: {recognized or message.caption or '(none)'}")


@dp.message(F.document)
async def incoming_image_document(message: Message) -> None:
    document = message.document
    if not document:
        return
    filename = document.file_name or ""
    mime_type = document.mime_type or ""
    if not mime_type.casefold().startswith("image/") and not filename.casefold().endswith(
            (".png", ".jpg", ".jpeg", ".webp")):
        return
    image_bytes = b""
    if bot:
        image_file = await bot.get_file(document.file_id)
        content = BytesIO()
        await bot.download_file(image_file.file_path, destination=content)
        image_bytes = content.getvalue()
    await process_photo_input(message, image_bytes, mime_type or "image/png")


@dp.callback_query(F.data.startswith("accept:"))
async def accept(callback: CallbackQuery) -> None:
    if str(callback.from_user.id) != str(cfg.owner_telegram_chat_id):
        await acknowledge_callback(callback, "Owner only", show_alert=True); return
    if not await acknowledge_callback(callback, "Processing approval…"):
        return
    draft_id = int(callback.data.split(":", 1)[1])
    with Session(engine) as db:
        try:
            await accept_draft(draft_id, db)
        except HTTPException as exc:
            await callback.message.answer(f"Could not accept this draft: {exc.detail}")
            return
    await callback.message.edit_reply_markup(reply_markup=None)


@dp.callback_query(F.data.startswith("deadline:"))
async def confirm_deadline(callback: CallbackQuery) -> None:
    if str(callback.from_user.id) != str(cfg.owner_telegram_chat_id):
        await acknowledge_callback(callback, "Owner only", show_alert=True); return
    if not await acknowledge_callback(callback, "Confirming deadline and rerunning checks…"):
        return
    draft_id = int(callback.data.split(":", 1)[1])
    with Session(engine) as db:
        draft = db.get(Draft, draft_id)
        if not draft:
            await callback.message.answer("That draft no longer exists."); return
        enquiry = db.get(Enquiry, draft.enquiry_id)
        if not enquiry or not enquiry.deadline_text:
            await callback.message.answer("No requested deadline is saved. Use Edit and send `deadline Friday` first.")
            return
        result = edit_draft(draft_id, DraftEdit(lines=draft.lines, discount_percent=draft.discount_percent,
                                               deadline_confirmed=True), db)
        updated = db.get(Draft, result["draft"]["id"])
    await callback.message.answer(draft_card(updated), reply_markup=draft_keyboard(updated))


@dp.callback_query(F.data.startswith("offeralt:"))
async def offer_alternative(callback: CallbackQuery) -> None:
    if str(callback.from_user.id) != str(cfg.owner_telegram_chat_id):
        await acknowledge_callback(callback, "Owner only", show_alert=True); return
    if not await acknowledge_callback(callback, "Sending owner-approved option…"):
        return
    draft_id = int(callback.data.split(":", 1)[1])
    with Session(engine) as db:
        draft = db.get(Draft, draft_id)
        if not draft or not draft.alternatives:
            await callback.message.answer("No catalogue alternative is available for this draft."); return
        if draft.alternative_offer_sent:
            await callback.message.answer("This alternative was already offered to the customer."); return
        enquiry = db.get(Enquiry, draft.enquiry_id)
        customer = db.get(Customer, enquiry.customer_id) if enquiry and enquiry.customer_id else None
        if not customer:
            await callback.message.answer("Customer chat is unavailable, so the offer was not sent."); return
        alt = draft.alternatives[0]
        offer = (f"{alt['requested_name']} is out of stock. The shop owner can offer {alt['name']} "
                 f"for ₹{alt['rate']:.2f} per {alt['unit']} ({alt['price_difference']:+.2f} per {alt['unit']}). "
                 "Reply YES if you want this option. The owner will review the updated quote before sending it.")
        if not cfg.telegram_bot_token:
            await callback.message.answer("Telegram is not configured; the alternative offer was not sent."); return
        await bot.send_message(int(customer.telegram_id), offer)
        draft.alternative_offer_sent = True
        db.add(draft)
        db.add(StoredMessage(enquiry_id=enquiry.id, sender=Sender.owner, content=f"Approved alternative offer: {alt['name']} at ₹{alt['rate']:.2f}/{alt['unit']}"))
        log_agent(db, enquiry.id, "approval", "offer_catalogue_alternative", "Owner approved offering the listed in-stock substitute; customer choice is still required.")
        db.commit()
    await callback.message.answer("Alternative sent to the customer for a choice. The order is unchanged until they reply.")


@dp.callback_query(F.data.startswith("reject:"))
async def reject(callback: CallbackQuery) -> None:
    if str(callback.from_user.id) != str(cfg.owner_telegram_chat_id):
        await acknowledge_callback(callback, "Owner only", show_alert=True); return
    if not await acknowledge_callback(callback, "Rejecting draft…"):
        return
    draft_id = int(callback.data.split(":", 1)[1])
    with Session(engine) as db:
        result = reject_draft(draft_id, RejectIn(), db)
        replacement = db.get(Draft, result["replacement_draft"]["id"])
        replacement_text = draft_card(replacement)
        replacement_keyboard = draft_keyboard(replacement)
    await callback.message.edit_text(replacement_text, reply_markup=replacement_keyboard)


async def main() -> None:
    if not cfg.telegram_bot_token:
        raise SystemExit("Set TELEGRAM_BOT_TOKEN in .env before starting the bot")
    create_db_and_tables()
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
