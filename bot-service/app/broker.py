import json

import aio_pika

from app.config import get_settings

_connection: aio_pika.RobustConnection | None = None
_channel: aio_pika.abc.AbstractChannel | None = None
_queue_name: str | None = None


async def init_publisher() -> None:
    global _connection, _channel, _queue_name
    if _connection is not None and not _connection.is_closed and _channel is not None:
        return

    settings = get_settings()
    _connection = await aio_pika.connect_robust(settings.rabbitmq_url)
    _channel = await _connection.channel()
    queue = await _channel.declare_queue(settings.survey_events_queue, durable=True)
    _queue_name = queue.name


async def close_publisher() -> None:
    global _connection, _channel, _queue_name
    if _channel is not None and not _channel.is_closed:
        await _channel.close()
    if _connection is not None and not _connection.is_closed:
        await _connection.close()
    _channel = None
    _connection = None
    _queue_name = None


async def publish_completion_event(payload: dict) -> None:
    await init_publisher()
    assert _channel is not None
    assert _queue_name is not None
    await _channel.default_exchange.publish(
        aio_pika.Message(
            body=json.dumps(payload).encode("utf-8"),
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            content_type="application/json",
        ),
        routing_key=_queue_name,
    )
