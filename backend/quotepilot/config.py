from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    telegram_bot_token: str = ""
    owner_telegram_chat_id: str = ""
    anthropic_api_key: str = ""
    openai_api_key: str = ""
    openai_transcription_model: str = "gpt-4o-mini-transcribe"
    anthropic_model: str = "claude-haiku-4-5-20251001"
    dashboard_api_key: str = "dev-secret-change-me"
    session_minutes: int = 10
    database_url: str = "sqlite:///./data/quotepilot.db"
    frontend_origin: str = "http://localhost:5173"
    llm_timeout_seconds: int = 15
    daily_message_cap: int = 50
    spam_cooldown_seconds: int = 3
    mock_voice_transcript: str = ""
    mock_photo_text: str = ""
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
