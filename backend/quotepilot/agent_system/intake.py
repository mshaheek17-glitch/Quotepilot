"""Intake agent: extracts request facts while explicitly excluding commercial calculations."""
from dataclasses import dataclass

from ..agents import ExtractedRequest, extract_request, extract_request_with_llm


@dataclass
class IntakeAgent:
    async def run(self, text: str, mode: str, message_type: str = "text") -> ExtractedRequest:
        return await extract_request_with_llm(text, mode, message_type)

    def run_offline(self, text: str, mode: str) -> ExtractedRequest:
        return extract_request(text, mode)
