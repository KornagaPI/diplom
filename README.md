# Telegram Survey MVP

MVP-платформа для динамического анкетирования через Telegram с админ-панелью, очередью RabbitMQ и аналитикой.

## Что входит

- `api-gateway` — единая точка входа для frontend и webhook-проксирования
- `auth-service` — JWT-авторизация администратора
- `survey-service` — CRUD опросов и хранение структуры анкет
- `bot-service` — Telegram webhook на `aiogram`, FSM/прогресс и публикация события `survey.completed`
- `analytics-service` — consumer RabbitMQ и агрегированная аналитика
- `frontend` — SPA на React Router + Axios + Chart.js + `react-chartjs-2`

## Технологии

- Backend: Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic
- Data: PostgreSQL со схемами `auth`, `surveys`, `bot`, `analytics`
- Messaging: RabbitMQ + `aio-pika`
- Telegram: `aiogram`, только webhook
- Frontend: React, React Router, Axios, Chart.js, `react-chartjs-2`
- Infra: Docker, Docker Compose

## Быстрый старт

1. Скопируйте `.env.example` в `.env`
2. Заполните как минимум:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_USERNAME`
   - `TELEGRAM_WEBHOOK_URL`
3. Запустите проект:

```bash
docker compose up --build
```

## URL после запуска

- Frontend: [http://localhost:3000](http://localhost:3000)
- API Gateway / Swagger: [http://localhost:8000/docs](http://localhost:8000/docs)
- RabbitMQ Management: [http://localhost:15672](http://localhost:15672)

## Учетная запись администратора

- Логин: значение `ADMIN_USERNAME`
- Пароль: значение `ADMIN_PASSWORD`

По умолчанию:

- `admin`
- `admin12345`

## Telegram webhook

В системе не используется polling. Telegram должен отправлять обновления на публичный URL, который проксируется в `bot-service` через gateway:

```text
https://your-public-host.example.com/bot/webhook
```

Именно это значение нужно передать в `TELEGRAM_WEBHOOK_URL`.

Если gateway доступен снаружи, можно выставить webhook так:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook?url=https://your-public-host.example.com/bot/webhook"
```

## Архитектурный поток

1. Администратор входит в SPA через `auth-service`
2. Создает опрос в `survey-service`
3. Получает deep-link вида `https://t.me/<bot>?start=<survey_id>`
4. Пользователь проходит опрос в Telegram
5. `bot-service` хранит FSM/прогресс и ответы в Postgres
6. После завершения бот публикует `survey.completed` в RabbitMQ
7. `analytics-service` читает событие, агрегирует данные и отдает их frontend

## Аналитика

Реализована по правилам задачи:

- `single_choice` → Doughnut chart
- `multiple_choice` → Bar chart
- `text` → таблица ответов

Формат API аналитики:

```json
{
  "survey_id": "uuid",
  "title": "Опрос",
  "questions": [
    {
      "question_id": "uuid",
      "title": "Ваш вопрос",
      "type": "single_choice",
      "results": [
        { "label": "Да", "count": 10 },
        { "label": "Нет", "count": 5 }
      ]
    }
  ]
}
```

## Структура проекта

```text
api-gateway/
auth-service/
survey-service/
bot-service/
analytics-service/
frontend/
docker-compose.yml
README.md
.env.example
```

## Схемы Postgres

- `auth.users`
- `surveys.surveys`
- `surveys.questions`
- `surveys.options`
- `bot.survey_sessions`
- `bot.survey_answers`
- `bot.processed_updates`
- `analytics.processed_submissions`
- `analytics.option_aggregates`
- `analytics.text_answers`

## Swagger

Swagger включен у каждого FastAPI-сервиса. Через gateway доступен основной публичный swagger:

- [http://localhost:8000/docs](http://localhost:8000/docs)

При необходимости можно открыть сервисы внутри docker-сети на их портах `8000`.

## Что реализовано в MVP

- Авторизация администратора через JWT
- CRUD опросов
- Deep-link для Telegram
- Telegram webhook на `aiogram`
- Сохранение прогресса пользователя
- Идемпотентность Telegram updates
- Публикация событий в RabbitMQ
- Асинхронная агрегация аналитики
- SPA-админка с графиками и таблицами

## Ограничения MVP

- Повторное прохождение уже завершенного опроса не поддержано
- Для внешнего Telegram webhook нужен публично доступный URL
- В frontend реализован конструктор для создания и редактирования, без отдельного workflow публикации

## Симуляция ответов

Для тестирования аналитики и нагрузки можно сгенерировать синтетические прохождения опроса без реальных пользователей Telegram. Скрипт публикует события `survey.completed` в RabbitMQ, а `analytics-service` обрабатывает их так же, как ответы от настоящего бота.

Пример запуска на 40 прохождений:

```bash
docker compose exec bot-service python -m app.scripts.simulate_survey_runs 5031b97d-fff9-4174-931b-1d55674a1a24 --count 40
```

Полезные параметры:

- `--count` — сколько прохождений создать
- `--seed` — фиксирует генерацию, чтобы результаты можно было повторить
- `--telegram-start` — с какого synthetic Telegram ID начинать
- `--pause-ms` — пауза между публикациями в очередь
