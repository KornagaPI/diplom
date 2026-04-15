import uuid

import httpx

from app.config import get_settings

_client: httpx.AsyncClient | None = None


def get_http_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=20.0)
    return _client


async def close_http_client() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def fetch_survey(survey_id: uuid.UUID) -> dict:
    settings = get_settings()
    response = await get_http_client().get(
        f"{settings.survey_service_url}/internal/surveys/{survey_id}",
        headers={"x-internal-key": settings.internal_api_key},
    )
    response.raise_for_status()
    return response.json()
