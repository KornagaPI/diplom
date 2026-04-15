from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "api-gateway"
    auth_service_url: str = "http://auth-service:8000"
    survey_service_url: str = "http://survey-service:8000"
    analytics_service_url: str = "http://analytics-service:8000"
    bot_service_url: str = "http://bot-service:8000"
    frontend_origin: str = "http://localhost:3000"


@lru_cache
def get_settings() -> Settings:
    return Settings()
