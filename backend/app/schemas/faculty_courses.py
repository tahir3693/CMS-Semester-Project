from datetime import date, time

from app.schemas.dashboards import Percentage, _Out
from app.services.performance import PerformanceStatus


class ClassListEntry(_Out):
    student_id: int
    roll_number: str
    full_name: str
    email: str
    program: str
    semester: int | None = None


class AttendanceSummaryStudent(_Out):
    student_id: int
    roll_number: str
    full_name: str
    present_count: int
    absent_count: int
    leave_count: int
    total_classes: int
    attendance_percentage: Percentage


class AttendanceSummaryOut(_Out):
    course_id: int
    total_classes_held: int
    students: list[AttendanceSummaryStudent]


class AttendanceDateOut(_Out):
    attendance_date: date
    present_count: int
    absent_count: int
    leave_count: int


class FacultySlotOut(_Out):
    slot_id: int
    course_id: int
    course_code: str
    course_title: str
    day_of_week: str
    start_time: time
    end_time: time
    room: str | None = None


class PerformanceStudent(_Out):
    student_id: int
    roll_number: str
    full_name: str
    attendance_percentage: Percentage | None = None
    average_marks_percentage: Percentage | None = None
    status: PerformanceStatus


class PerformanceOut(_Out):
    course_id: int
    students: list[PerformanceStudent]
