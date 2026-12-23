import logging

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.assistant import GeminiClient, answer_question, get_gemini_client
from app.core.deps import require_role
from app.database import get_db
from app.models.ai_chat_log import AIChatLog
from app.models.user import User
from app.schemas.ai import AskRequest, AskResponse
from app.services.ai_context import build_context

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/ask", response_model=AskResponse)
def ask(
    body: AskRequest,
    user: User = Depends(require_role("student", "faculty", "hostel_admin")),
    db: Session = Depends(get_db),
    client: GeminiClient = Depends(get_gemini_client),
) -> AskResponse:
    context = build_context(db, user)
    result = answer_question(client, context, body.question)

    try:
        db.add(
            AIChatLog(user_id=user.id, question=body.question, answer=result.answer)
        )
        db.commit()
    except Exception as exc:  # noqa: BLE001 - logging must never break the answer
        db.rollback()
        logger.error("Failed to write AI chat log: %s", type(exc).__name__)

    return AskResponse(answer=result.answer, fallback=result.fallback)
