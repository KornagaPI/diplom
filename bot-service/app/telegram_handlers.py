from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from aiogram import Dispatcher, F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.filters import CommandStart
from aiogram.filters.command import CommandObject
from aiogram.types import CallbackQuery, InlineKeyboardMarkup, Message
from aiogram.utils.keyboard import InlineKeyboardBuilder
from sqlalchemy import desc, select

from app.broker import publish_completion_event
from app.db import SessionLocal
from app.models import SurveyAnswer, SurveySession
from app.survey_client import fetch_survey

logger = logging.getLogger(__name__)

router = Router()
dispatcher = Dispatcher()
dispatcher.include_router(router)


async def safe_callback_answer(callback: CallbackQuery, text: str, *, show_alert: bool = False) -> None:
    try:
        await callback.answer(text, show_alert=show_alert)
    except TelegramBadRequest as exc:
        if "query is too old" in str(exc).lower() or "query id is invalid" in str(exc).lower():
            logger.warning("Skipped stale callback answer for callback %s", callback.id)
            return
        raise


def get_question(session: SurveySession) -> dict:
    return session.survey_snapshot["questions"][session.current_question_index]


def build_single_choice_keyboard(session: SurveySession, question: dict) -> InlineKeyboardMarkup:
    builder = InlineKeyboardBuilder()
    for index, option in enumerate(question["options"]):
        builder.button(text=option["label"], callback_data=f"s:{session.id}:{index}")
    builder.adjust(1)
    return builder.as_markup()


def build_multi_choice_keyboard(session: SurveySession, question: dict) -> InlineKeyboardMarkup:
    selected = set(session.state_payload.get("selected_indices", []))
    builder = InlineKeyboardBuilder()
    for index, option in enumerate(question["options"]):
        prefix = "☑ " if index in selected else "☐ "
        builder.button(text=f"{prefix}{option['label']}", callback_data=f"m:{session.id}:{index}")
    builder.button(text="Готово", callback_data=f"d:{session.id}")
    builder.adjust(1)
    return builder.as_markup()


def question_prompt(session: SurveySession, question: dict) -> tuple[str, InlineKeyboardMarkup | None]:
    total_questions = len(session.survey_snapshot["questions"])
    base = [
        f"Опрос: {session.survey_snapshot['title']}",
        f"Вопрос {session.current_question_index + 1} из {total_questions}",
        "",
        question["title"],
    ]
    if question.get("description"):
        base.extend(["", question["description"]])

    if question["type"] == "text":
        base.extend(["", "Напишите ответ одним сообщением."])
        return "\n".join(base), None

    if question["type"] == "single_choice":
        base.extend(["", "Выберите один вариант ниже."])
        return "\n".join(base), build_single_choice_keyboard(session, question)

    base.extend(["", "Можно выбрать несколько вариантов, затем нажмите «Готово»."])
    return "\n".join(base), build_multi_choice_keyboard(session, question)


async def send_question(message: Message, session: SurveySession) -> None:
    question = get_question(session)
    text, markup = question_prompt(session, question)
    await message.answer(text, reply_markup=markup)


async def edit_question(callback: CallbackQuery, session: SurveySession) -> None:
    question = get_question(session)
    text, markup = question_prompt(session, question)
    if callback.message is None:
        return
    try:
        await callback.message.edit_text(text, reply_markup=markup)
    except TelegramBadRequest:
        await callback.message.answer(text, reply_markup=markup)


def upsert_answer(
    db_session,
    *,
    session: SurveySession,
    question: dict,
    text_answer: str | None = None,
    option_ids: list[str] | None = None,
) -> None:
    answer = db_session.scalar(
        select(SurveyAnswer).where(
            SurveyAnswer.session_id == session.id,
            SurveyAnswer.question_id == uuid.UUID(question["id"]),
        )
    )
    if answer is None:
        answer = SurveyAnswer(
            session_id=session.id,
            survey_id=session.survey_id,
            question_id=uuid.UUID(question["id"]),
            question_type=question["type"],
        )
        db_session.add(answer)

    answer.text_answer = text_answer
    answer.selected_option_ids = option_ids


