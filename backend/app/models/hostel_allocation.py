from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class HostelAllocation(Base):
    __tablename__ = "hostel_allocations"
    __table_args__ = (
        # At most one active allocation per bed (Requirement 1.6).
        Index(
            "uq_hostel_allocations_active_bed_id",
            "bed_id",
            unique=True,
            postgresql_where=text("active"),
        ),
        # At most one active allocation per application.
        Index(
            "uq_hostel_allocations_active_application_id",
            "application_id",
            unique=True,
            postgresql_where=text("active"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("hostel_applications.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    bed_id: Mapped[int] = mapped_column(
        ForeignKey("hostel_beds.id", ondelete="RESTRICT"), nullable=False
    )
    active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("true")
    )
    allocated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
