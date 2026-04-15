from __future__ import annotations

import asyncio
import json
import logging
import uuid

import aio_pika
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.config import get_settings
from app.db import SessionLocal
from app.models import OptionAggregate, ProcessedSubmission, TextAnswer

logger = logging.getLogger(__name__)


def process_payload(payload: dict) -> None:
    submission_id = uuid.UUID(payload["submission_id"])
    survey_id = uuid.UUID(payload["survey_id"])
    telegram_user_id = int(payload["telegram_user_id"])

    with SessionLocal() as db_session:
        existing = db_session.get(ProcessedSubmission, submission_id)
        if existing:
            return

        db_session.add(
            ProcessedSubmission(
                submission_id=submission_id,
                survey_id=survey_id,
                telegram_user_id=telegram_user_id,
            )
        )
        db_session.flush()

        for answer in payload.get("answers", []):
            question_id = uuid.UUID(answer["question_id"])
            if answer.get("type") == "text":
                text = (answer.get("text") or "").strip()
                if text:
                    db_session.add(
                        TextAnswer(
                            submission_id=submission_id,
                            survey_id=survey_id,
                            question_id=question_id,
                            answer_text=text,
                        )
                    )
                continue

            for option_id_raw in answer.get("option_ids", []):
                option_id = uuid.UUID(option_id_raw)
                statement = insert(OptionAggregate).values(
                    survey_id=survey_id,
                    question_id=question_id,
                    option_id=option_id,
                    count=1,
                )
                statement = statement.on_conflict_do_update(
                    constraint="uq_analytics_option",
                    set_={"count": OptionAggregate.count + 1},
                )
                db_session.execute(statement)

        db_session.commit()


async def consume_messages(stop_event: asyncio.Event) -> None:
    settings = get_settings()
    while not stop_event.is_set():
        try:
            connection = await aio_pika.connect_robust(settings.rabbitmq_url)
            async with connection:
                channel = await connection.channel()
                queue = await channel.declare_queue(settings.survey_events_queue, durable=True)

                async with queue.iterator() as queue_iter:
                    async for message in queue_iter:
                        if stop_event.is_set():
                            break
                        async with message.process():
                            payload = json.loads(message.body.decode("utf-8"))
                            process_payload(payload)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Analytics consumer crashed, retrying")
            await asyncio.sleep(5)
