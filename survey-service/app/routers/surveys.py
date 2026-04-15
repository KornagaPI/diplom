import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.auth import get_current_user_id, verify_internal_key
from app.config import get_settings
from app.db import get_db
from app.models import Option, Question, Survey
from app.schemas import QuestionPayload, SurveyCreateRequest, SurveyResponse, SurveySummaryResponse

router = APIRouter(tags=["surveys"])
settings = get_settings()


def build_deep_link(survey_id: uuid.UUID) -> str:
    return f"https://t.me/{settings.telegram_bot_username}?start={survey_id}"


def serialize_survey(survey: Survey) -> SurveyResponse:
    return SurveyResponse.model_validate(
        {
            **survey.__dict__,
            "questions": survey.questions,
            "total_questions": len(survey.questions),
            "deep_link": build_deep_link(survey.id),
        }
    )


def apply_questions(survey: Survey, questions: list[QuestionPayload]) -> None:
    survey.questions.clear()
    for question_index, question_payload in enumerate(questions):
        question = Question(
            title=question_payload.title,
            description=question_payload.description,
            type=question_payload.type.value,
            display_order=question_index,
        )
        for option_index, option_payload in enumerate(question_payload.options):
            question.options.append(Option(label=option_payload.label, display_order=option_index))
        survey.questions.append(question)


@router.get("/surveys", response_model=list[SurveySummaryResponse])
def list_surveys(
    _: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> list[SurveySummaryResponse]:
    surveys = db.scalars(select(Survey).options(selectinload(Survey.questions)).order_by(Survey.created_at.desc())).all()
    return [
        SurveySummaryResponse.model_validate(
            {
                **survey.__dict__,
                "total_questions": len(survey.questions),
                "deep_link": build_deep_link(survey.id),
            }
        )
        for survey in surveys
    ]


@router.post("/surveys", response_model=SurveyResponse, status_code=status.HTTP_201_CREATED)
def create_survey(
    payload: SurveyCreateRequest,
    current_user_id: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SurveyResponse:
    survey = Survey(title=payload.title, description=payload.description, created_by=str(current_user_id))
    apply_questions(survey, payload.questions)
    db.add(survey)
    db.commit()
    db.refresh(survey)
    survey = db.scalar(
        select(Survey)
        .options(selectinload(Survey.questions).selectinload(Question.options))
        .where(Survey.id == survey.id)
    )
    return serialize_survey(survey)


@router.get("/surveys/{survey_id}", response_model=SurveyResponse)
def get_survey(
    survey_id: uuid.UUID,
    _: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SurveyResponse:
    survey = db.scalar(
        select(Survey)
        .options(selectinload(Survey.questions).selectinload(Question.options))
        .where(Survey.id == survey_id)
    )
    if not survey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survey not found")
    return serialize_survey(survey)


@router.put("/surveys/{survey_id}", response_model=SurveyResponse)
def update_survey(
    survey_id: uuid.UUID,
    payload: SurveyCreateRequest,
    _: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> SurveyResponse:
    survey = db.scalar(
        select(Survey)
        .options(selectinload(Survey.questions).selectinload(Question.options))
        .where(Survey.id == survey_id)
    )
    if not survey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survey not found")

    survey.title = payload.title
    survey.description = payload.description
    apply_questions(survey, payload.questions)
    db.add(survey)
    db.commit()
    db.refresh(survey)
    survey = db.scalar(
        select(Survey)
        .options(selectinload(Survey.questions).selectinload(Question.options))
        .where(Survey.id == survey_id)
    )
    return serialize_survey(survey)


@router.delete("/surveys/{survey_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_survey(
    survey_id: uuid.UUID,
    _: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> Response:
    survey = db.get(Survey, survey_id)
    if not survey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survey not found")
    db.delete(survey)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/internal/surveys/{survey_id}", response_model=SurveyResponse, dependencies=[Depends(verify_internal_key)])
def get_survey_internal(survey_id: uuid.UUID, db: Session = Depends(get_db)) -> SurveyResponse:
    survey = db.scalar(
        select(Survey)
        .options(selectinload(Survey.questions).selectinload(Question.options))
        .where(Survey.id == survey_id)
    )
    if not survey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Survey not found")
    return serialize_survey(survey)
