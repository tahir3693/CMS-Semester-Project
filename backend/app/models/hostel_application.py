from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class HostelApplication(Base):
    __tablename__ = "hostel_applications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')", name="status_valid"
        ),
        CheckConstraint(
            "preferred_room_type IN ('single', 'double', 'shared')",
            name="preferred_room_type",
        ),
        Index(
            "uq_hostel_applications_active_student_id",
            "student_id",
            unique=True,
            postgresql_where=text("status IN ('pending', 'approved')"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="pending"
    )
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    preferred_room_type: Mapped[str] = mapped_column(
        String(10), nullable=False, server_default="double"
    )
    special_requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
