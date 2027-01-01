"""Request/response schemas for the Student Portal (/api/v1/students/me/...)."""

import re
from datetime import datetime, time
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.dashboards import Percentage, _Out

PHONE_PATTERN = re.compile(r"^\+?\d{7,15}$")
ADDRESS_MAX_LENGTH = 255
SPECIAL_REQUIREMENTS_MAX_LENGTH = 500
COMPLAINT_MAX_LENGTH = 1000


def _trim_or_none(value: Any) -> Any:
    """Trim strings; blank strings become None. Non-strings pass through."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------- profile


class StudentProfileOut(_Out):
    id: int
    user_id: int
    roll_number: str
    program: str
    full_name: str
    email: str
    phone: str | None = None
    address: str | None = None


class StudentProfilePatch(_Strict):
    phone: str | None = None
    address: str | None = None

    @field_validator("phone", "address", mode="before")
    @classmethod
    def _trim(cls, value: Any) -> Any:
        return _trim_or_none(value)

    @field_validator("phone")
    @classmethod
    def _check_phone(cls, value: str | None) -> str | None:
        if value is not None and not PHONE_PATTERN.fullmatch(value):
            raise ValueError("phone must be 7 to 15 digits with an optional leading +")
        return value

    @field_validator("address")
    @classmethod
    def _check_address(cls, value: str | None) -> str | None:
        if value is not None and len(value) > ADDRESS_MAX_LENGTH:
            raise ValueError(f"address must be at most {ADDRESS_MAX_LENGTH} characters")
        return value

    @model_validator(mode="after")
    def _require_one_field(self) -> "StudentProfilePatch":
        if not ({"phone", "address"} & self.model_fields_set):
            raise ValueError("at least one of phone or address is required")
        return self


# ---------------------------------------------------------------- courses / timetable


class EnrolledCourseOut(_Out):
    id: int
    code: str
    title: str
    faculty_full_name: str


class TimetableSlotOut(_Out):
    day_of_week: str
    start_time: time
    end_time: time
    room: str | None = None
    course_code: str
    course_title: str


# ---------------------------------------------------------------- results


class PublishedResultOut(_Out):
    assessment_type: str
    score: Decimal
    max_score: Decimal
    published_at: datetime


class CourseResultsOut(_Out):
    course_id: int
    course_code: str
    course_title: str
    results: list[PublishedResultOut]
    total_score: Decimal
    total_max_score: Decimal
    percentage: Percentage
    grade: str


class ResultsOut(_Out):
    courses: list[CourseResultsOut]


# ---------------------------------------------------------------- announcements


class AnnouncementOut(_Out):
    id: int
    title: str
    body: str
    created_at: datetime
    course_code: str | None = None


# ---------------------------------------------------------------- hostel


class HostelApplicationCreate(_Strict):
    preferred_room_type: Literal["single", "double", "shared"]
    special_requirements: str | None = None

    @field_validator("special_requirements", mode="before")
    @classmethod
    def _trim(cls, value: Any) -> Any:
        return _trim_or_none(value)

    @field_validator("special_requirements")
    @classmethod
    def _check_length(cls, value: str | None) -> str | None:
        if value is not None and len(value) > SPECIAL_REQUIREMENTS_MAX_LENGTH:
            raise ValueError(
                f"special_requirements must be at most {SPECIAL_REQUIREMENTS_MAX_LENGTH} characters"
            )
        return value


class HostelApplicationView(_Out):
    id: int
    status: str
    preferred_room_type: str
    special_requirements: str | None = None
    remarks: str | None = None
    submitted_at: datetime


class HostelAllocationView(_Out):
    room_number: str
    bed_label: str
    allocated_at: datetime


class HostelMeOut(_Out):
    application: HostelApplicationView | None = None
    allocation: HostelAllocationView | None = None
    can_apply: bool


# ---------------------------------------------------------------- complaints


class ComplaintCreate(_Strict):
    description: str = Field(min_length=1, max_length=COMPLAINT_MAX_LENGTH)

    @field_validator("description", mode="before")
    @classmethod
    def _trim(cls, value: Any) -> Any:
        return value.strip() if isinstance(value, str) else value


class ComplaintOut(_Out):
    id: int
    description: str
    status: str
    created_at: datetime
