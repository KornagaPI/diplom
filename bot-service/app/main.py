from __future__ import annotations

import logging

from aiogram import Bot
from aiogram.exceptions import TelegramBadRequest, TelegramNetworkError
from aiogram.types import Update
from fastapi import FastAPI, HTTPException, Request
from sqlalchemy.exc import IntegrityError

from app.broker import close_publisher, init_publisher
from app.config import get_settings
from app.db import SessionLocal
from app.models import ProcessedUpdate
from app.survey_client import close_http_client
from app.telegram_handlers import dispatcher

settings = get_settings()
logger = logging.getLogger(__name__)

app = FastAPI(title="Telegram Bot Service", version="1.0.0")
bot: Bot | None = None


def is_token_configured(token: str) -> bool:
    return bool(token and token != "replace_me" and ":" in token)


@app.on_event("startup")
async def startup() -> None:
    global bot
    if not is_token_configured(settings.telegram_bot_token):
        logger.warning("Telegram bot token is not configured; webhook endpoint will reject updates.")
        return

    await init_publisher()
    bot = Bot(settings.telegram_bot_token)
    if settings.telegram_webhook_url:
        try:
            await bot.set_webhook(settings.telegram_webhook_url)
        except (TelegramBadRequest, TelegramNetworkError):
            logger.exception("Failed to configure Telegram webhook")


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_publisher()
    await close_http_client()
    if bot is not None:
        await bot.session.close()


@app.post("/webhook/telegram")
async def telegram_webhook(request: Request) -> dict:
    if bot is None:
        raise HTTPException(status_code=503, detail="Telegram bot token is not configured")

    payload = await request.json()
    update_id = payload.get("update_id")
    if update_id is None:
        raise HTTPException(status_code=400, detail="update_id is required")

    with SessionLocal() as db_session:
        try:
            db_session.add(ProcessedUpdate(update_id=update_id))
            db_session.commit()
        except IntegrityError:
            db_session.rollback()
            return {"status": "duplicate"}

    update = Update.model_validate(payload)
    try:
        await dispatcher.feed_update(bot, update)
    except Exception:
        logger.exception("Failed to process Telegram update %s", update_id)
        with SessionLocal() as db_session:
            processed = db_session.get(ProcessedUpdate, update_id)
            if processed is not None:
                db_session.delete(processed)
                db_session.commit()
        raise
    return {"status": "ok"}


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.app_name, "bot_configured": bot is not None}
