from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, PlainSerializer

# Percentages are serialized as fixed two-decimal strings, e.g. "12.34".
Percentage = Annotated[
    Decimal, PlainSerializer(lambda v: f"{v:.2f}", return_type=str, when_used="json")
]


class _Out(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")


class StudentProfileSummary(_Out):
    full_name: str
    email: str
    roll_number: str
    program: str


class LatestResultOut(_Out):
    course_code: str
    course_title: str
    assessment_type: str
    score: Decimal
    max_score: Decimal


class LatestAnnouncementOut(_Out):
    title: str
    body: str
    created_at: datetime
    course_code: str | None = None


class HostelApplicationSummary(_Out):
    status: str
    rejection_reason: str | None = None


class StudentDashboardOut(_Out):
    profile: StudentProfileSummary
    enrolled_courses_count: int
    overall_attendance_percentage: Percentage
    latest_results: list[LatestResultOut]
    latest_announcements: list[LatestAnnouncementOut]
    hostel_application: HostelApplicationSummary | None = None


class CourseAttendanceSummary(_Out):
    course_id: int
    course_code: str
    course_title: str
    present_count: int
    absent_count: int
    leave_count: int
    total_classes: int
    attendance_percentage: Percentage


class StudentAttendanceOut(_Out):
    overall_attendance_percentage: Percentage
    courses: list[CourseAttendanceSummary]


class AssignedCourseOut(_Out):
    id: int
    code: str
    title: str
    enrolled_students_count: int


class RecentAttendanceOut(_Out):
    course_id: int
    attendance_date: date | None = None
    present_count: int = 0
    absent_count: int = 0
    leave_count: int = 0


class FacultyDashboardOut(_Out):
    assigned_courses: list[AssignedCourseOut]
    total_enrolled_students: int
    recent_attendance: list[RecentAttendanceOut]
