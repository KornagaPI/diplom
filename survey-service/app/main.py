from fastapi import FastAPI

from app.config import get_settings
from app.routers.surveys import router as survey_router

settings = get_settings()

app = FastAPI(title="Survey Service", version="1.0.0")
app.include_router(survey_router)


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok", "service": settings.app_name}
