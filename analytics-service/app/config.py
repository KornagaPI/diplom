from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "analytics-service"
    database_url: str = "postgresql+psycopg://postgres:postgres@postgres:5432/survey_platform"
    rabbitmq_url: str = "amqp://guest:guest@rabbitmq:5672/"
    survey_events_queue: str = "survey_events"
    survey_service_url: str = "http://survey-service:8000"
    internal_api_key: str = "internal-secret-key"
    jwt_secret: str = "supersecretjwtkey"
    jwt_algorithm: str = "HS256"


@lru_cache
def get_settings() -> Settings:
    return Settings()
