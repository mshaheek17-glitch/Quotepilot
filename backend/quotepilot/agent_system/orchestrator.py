"""Enquiry-state routing for messages, clarification turns, approvals, and closed cases."""
from dataclasses import dataclass

from ..models import Enquiry, EnquiryStatus


@dataclass(frozen=True)
class MessageRoute:
    reuse_enquiry: bool
    accept_message: bool
    reason: str


class OrchestratorAgent:
    def route_customer_message(self, enquiry: Enquiry | None) -> MessageRoute:
        if enquiry is None:
            return MessageRoute(False, True, "No open enquiry exists; start a new customer case.")
        if enquiry.status in {EnquiryStatus.sent, EnquiryStatus.rejected}:
            return MessageRoute(True, False, "This enquiry is closed; preserve it and create a new case.")
        return MessageRoute(True, True, "Continue the active enquiry and include prior customer messages as context.")