async def finalize_session(session: SurveySession) -> None:
    payload_answers = []
    with SessionLocal() as db_session:
        fresh_session = db_session.get(SurveySession, session.id)
        answers = db_session.scalars(select(SurveyAnswer).where(SurveyAnswer.session_id == session.id)).all()

        fresh_session.status = "completed"
        fresh_session.completed_at = datetime.now(timezone.utc)
        fresh_session.state_payload = {}
        db_session.commit()

        for answer in answers:
            payload_answers.append(
                {
                    "question_id": str(answer.question_id),
                    "type": answer.question_type,
                    "text": answer.text_answer,
                    "option_ids": answer.selected_option_ids or [],
                }
            )

    await publish_completion_event(
        {
            "event": "survey.completed",
            "submission_id": str(session.id),
            "survey_id": str(session.survey_id),
            "telegram_user_id": session.telegram_user_id,
            "answers": payload_answers,
        }
    )


async def advance_or_finish(message: Message, session_id: uuid.UUID) -> None:
    completed = False
    with SessionLocal() as db_session:
        session = db_session.get(SurveySession, session_id)
        total_questions = len(session.survey_snapshot["questions"])
        if session.current_question_index + 1 >= total_questions:
            completed = True
        else:
            session.current_question_index += 1
            session.state_payload = {}
            db_session.commit()
            db_session.refresh(session)
            snapshot = session

    if completed:
        await finalize_session(session)
        await message.answer("Спасибо! Опрос завершён, все ответы сохранены.")
    else:
        await send_question(message, snapshot)


def get_active_session(telegram_user_id: int) -> SurveySession | None:
    with SessionLocal() as db_session:
        return db_session.scalar(
            select(SurveySession)
            .where(SurveySession.telegram_user_id == telegram_user_id, SurveySession.status == "in_progress")
            .order_by(desc(SurveySession.updated_at))
        )


@router.message(CommandStart())
async def start_survey(message: Message, command: CommandObject) -> None:
    if not command.args:
        await message.answer("Откройте опрос по специальной ссылке из панели администратора.")
        return

    try:
        survey_id = uuid.UUID(command.args.strip())
    except ValueError:
        await message.answer("Не удалось распознать идентификатор опроса.")
        return

    try:
        survey = await fetch_survey(survey_id)
    except Exception:
        logger.exception("Failed to fetch survey %s", survey_id)
        await message.answer("Не удалось загрузить опрос. Попробуйте ещё раз чуть позже.")
        return

    if message.from_user is None or message.chat is None:
        await message.answer("Не удалось определить пользователя Telegram.")
        return

    with SessionLocal() as db_session:
        session = db_session.scalar(
            select(SurveySession).where(
                SurveySession.telegram_user_id == message.from_user.id,
                SurveySession.survey_id == survey_id,
            )
        )
        if session and session.status == "completed":
            await message.answer("Вы уже завершили этот опрос. Повторное прохождение пока не поддерживается.")
            return

        if session is None:
            session = SurveySession(
                survey_id=survey_id,
                telegram_user_id=message.from_user.id,
                chat_id=message.chat.id,
                survey_snapshot=survey,
                current_question_index=0,
                state_payload={},
            )
            db_session.add(session)
            db_session.commit()
            db_session.refresh(session)
            await message.answer("Опрос начат. Прогресс сохраняется автоматически.")
        else:
            session.chat_id = message.chat.id
            session.survey_snapshot = survey
            db_session.commit()
            db_session.refresh(session)
            await message.answer("Возвращаю вас к сохранённому прогрессу.")

        snapshot = session

    await send_question(message, snapshot)


