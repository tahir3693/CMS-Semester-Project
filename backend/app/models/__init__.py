"""Import every model so Base.metadata is fully populated (used by Alembic)."""

from app.models.ai_chat_log import AIChatLog
from app.models.announcement import Announcement
from app.models.attendance import Attendance
from app.models.complaint import Complaint
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.hostel_allocation import HostelAllocation
from app.models.hostel_application import HostelApplication
from app.models.hostel_bed import HostelBed
from app.models.hostel_room import HostelRoom
from app.models.mark import Mark
from app.models.student import Student
from app.models.timetable_slot import TimetableSlot
from app.models.user import User

__all__ = [
    "AIChatLog",
    "Announcement",
    "Attendance",
    "Complaint",
    "Course",
    "Enrollment",
    "Faculty",
    "HostelAllocation",
    "HostelApplication",
    "HostelBed",
    "HostelRoom",
    "Mark",
    "Student",
    "TimetableSlot",
    "User",
]
