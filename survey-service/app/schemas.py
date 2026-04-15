import uuid
from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_validator


class QuestionType(str, Enum):
    text = "text"
    single_choice = "single_choice"
    multiple_choice = "multiple_choice"


class OptionPayload(BaseModel):
    id: uuid.UUID | None = None
    label: str = Field(min_length=1, max_length=255)


class QuestionPayload(BaseModel):
    id: uuid.UUID | None = None
    title: str = Field(min_length=1, max_length=500)
    description: str | None = Field(default=None, max_length=2000)
    type: QuestionType
    options: list[OptionPayload] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_options(self) -> "QuestionPayload":
        if self.type == QuestionType.text and self.options:
            raise ValueError("Text questions cannot contain options")
        if self.type in {QuestionType.single_choice, QuestionType.multiple_choice} and len(self.options) < 2:
            raise ValueError("Choice questions require at least two options")
        return self


class SurveyCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    questions: list[QuestionPayload] = Field(min_length=1)


class SurveyQuestionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    type: QuestionType
    display_order: int
    options: list["SurveyOptionResponse"]


class SurveyOptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str
    display_order: int


class SurveyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    created_by: str
    created_at: datetime
    updated_at: datetime
    questions: list[SurveyQuestionResponse]
    total_questions: int
    deep_link: str


class SurveySummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    total_questions: int
    deep_link: str


SurveyQuestionResponse.model_rebuild()