@router.message(F.text)
async def handle_text_answer(message: Message) -> None:
    if message.from_user is None:
        return

    active_session = get_active_session(message.from_user.id)
    if active_session is None:
        await message.answer("Активный опрос не найден. Откройте ссылку из панели администратора.")
        return

    question = get_question(active_session)
    if question["type"] != "text":
        await message.answer("Для этого вопроса нужно использовать кнопки под сообщением.")
        return

    answer_text = (message.text or "").strip()
    if not answer_text:
        await message.answer("Текстовый ответ не должен быть пустым.")
        return

    with SessionLocal() as db_session:
        session = db_session.get(SurveySession, active_session.id)
        question = get_question(session)
        upsert_answer(db_session, session=session, question=question, text_answer=answer_text)
        db_session.commit()

    await advance_or_finish(message, active_session.id)


@router.callback_query(F.data.startswith("s:"))
async def handle_single_choice(callback: CallbackQuery) -> None:
    if callback.from_user is None or callback.message is None:
        return

    _, session_id_raw, option_index_raw = callback.data.split(":")
    session_id = uuid.UUID(session_id_raw)
    option_index = int(option_index_raw)

    with SessionLocal() as db_session:
        session = db_session.get(SurveySession, session_id)
        if session is None or session.telegram_user_id != callback.from_user.id or session.status != "in_progress":
            await safe_callback_answer(callback, "Сессия опроса недоступна", show_alert=True)
            return

        question = get_question(session)
        if option_index < 0 or option_index >= len(question["options"]):
            await safe_callback_answer(callback, "Некорректный вариант ответа", show_alert=True)
            return

        option_ids = [question["options"][option_index]["id"]]
        upsert_answer(db_session, session=session, question=question, option_ids=option_ids)
        db_session.commit()

    await safe_callback_answer(callback, "Ответ сохранён")
    await advance_or_finish(callback.message, session_id)


@router.callback_query(F.data.startswith("m:"))
async def handle_multi_toggle(callback: CallbackQuery) -> None:
    if callback.from_user is None:
        return

    _, session_id_raw, option_index_raw = callback.data.split(":")
    session_id = uuid.UUID(session_id_raw)
    option_index = int(option_index_raw)

    with SessionLocal() as db_session:
        session = db_session.get(SurveySession, session_id)
        if session is None or session.telegram_user_id != callback.from_user.id or session.status != "in_progress":
            await safe_callback_answer(callback, "Сессия опроса недоступна", show_alert=True)
            return

        question = get_question(session)
        if option_index < 0 or option_index >= len(question["options"]):
            await safe_callback_answer(callback, "Некорректный вариант ответа", show_alert=True)
            return

        selected = set(session.state_payload.get("selected_indices", []))
        if option_index in selected:
            selected.remove(option_index)
        else:
            selected.add(option_index)
        session.state_payload = {"selected_indices": sorted(selected)}
        db_session.commit()
        db_session.refresh(session)
        snapshot = session

    await safe_callback_answer(callback, "Выбор обновлён")
    await edit_question(callback, snapshot)


@router.callback_query(F.data.startswith("d:"))
async def handle_multi_done(callback: CallbackQuery) -> None:
    if callback.from_user is None or callback.message is None:
        return

    _, session_id_raw = callback.data.split(":")
    session_id = uuid.UUID(session_id_raw)

    with SessionLocal() as db_session:
        session = db_session.get(SurveySession, session_id)
        if session is None or session.telegram_user_id != callback.from_user.id or session.status != "in_progress":
            await safe_callback_answer(callback, "Сессия опроса недоступна", show_alert=True)
            return

        selected_indices = session.state_payload.get("selected_indices", [])
        if not selected_indices:
            await safe_callback_answer(callback, "Выберите хотя бы один вариант", show_alert=True)
            return

        question = get_question(session)
        option_ids = [question["options"][index]["id"] for index in selected_indices]
        upsert_answer(db_session, session=session, question=question, option_ids=option_ids)
        db_session.commit()

    await safe_callback_answer(callback, "Ответ сохранён")
    await advance_or_finish(callback.message, session_id)
