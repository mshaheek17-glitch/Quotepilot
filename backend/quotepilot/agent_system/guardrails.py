"""Deterministic guardrail agent; model output is never treated as a passed check."""
from dataclasses import dataclass
from typing import Any

from ..agents import run_guardrails
from ..models import CatalogueItem


@dataclass
class GuardrailReport:
    checks: list[dict[str, Any]]

    @property
    def blocking_failures(self) -> list[dict[str, Any]]:
        blocking = {"totals", "catalogue", "rate_card", "stock", "deadline", "prompt_injection", "scope_safety"}
        return [check for check in self.checks if check["name"] in blocking and not check["passed"]]

    @property
    def is_safe_to_send(self) -> bool:
        return not self.blocking_failures


class GuardrailAgent:
    def run(self, lines: list[dict[str, Any]], subtotal: float, gst: float, total: float,
            gst_rate: float, catalogue: list[CatalogueItem], deadline_confirmed: bool,
            source_text: str, discount_percent: float = 0,
            unmatched: list[str] | None = None, deadline_text: str | None = None) -> GuardrailReport:
        checks = run_guardrails(lines, subtotal, gst, total, gst_rate, catalogue,
                                deadline_confirmed, source_text, discount_percent, deadline_text)
        if unmatched:
            checks.append({"name": "catalogue", "passed": False,
                           "detail": "Couldn't match requested item(s) to the shop catalogue: " + ", ".join(unmatched)})
        return GuardrailReport(checks)
