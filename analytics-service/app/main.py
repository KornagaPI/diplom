from __future__ import annotations

import asyncio

from fastapi import FastAPI

from app.config import get_settings
from app.consumers.survey_events import consume_messages
from app.routers.analytics import router as analytics_router
from app.survey_client import close_http_client

settings = get_settings()

app = FastAPI(title="Analytics Service", version="1.0.0")
app.include_router(analytics_router)


@app.on_event("startup")
async def startup() -> None:
    stop_event = asyncio.Event()
    app.state.consumer_stop_event = stop_event
    app.state.consumer_task = asyncio.create_task(consume_messages(stop_event))


@app.on_event("shutdown")
async def shutdown() -> None:
    stop_event = app.state.consumer_stop_event
    stop_event.set()
    task = app.state.consumer_task
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    await close_http_client()


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.app_name}
