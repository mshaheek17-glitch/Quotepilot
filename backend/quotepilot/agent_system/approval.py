"""Owner autonomy policy. Auto-approval is opt-in and never applies to risky drafts."""
from dataclasses import dataclass
from typing import Any

from ..models import Customer


@dataclass(frozen=True)
class ApprovalDecision:
    auto_approve: bool
    reason: str


class ApprovalAgent:
    def decide(self, *, customer: Customer | None, total: float, settings: dict[str, Any],
               guardrail_checks: list[dict[str, Any]], alternatives: list[dict[str, Any]],
               discount_percent: float, is_fully_qualified: bool = True) -> ApprovalDecision:
        if customer is None:
            return ApprovalDecision(False, "Customer record is missing; owner review is required.")
        if not is_fully_qualified:
            return ApprovalDecision(False, "Required customer details are still missing.")
        if settings.get("always_ask_new_customer", True) and customer.trust_score <= 0:
            return ApprovalDecision(False, "New customers always require owner approval.")
        if discount_percent > 0 and settings.get("always_ask_on_discount", True):
            return ApprovalDecision(False, "Discounts always require owner approval.")
        if alternatives:
            return ApprovalDecision(False, "A stock substitution requires owner approval.")
        failures = [check for check in guardrail_checks if not check["passed"]]
        if failures:
            return ApprovalDecision(False, "Guardrail warnings or failures require owner review.")
        cap = float(settings.get("auto_approve_amount", 0))
        if cap <= 0 or total > cap:
            return ApprovalDecision(False, "Quote exceeds the configured auto-approval amount.")
        return ApprovalDecision(True, "Repeat customer, within the saved amount, with no discount or guardrail warnings.")
