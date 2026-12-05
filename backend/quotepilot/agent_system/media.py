"""Offline-ready media adapter interfaces for Telegram voice notes and handwritten lists."""
from dataclasses import dataclass
from typing import Protocol

from ..config import get_settings


@dataclass(frozen=True)
class MediaResult:
    text: str
    processed: bool
    detail: str


class SpeechToTextAdapter(Protocol):
    async def transcribe(self, audio: bytes, *, mock_text: str = "") -> MediaResult: ...


class HandwritingVisionAdapter(Protocol):
    async def read(self, image: bytes, *, mime_type: str = "image/jpeg", mock_text: str = "") -> MediaResult: ...


class MockSpeechToText:
    """Deterministic offline adapter; tests and demos can supply the transcript explicitly."""

    async def transcribe(self, audio: bytes, *, mock_text: str = "") -> MediaResult:
        if mock_text.strip():
            return MediaResult(mock_text.strip(), True, "Used the supplied offline transcript fixture.")
        return MediaResult("", False, "No transcript fixture is configured; ask the owner to follow up.")


class OpenAISpeechToText:
    """Optional Telegram audio transcription adapter; no key means a typed fallback."""

    async def transcribe(self, audio: bytes, *, mock_text: str = "") -> MediaResult:
        if mock_text.strip():
            return MediaResult(mock_text.strip(), True, "Used the supplied offline transcript fixture.")
        if not audio:
            return MediaResult("", False, "Telegram returned an empty voice file.")
        cfg = get_settings()
        if not cfg.openai_api_key:
            return MediaResult("", False, "Voice transcription needs OPENAI_API_KEY.")
        try:
            import httpx
            async with httpx.AsyncClient(timeout=cfg.llm_timeout_seconds) as client:
                response = await client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {cfg.openai_api_key}"},
                    data={"model": cfg.openai_transcription_model},
                    files={"file": ("telegram-voice.ogg", audio, "audio/ogg")},
                )
                response.raise_for_status()
                text = str(response.json().get("text", "")).strip()
                return MediaResult(text, bool(text), "Audio transcription completed." if text else "No speech was detected.")
        except Exception as exc:
            return MediaResult("", False, f"Speech transcription request failed ({type(exc).__name__}).")


class ClaudeHandwritingVision:
    async def read(self, image: bytes, *, mime_type: str = "image/jpeg", mock_text: str = "") -> MediaResult:
        if mock_text.strip():
            return MediaResult(mock_text.strip(), True, "Used the supplied offline image-text fixture.")
        cfg = get_settings()
        if not cfg.anthropic_api_key:
            return MediaResult("", False, "Vision needs ANTHROPIC_API_KEY or a mock image-text fixture.")
        import asyncio
        import base64
        from anthropic import AsyncAnthropic

        client = AsyncAnthropic(api_key=cfg.anthropic_api_key, timeout=cfg.llm_timeout_seconds, max_retries=0)
        encoded = base64.b64encode(image).decode("ascii")
        for attempt in range(2):
            try:
                response = await asyncio.wait_for(client.messages.create(
                    model=cfg.anthropic_model, max_tokens=500,
                    messages=[{"role": "user", "content": [
                        {"type": "image", "source": {"type": "base64", "media_type": mime_type, "data": encoded}},
                        {"type": "text", "text": "Read this handwritten shopping/order list. Return only the visible text and quantities. Do not infer prices or totals."},
                    ]}],
                ), timeout=cfg.llm_timeout_seconds + 1)
                text = "\n".join(block.text for block in response.content if getattr(block, "type", "") == "text")
                return MediaResult(text, bool(text.strip()), "Read the handwritten list with Claude Vision.")
            except Exception:
                if attempt:
                    return MediaResult("", False, "Vision request failed; ask the customer or owner to follow up.")
                await asyncio.sleep(0.25)
        return MediaResult("", False, "Vision request failed.")
