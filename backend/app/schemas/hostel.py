from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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


def _trim(value: Any) -> Any:
    """Trim strings; non-strings pass through for the type check to reject."""
    return value.strip() if isinstance(value, str) else value


def _trim_or_none(value: Any) -> Any:
    """Trim strings; blank strings become None."""
    if isinstance(value, str):
        return value.strip() or None
    return value


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _require_supplied(model: BaseModel, names: tuple[str, ...], label: str) -> None:
    """At least one of ``names`` must be in model_fields_set."""
    if not (set(names) & model.model_fields_set):
        raise ValueError(f"at least one of {label} is required")


def _reject_null(model: BaseModel, names: tuple[str, ...]) -> None:
    for name in names:
        if name in model.model_fields_set and getattr(model, name) is None:
            raise ValueError(f"{name} cannot be null")


# --- Rooms and beds ---------------------------------------------------------


class RoomCreateIn(_Strict):
    building: str = Field(min_length=1, max_length=50)
    room_number: str = Field(min_length=1, max_length=20)
    capacity: int = Field(ge=1, le=20)

    @field_validator("building", "room_number", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return _trim(value)


class RoomPatchIn(_Strict):
    building: str | None = Field(default=None, min_length=1, max_length=50)
    room_number: str | None = Field(default=None, min_length=1, max_length=20)
    capacity: int | None = Field(default=None, ge=1, le=20)

    @field_validator("building", "room_number", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return _trim(value)

    @model_validator(mode="after")
    def _require_one_field(self) -> "RoomPatchIn":
        names = ("building", "room_number", "capacity")
        _require_supplied(self, names, "building, room_number or capacity")
        _reject_null(self, names)
        return self


class BedOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    bed_label: str
    is_unavailable: bool
    status: Literal["available", "occupied", "unavailable"]
    resident_full_name: str | None = None
    resident_roll_number: str | None = None


class RoomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    building: str
    room_number: str
    capacity: int
    occupancy: int
    available_beds_count: int
    occupied_beds_count: int
    unavailable_beds_count: int
    beds: list[BedOut]


class BedCreateIn(_Strict):
    bed_label: str = Field(min_length=1, max_length=20)

    @field_validator("bed_label", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return _trim(value)


class BedPatchIn(_Strict):
    is_unavailable: bool | None = None
    bed_label: str | None = Field(default=None, min_length=1, max_length=20)

    @field_validator("bed_label", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return _trim(value)

    @model_validator(mode="after")
    def _require_one_field(self) -> "BedPatchIn":
        names = ("is_unavailable", "bed_label")
        _require_supplied(self, names, "is_unavailable or bed_label")
        _reject_null(self, names)
        return self


# --- Applications (detail) and allocations ---------------------------------


class AllocationSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    room_building: str
    room_number: str
    bed_label: str


class HostelApplicationDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    student_full_name: str
    student_roll_number: str
    student_program: str
    status: str
    rejection_reason: str | None = None
    submitted_at: datetime
    preferred_room_type: str
    special_requirements: str | None = None
    allocation: AllocationSummaryOut | None = None


class AllocationCreateIn(_Strict):
    application_id: int
    bed_id: int


class AllocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    application_id: int
    bed_id: int
    room_building: str
    room_number: str
    bed_label: str
    student_full_name: str
    student_roll_number: str
    active: bool
    allocated_at: datetime


class AllocationReleaseIn(_Strict):
    active: Literal[False]


# --- Complaints -------------------------------------------------------------


class ComplaintAssigneeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    full_name: str


class ComplaintOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    status: str
    description: str
    created_at: datetime
    student_full_name: str
    student_roll_number: str
    room_number: str | None = None
    bed_label: str | None = None
    assigned_to: ComplaintAssigneeOut | None = None
    resolved_at: datetime | None = None
    resolution_note: str | None = None


class ComplaintPatchIn(_Strict):
    status: Literal["in_progress", "resolved"] | None = None
    assigned_to_user_id: int | None = None
    resolution_note: str | None = Field(default=None, max_length=500)

    @field_validator("resolution_note", mode="before")
    @classmethod
    def _trim_note(cls, value: Any) -> Any:
        return _trim_or_none(value)

    @model_validator(mode="after")
    def _require_one_field(self) -> "ComplaintPatchIn":
        # model_fields_set keeps assigned_to_user_id=null (clear) distinct
        # from an omitted field.
        _require_supplied(
            self,
            ("status", "assigned_to_user_id", "resolution_note"),
            "status, assigned_to_user_id or resolution_note",
        )
        if "status" in self.model_fields_set and self.status is None:
            raise ValueError("status cannot be null")
        return self


# --- Announcements ----------------------------------------------------------


class HostelAnnouncementCreateIn(_Strict):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)

    @field_validator("title", "body", mode="before")
    @classmethod
    def _trim_text(cls, value: Any) -> Any:
        return _trim(value)


class HostelAnnouncementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int
    title: str
    body: str
    created_at: datetime


# --- Dashboard --------------------------------------------------------------


class HostelDashboardOut(BaseModel):
    total_rooms: int
    available_beds: int
    pending_applications: int
    open_complaints: int
    total_beds: int
    occupied_beds: int
    unavailable_beds: int
    in_progress_complaints: int
    approved_unallocated_applications: int