from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

AttendanceStatus = Literal["present", "absent", "leave"]


class AttendanceRecordIn(BaseModel):
    student_id: int
    status: AttendanceStatus


class AttendanceUpsertIn(BaseModel):
    attendance_date: date
    records: list[AttendanceRecordIn] = Field(min_length=1)

    @field_validator("attendance_date")
    @classmethod
    def _not_in_future(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("attendance_date must not be in the future")
        return value


class AttendanceRosterEntry(BaseModel):
    student_id: int
    roll_number: str
    full_name: str
    status: AttendanceStatus | None


class AttendanceRosterOut(BaseModel):
    course_id: int
    date: date
    students: list[AttendanceRosterEntry]


class AttendanceUpsertOut(BaseModel):
    course_id: int
    attendance_date: date
    created_count: int
    updated_count: int
    records: list[AttendanceRecordIn]
