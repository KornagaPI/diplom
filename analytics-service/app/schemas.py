import uuid

from pydantic import BaseModel


class AnalyticsResultItem(BaseModel):
    label: str | None = None
    count: int | None = None
    text: str | None = None


class AnalyticsQuestionResponse(BaseModel):
    question_id: uuid.UUID
    title: str
    type: str
    results: list[AnalyticsResultItem]


class AnalyticsResponse(BaseModel):
    survey_id: uuid.UUID
    title: str
    completed_submissions: int
    questions: list[AnalyticsQuestionResponse]
