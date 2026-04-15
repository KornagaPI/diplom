import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import get_current_user_id
from app.db import get_db
from app.models import OptionAggregate, ProcessedSubmission, TextAnswer
from app.schemas import AnalyticsQuestionResponse, AnalyticsResponse, AnalyticsResultItem
from app.survey_client import fetch_survey

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/{survey_id}", response_model=AnalyticsResponse)
async def get_analytics(
    survey_id: uuid.UUID,
    _: uuid.UUID = Depends(get_current_user_id),
    db: Session = Depends(get_db),
) -> AnalyticsResponse:
    survey = await fetch_survey(survey_id)

    option_aggregates = db.scalars(select(OptionAggregate).where(OptionAggregate.survey_id == survey_id)).all()
    text_answers = db.scalars(select(TextAnswer).where(TextAnswer.survey_id == survey_id).order_by(TextAnswer.created_at.desc())).all()
    completed_submissions = db.scalar(
        select(func.count()).select_from(ProcessedSubmission).where(ProcessedSubmission.survey_id == survey_id)
    ) or 0

    counts_map: dict[tuple[str, str], int] = {
        (str(item.question_id), str(item.option_id)): item.count for item in option_aggregates
    }
    text_map: dict[str, list[str]] = {}
    for item in text_answers:
        text_map.setdefault(str(item.question_id), []).append(item.answer_text)

    questions: list[AnalyticsQuestionResponse] = []
    for question in survey["questions"]:
        if question["type"] == "text":
            results = [AnalyticsResultItem(text=value) for value in text_map.get(question["id"], [])]
        else:
            results = [
                AnalyticsResultItem(
                    label=option["label"],
                    count=counts_map.get((question["id"], option["id"]), 0),
                )
                for option in question["options"]
            ]

        questions.append(
            AnalyticsQuestionResponse(
                question_id=uuid.UUID(question["id"]),
                title=question["title"],
                type=question["type"],
                results=results,
            )
        )

    return AnalyticsResponse(
        survey_id=survey_id,
        title=survey["title"],
        completed_submissions=completed_submissions,
        questions=questions,
    )
