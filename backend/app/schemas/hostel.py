from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator


class HostelApplicationOut(BaseModel):
    """List/review item. Exposes only the listed fields, never user internals."""

    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    student_full_name: str
    student_roll_number: str
    status: str
    rejection_reason: str | None = None
    submitted_at: datetime


class HostelApplicationReviewIn(BaseModel):
    status: Literal["approved", "rejected"]
    rejection_reason: str | None = None

    @model_validator(mode="after")
    def _check_reason(self) -> "HostelApplicationReviewIn":
        if self.status == "approved":
            self.rejection_reason = None
            return self
        reason = (self.rejection_reason or "").strip()
        if not 1 <= len(reason) <= 500:
            raise ValueError(
                "rejection_reason is required (1 to 500 characters) when rejecting"
            )
        self.rejection_reason = reason
        return self


class HostelDashboardOut(BaseModel):
    total_rooms: int
    available_beds: int
    pending_applications: int
    open_complaints: int
