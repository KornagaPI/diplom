from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "auth-service"
    database_url: str = "postgresql+psycopg://postgres:postgres@postgres:5432/survey_platform"
    jwt_secret: str = "supersecretjwtkey"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    admin_username: str = "admin"
    admin_password: str = "admin12345"


@lru_cache
def get_settings() -> Settings:
    return Settings()
