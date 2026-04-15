from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "bot-service"
    database_url: str = "postgresql+psycopg://postgres:postgres@postgres:5432/survey_platform"
    rabbitmq_url: str = "amqp://guest:guest@rabbitmq:5672/"
    survey_service_url: str = "http://survey-service:8000"
    internal_api_key: str = "internal-secret-key"
    telegram_bot_token: str = "replace_me"
    telegram_webhook_url: str | None = None
    survey_events_queue: str = "survey_events"


@lru_cache
def get_settings() -> Settings:
    return Settings()
