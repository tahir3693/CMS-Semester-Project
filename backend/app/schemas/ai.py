from pydantic import BaseModel, ConfigDict, field_validator

MAX_QUESTION_LENGTH = 500


class AskRequest(BaseModel):
    # Extra body fields (student_id, user_id, role...) are ignored.
    model_config = ConfigDict(extra="ignore")

    question: str

    @field_validator("question")
    @classmethod
    def _clean(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("question must not be empty")
        if len(v) > MAX_QUESTION_LENGTH:
            raise ValueError("question too long")
        return v


class AskResponse(BaseModel):
    answer: str
    fallback: bool
