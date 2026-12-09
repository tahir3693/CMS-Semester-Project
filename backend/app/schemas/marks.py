from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.dashboards import Percentage, _Out

AssessmentType = Literal["quiz", "assignment", "midterm", "final"]


class MarkRecordIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: int
    score: Annotated[Decimal, Field(ge=0, max_digits=6, decimal_places=2)]


class MarksUpsertIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_type: AssessmentType
    max_score: Annotated[Decimal, Field(gt=0, le=1000, max_digits=6, decimal_places=2)]
    records: list[MarkRecordIn] = Field(min_length=1)

    @model_validator(mode="after")
    def _scores_within_max(self) -> "MarksUpsertIn":
        for record in self.records:
            if record.score > self.max_score:
                raise ValueError("score must not exceed max_score")
        return self


class MarksPublishIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_type: AssessmentType | None = None


class MarkRecordOut(_Out):
    student_id: int
    score: Decimal
    max_score: Decimal
    is_published: bool


class MarksUpsertOut(_Out):
    course_id: int
    assessment_type: str
    created_count: int
    updated_count: int
    records: list[MarkRecordOut]


class StudentMarkOut(_Out):
    assessment_type: str
    score: Decimal
    max_score: Decimal
    is_published: bool
    published_at: datetime | None = None


class StudentMarksOut(_Out):
    student_id: int
    roll_number: str
    full_name: str
    marks: list[StudentMarkOut]
    total_score: Decimal
    total_max_score: Decimal
    percentage: Percentage
    grade: str


class CourseMarksOut(_Out):
    course_id: int
    students: list[StudentMarksOut]


class MarksPublishOut(_Out):
    course_id: int
    published_count: int
