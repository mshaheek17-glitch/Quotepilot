"""Persistent customer-session, daily-cap, cooldown, and token-wallet enforcement."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from ..models import Customer, SessionRecord, utcnow


def aware_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


@dataclass(frozen=True)
class SessionDecision:
    allowed: bool
    soft_landing: bool
    reason: str
    session: SessionRecord | None
    tokens_used: int = 0


class SessionManager:
    @staticmethod
    def _record_landed_message(customer: Customer, current: datetime) -> None:
        customer.daily_message_count += 1
        customer.last_message_at = current

    def admit(self, customer: Customer, latest_session: SessionRecord | None, text: str, *,
              session_minutes: int, daily_cap: int, cooldown_seconds: int,
              now: datetime | None = None, charge_tokens: bool = True) -> SessionDecision:
        current = aware_utc(now or utcnow())
        if customer.daily_message_date != current.date():
            customer.daily_message_date = current.date()
            customer.daily_message_count = 0
        if customer.daily_message_count >= daily_cap:
            return SessionDecision(False, False, "Daily message limit reached; the shop owner can follow up.", latest_session)
        if customer.last_message_at and (current - aware_utc(customer.last_message_at)).total_seconds() < cooldown_seconds:
            return SessionDecision(False, False, "Please wait a moment before sending another message.", latest_session)
        if latest_session and aware_utc(latest_session.expires_at) <= current:
            new_session = SessionRecord(customer_id=customer.id, started_at=current,
                                        expires_at=current + timedelta(minutes=session_minutes),
                                        tokens_limit=customer.tokens_remaining)
            self._record_landed_message(customer, current)
            return SessionDecision(False, True, "Your session expired. I saved your request for the shop owner to follow up.", new_session)
        if customer.tokens_remaining <= 0:
            self._record_landed_message(customer, current)
            return SessionDecision(False, True, "Your token balance is empty. I saved your request for the shop owner to follow up.", latest_session)
        if latest_session is None:
            latest_session = SessionRecord(customer_id=customer.id, started_at=current,
                                           expires_at=current + timedelta(minutes=session_minutes),
                                           tokens_limit=customer.tokens_remaining)
        if not charge_tokens:
            self._record_landed_message(customer, current)
            return SessionDecision(True, False, "Input was saved for clarification without charging tokens or extending the session.", latest_session, 0)
        tokens = max(1, len(text) // 4)
        if tokens > customer.tokens_remaining:
            self._record_landed_message(customer, current)
            return SessionDecision(False, True, "Your token balance is too low. I saved your request for the shop owner to follow up.", latest_session)
        customer.tokens_remaining -= tokens
        customer.daily_message_count += 1
        customer.last_message_at = current
        latest_session.tokens_used += tokens
        return SessionDecision(True, False, "Session is active.", latest_session, tokens)
