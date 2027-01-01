import logging

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.assistant import (
    AskResult,
    GeminiClient,
    answer_question,
    get_gemini_client,
)
from app.core.deps import require_role
from app.database import get_db
from app.models.ai_chat_log import AIChatLog
from app.models.user import User
from app.schemas.ai import AskRequest, AskResponse
from app.services.ai_context import build_context
from app.services.course_matching import (
    CourseRef,
    direct_answer,
    load_course_catalog,
    match_courses,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


def _answer(
    db: Session, user: User, client: GeminiClient, context: dict, question: str
) -> AskResult:
    """Resolve course names for students, then ask the model if needed.

    A question naming only a course the student is not enrolled in, or an
    abbreviation that fits several enrolled courses, gets a fixed reply built
    from the student's own course list. Nothing is sent to the model then.
    """
    if user.role == "student":
        entries = context["courses"]
        enrolled = [CourseRef(c["code"], c["title"]) for c in entries]
        match = match_courses(question, enrolled, load_course_catalog(db))
        reply = direct_answer(match, entries)
        if reply is not None:
            return AskResult(reply, False)
        if match.kind == "enrolled":
            context = {**context, "course_match": [c.code for c in match.courses]}
    return answer_question(client, context, question)


@router.post("/ask", response_model=AskResponse)
def ask(
    body: AskRequest,
    user: User = Depends(require_role("student", "faculty", "hostel_admin")),
    db: Session = Depends(get_db),
    client: GeminiClient = Depends(get_gemini_client),
) -> AskResponse:
    context = build_context(db, user)
    result = _answer(db, user, client, context, body.question)

    try:
        db.add(
            AIChatLog(user_id=user.id, question=body.question, answer=result.answer)
        )
        db.commit()
    except Exception as exc:  # noqa: BLE001 - logging must never break the answer
        db.rollback()
        logger.error("Failed to write AI chat log: %s", type(exc).__name__)

    return AskResponse(answer=result.answer, fallback=result.fallback)
