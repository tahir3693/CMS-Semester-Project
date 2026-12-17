from sqlalchemy import Boolean, ForeignKey, String, UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class HostelBed(Base):
    __tablename__ = "hostel_beds"
    __table_args__ = (
        UniqueConstraint("room_id", "bed_label", name="uq_hostel_beds_room_id_bed_label"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(
        ForeignKey("hostel_rooms.id", ondelete="CASCADE"), nullable=False
    )
    bed_label: Mapped[str] = mapped_column(String(20), nullable=False)
    is_unavailable: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=false()
    )
