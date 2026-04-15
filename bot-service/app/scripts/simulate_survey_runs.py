from __future__ import annotations

import argparse
import asyncio
import random
import uuid
from dataclasses import dataclass

from app.broker import close_publisher, publish_completion_event
from app.survey_client import close_http_client, fetch_survey

TEXT_SNIPPETS = [
    "Стоит сделать интерфейс быстрее и понятнее для новых пользователей.",
    "Хочется видеть больше подсказок по шагам и прогресс прохождения.",
    "Полезно добавить экспорт результатов и фильтры по группам.",
    "Нужна более удобная мобильная версия для просмотра статистики.",
    "Было бы удобно получать напоминание, если опрос не завершён.",
    "Не хватает короткого пояснения перед началом опроса.",
    "Хорошо бы ускорить загрузку аналитики и карточек с результатами.",
    "Полезно улучшить визуализацию и добавить больше подписей на графиках.",
    "Нужно сделать навигацию в панели более заметной и стабильной.",
    "Хочется видеть итоговую сводку сразу после завершения опроса.",
]

SUBJECTS = [
    "интерфейс",
    "скорость работы",
    "аналитику",
    "подсказки",
    "навигацию",
    "мобильную версию",
    "отчёты",
    "уведомления",
]

ACTIONS = [
    "сделать понятнее",
    "ускорить",
    "упростить",
    "расширить",
    "доработать",
    "сделать аккуратнее",
]

OUTCOMES = [
    "чтобы новым пользователям было легче стартовать",
    "чтобы отчёты выглядели убедительнее",
    "чтобы ответы находились быстрее",
    "чтобы администратор тратил меньше времени на проверку",
    "чтобы опросы проходили без задержек",
]


@dataclass(slots=True)
class SimulationOptions:
    survey_id: uuid.UUID
    count: int
    seed: int
    telegram_start: int
    pause_ms: int


def parse_args() -> SimulationOptions:
    parser = argparse.ArgumentParser(
        description="Сгенерировать тестовые прохождения опроса и отправить их через RabbitMQ."
    )
    parser.add_argument("survey_id", type=uuid.UUID, help="UUID опроса")
    parser.add_argument(
        "--count",
        type=int,
        default=25,
        help="Сколько завершённых прохождений сгенерировать (по умолчанию: 25)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=20260415,
        help="Seed для повторяемой генерации данных",
    )
    parser.add_argument(
        "--telegram-start",
        type=int,
        default=700_000_000,
        help="Начальный Telegram user id для синтетических пользователей",
    )
    parser.add_argument(
        "--pause-ms",
        type=int,
        default=20,
        help="Пауза между публикациями в миллисекундах",
    )
    args = parser.parse_args()

    if args.count <= 0:
        parser.error("--count должен быть больше нуля")
    if args.pause_ms < 0:
        parser.error("--pause-ms не может быть отрицательным")

    return SimulationOptions(
        survey_id=args.survey_id,
        count=args.count,
        seed=args.seed,
        telegram_start=args.telegram_start,
        pause_ms=args.pause_ms,
    )


def choose_single_option(question: dict, rng: random.Random) -> list[str]:
    options = question["options"]
    weights = [max(len(options) - index, 1) for index in range(len(options))]
    selected = rng.choices(options, weights=weights, k=1)[0]
    return [selected["id"]]


def choose_multiple_options(question: dict, rng: random.Random) -> list[str]:
    options = question["options"]
    selected_ids: list[str] = []
    for index, option in enumerate(options):
        probability = max(0.25, 0.72 - index * 0.12)
        if rng.random() < probability:
            selected_ids.append(option["id"])

    if not selected_ids:
        selected_ids.append(rng.choice(options)["id"])

    return selected_ids


def build_text_answer(question: dict, rng: random.Random) -> str:
    title = (question.get("title") or "").strip()
    if title:
        subject = title[0].lower() + title[1:]
        return f"Стоит {rng.choice(ACTIONS)} {subject}, {rng.choice(OUTCOMES)}."

    return f"{rng.choice(TEXT_SNIPPETS)} Особенно важно улучшить {rng.choice(SUBJECTS)}."


def build_answer(question: dict, rng: random.Random) -> dict:
    payload = {
        "question_id": question["id"],
        "type": question["type"],
        "text": None,
        "option_ids": [],
    }

    if question["type"] == "text":
        payload["text"] = build_text_answer(question, rng)
        return payload

    if question["type"] == "single_choice":
        payload["option_ids"] = choose_single_option(question, rng)
        return payload

    payload["option_ids"] = choose_multiple_options(question, rng)
    return payload


def build_event_payload(survey: dict, telegram_user_id: int, rng: random.Random) -> dict:
    return {
        "event": "survey.completed",
        "submission_id": str(uuid.uuid4()),
        "survey_id": survey["id"],
        "telegram_user_id": telegram_user_id,
        "answers": [build_answer(question, rng) for question in survey["questions"]],
    }


async def simulate_runs(options: SimulationOptions) -> None:
    rng = random.Random(options.seed)
    survey = await fetch_survey(options.survey_id)
    question_count = len(survey.get("questions", []))

    if question_count == 0:
        raise RuntimeError("В опросе нет вопросов, симуляция невозможна")

    print(f"Опрос: {survey['title']}")
    print(f"Вопросов: {question_count}")
    print(f"Симулируем прохождений: {options.count}")

    try:
        for index in range(options.count):
            telegram_user_id = options.telegram_start + index
            payload = build_event_payload(survey, telegram_user_id=telegram_user_id, rng=rng)
            await publish_completion_event(payload)

            if (index + 1) % 10 == 0 or index + 1 == options.count:
                print(f"Отправлено: {index + 1}/{options.count}")

            if options.pause_ms:
                await asyncio.sleep(options.pause_ms / 1000)
    finally:
        await close_publisher()
        await close_http_client()

    print("Симуляция завершена. Дайте analytics-service несколько секунд на обработку очереди.")


def main() -> None:
    options = parse_args()
    asyncio.run(simulate_runs(options))


if __name__ == "__main__":
    main()
