from datetime import date, datetime, timedelta, timezone
from enum import Enum
from typing import Any

from sqlalchemy import Column, JSON
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ShopMode(str, Enum):
    print = "print"
    kirana = "kirana"
    wholesaler = "wholesaler"


class EnquiryStatus(str, Enum):
    new = "new"
    needs_details = "needs_details"
    awaiting_approval = "awaiting_approval"
    sent = "sent"
    rejected = "rejected"


class DraftStatus(str, Enum):
    pending = "pending"
    accepted = "accepted"
    edited = "edited"
    rejected = "rejected"


class Sender(str, Enum):
    customer = "customer"
    bot = "bot"
    owner = "owner"


class MessageType(str, Enum):
    text = "text"
    voice = "voice"
    photo = "photo"


class ReminderTarget(str, Enum):
    customer = "customer"
    owner = "owner"


class Shop(SQLModel, table=True):
    id: int | None = Field(default=1, primary_key=True)
    name: str = "My Shop"
    mode: ShopMode = ShopMode.kirana
    gst_rate: float = 0.0
    languages: list[str] = Field(default_factory=lambda: ["English", "Hindi"], sa_column=Column(JSON))
    settings: dict[str, Any] = Field(default_factory=dict, sa_column=Column(JSON))


class CatalogueItem(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    sku: str = Field(index=True, unique=True)
    name: str = Field(index=True)
    aliases: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    unit: str = "piece"
    rate: float = 0
    stock: float = 0
    low_stock_threshold: float = 5
    category: str = "general"


class Customer(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    telegram_id: str = Field(index=True, unique=True)
    name: str = "Customer"
    language: str = "English"
    trust_score: int = 0
    credit_terms: str = "pay on delivery"
    tokens_remaining: int = 10000
    daily_message_count: int = 0
    daily_message_date: date = Field(default_factory=date.today)
    last_message_at: datetime | None = None


class Enquiry(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    customer_id: int | None = Field(default=None, foreign_key="customer.id", index=True)
    status: EnquiryStatus = EnquiryStatus.new
    completed: bool = False
    language: str = "English"
    deadline_text: str | None = None
    deadline_confirmed: bool = False
    created_at: datetime = Field(default_factory=utcnow, index=True)
    source: str = "telegram"


class Message(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    enquiry_id: int = Field(foreign_key="enquiry.id", index=True)
    sender: Sender
    type: MessageType = MessageType.text
    content: str
    translated_content: str | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Draft(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    enquiry_id: int = Field(foreign_key="enquiry.id", index=True)
    version: int = 1
    lines: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    subtotal: float = 0
    gst: float = 0
    total: float = 0
    packing_list: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    alternatives: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    alternative_offer_sent: bool = False
    guardrail_report: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    status: DraftStatus = DraftStatus.pending
    discount_percent: float = 0
    created_at: datetime = Field(default_factory=utcnow)


class GuardrailCheck(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    draft_id: int = Field(foreign_key="draft.id", index=True)
    name: str
    passed: bool
    detail: str


class AgentLog(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    enquiry_id: int = Field(foreign_key="enquiry.id", index=True)
    agent: str
    action: str
    reasoning: str
    created_at: datetime = Field(default_factory=utcnow)


class StandingOrder(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    customer_id: int = Field(foreign_key="customer.id")
    items: list[dict[str, Any]] = Field(default_factory=list, sa_column=Column(JSON))
    weekday: int = 0
    next_run: date = Field(default_factory=date.today)
    current_run_date: date | None = None
    active: bool = True
    status_this_week: str = "pending"


class Reminder(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    target: ReminderTarget = ReminderTarget.owner
    kind: str
    due_at: datetime = Field(default_factory=utcnow, index=True)
    done: bool = False
    enquiry_id: int | None = Field(default=None, foreign_key="enquiry.id")
    customer_id: int | None = Field(default=None, foreign_key="customer.id")
    note: str = ""
    schedule_key: str | None = Field(default=None, unique=True, index=True)


class SessionRecord(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    customer_id: int = Field(foreign_key="customer.id", index=True)
    started_at: datetime = Field(default_factory=utcnow)
    expires_at: datetime = Field(default_factory=lambda: utcnow() + timedelta(minutes=10))
    tokens_used: int = 0
    tokens_limit: int = 10000


class DemoRun(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    mode: str = "quotepilot"
    started_at: datetime = Field(default_factory=utcnow)
    stopped_at: datetime | None = None
    errors: int = 0
    completed_quotes: int = 0
    time_saved_minutes: float = 0
