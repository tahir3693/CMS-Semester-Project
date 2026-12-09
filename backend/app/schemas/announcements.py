from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.schemas.dashboards import _Out

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Body = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]


class CourseAnnouncementIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    body: Body


class CourseAnnouncementOut(_Out):
    id: int
    course_id: int
    title: str
    body: str
    created_at: datetime
    posted_by_user_id: int
