"""Idempotent scheduled follow-ups, daily digest, stock tasks, and order runs."""
import asyncio
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlmodel import Session, select

from quotepilot.config import get_settings
from quotepilot.database import create_db_and_tables, engine
from quotepilot.agents import compute_totals, run_guardrails
from quotepilot.models import (AgentLog, CatalogueItem, Customer, Draft, DraftStatus,
                               Enquiry, EnquiryStatus, GuardrailCheck, Reminder,
                               ReminderTarget, Shop, StandingOrder, utcnow)

KOLKATA = ZoneInfo("Asia/Kolkata")


def _add_reminder_once(db: Session, *, key: str, kind: str, note: str,
                       due_at: datetime, target: ReminderTarget = ReminderTarget.owner,
                       enquiry_id: int | None = None, customer_id: int | None = None) -> bool:
    if db.exec(select(Reminder).where(Reminder.schedule_key == key)).first():
        return False
    db.add(Reminder(schedule_key=key, kind=kind, note=note, due_at=due_at, target=target,
                    enquiry_id=enquiry_id, customer_id=customer_id))
    return True


async def deliver_due_reminders() -> None:
    cfg = get_settings()
    if not cfg.telegram_bot_token:
        return
    from aiogram import Bot
    bot = Bot(cfg.telegram_bot_token)
    try:
        with Session(engine) as db:
            due = list(db.exec(select(Reminder).where(Reminder.done == False, Reminder.due_at <= utcnow()).order_by(Reminder.due_at)).all())
            for reminder in due:
                target_id = cfg.owner_telegram_chat_id
                if reminder.target == ReminderTarget.customer and reminder.customer_id:
                    customer = db.get(Customer, reminder.customer_id); target_id = customer.telegram_id if customer else ""
                if not target_id:
                    continue
                await bot.send_message(int(target_id), reminder.note or f"Reminder: {reminder.kind}")
                reminder.done = True; db.add(reminder); db.commit()
    finally:
        await bot.session.close()


def create_weekly_runs() -> None:
    """Create a priced draft and owner review task for each due recurring order."""
    with Session(engine) as db:
        today = datetime.now(KOLKATA).date()
        shop = db.get(Shop, 1) or Shop()
        catalogue = list(db.exec(select(CatalogueItem)).all())
        orders = db.exec(select(StandingOrder).where(StandingOrder.active == True, StandingOrder.next_run <= today)).all()
        for order in orders:
            run_date = order.next_run
            order.current_run_date = run_date
            order.status_this_week = "pending"
            schedule_key = f"standing-order:{order.id}:{run_date.isoformat()}"
            source = f"standing_order:{order.id}:{run_date.isoformat()}"
            enquiry = db.exec(select(Enquiry).where(Enquiry.source == source)).first()
            if enquiry is None:
                customer = db.get(Customer, order.customer_id)
                enquiry = Enquiry(customer_id=order.customer_id, status=EnquiryStatus.awaiting_approval,
                                  language=customer.language if customer else "English", source=source,
                                  deadline_confirmed=True)
                db.add(enquiry); db.flush()
                lines: list[dict] = []
                unknown: list[str] = []
                for requested in order.items:
                    item = next((candidate for candidate in catalogue if candidate.sku == requested.get("sku")), None)
                    if item is None:
                        unknown.append(str(requested.get("sku", "unknown SKU"))); continue
                    qty = float(requested.get("quantity", requested.get("qty", 1)))
                    lines.append({"sku": item.sku, "name": item.name, "quantity": qty, "unit": item.unit, "rate": item.rate})
                subtotal, gst, total = compute_totals(lines, shop.gst_rate)
                checks = run_guardrails(lines, subtotal, gst, total, shop.gst_rate, catalogue, True,
                                        "Weekly standing order", 0)
                if unknown:
                    checks.append({"name": "catalogue", "passed": False, "detail": "Unknown standing-order SKUs: " + ", ".join(unknown)})
                draft = Draft(enquiry_id=enquiry.id, lines=lines, subtotal=subtotal, gst=gst, total=total,
                              packing_list=[f"{line['quantity']:g} {line['unit']} {line['name']}" for line in lines],
                              guardrail_report=checks, status=DraftStatus.pending)
                db.add(draft); db.flush()
                for check in checks:
                    db.add(GuardrailCheck(draft_id=draft.id, name=check["name"], passed=check["passed"], detail=check["detail"]))
                db.add(AgentLog(enquiry_id=enquiry.id, agent="scheduler", action="stage_standing_order",
                                reasoning=f"Created weekly run for standing order {order.id}; priced from the current rate card and queued for owner review."))
            _add_reminder_once(db, key=f"{schedule_key}:owner-review", kind="standing_order_review",
                               note=f"Review weekly standing order #{order.id} run {run_date}: {order.items}",
                               due_at=utcnow(), customer_id=order.customer_id, enquiry_id=enquiry.id)
            while order.next_run <= today:
                order.next_run += timedelta(days=7)
            db.add(order)
        db.commit()


def create_owner_digest_and_tasks() -> None:
    """Create a once-daily digest, low-stock restock tasks, and stale-case nudges."""
    today = datetime.now(KOLKATA).date()
    now = utcnow()
    with Session(engine) as db:
        pending = list(db.exec(select(Enquiry).where(
            Enquiry.status.in_([EnquiryStatus.needs_details, EnquiryStatus.awaiting_approval])
        )).all())
        sent_count = len(db.exec(select(Enquiry).where(Enquiry.status == EnquiryStatus.sent)).all())
        low_stock = list(db.exec(select(CatalogueItem).where(CatalogueItem.stock <= CatalogueItem.low_stock_threshold)).all())
        _add_reminder_once(db, key=f"daily-digest:{today.isoformat()}", kind="daily_digest",
                           note=f"QuotePilot daily digest: {len(pending)} open enquiries, {sent_count} quotes sent, {len(low_stock)} low-stock items.",
                           due_at=now)
        for item in low_stock:
            _add_reminder_once(db, key=f"restock:{item.sku}:{today.isoformat()}", kind="restock",
                               note=f"Restock {item.name} ({item.sku}); stock {item.stock:g}, threshold {item.low_stock_threshold:g}.", due_at=now)
        stale_before = now - timedelta(hours=1)
        for enquiry in pending:
            created = enquiry.created_at.replace(tzinfo=timezone.utc) if enquiry.created_at.tzinfo is None else enquiry.created_at
            if created <= stale_before:
                _add_reminder_once(db, key=f"open-enquiry:{enquiry.id}:{today.isoformat()}", kind="pending_enquiry_nudge",
                                   note=f"Enquiry #{enquiry.id} is still {enquiry.status.value}; review it or follow up with the customer.",
                                   due_at=now, enquiry_id=enquiry.id, customer_id=enquiry.customer_id)
        db.commit()


async def main() -> None:
    create_db_and_tables()
    scheduler = AsyncIOScheduler(timezone=KOLKATA)
    scheduler.add_job(deliver_due_reminders, "interval", minutes=1)
    scheduler.add_job(create_owner_digest_and_tasks, "cron", hour=18, minute=0, id="daily-owner-digest", coalesce=True, max_instances=1)
    scheduler.add_job(create_weekly_runs, "cron", day_of_week="mon", hour=8, minute=0, id="weekly-standing-orders", coalesce=True, max_instances=1)
    scheduler.start()
    await asyncio.Event().wait()


if __name__ == "__main__": asyncio.run(main())
