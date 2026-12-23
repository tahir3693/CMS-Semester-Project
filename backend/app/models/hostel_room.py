from sqlalchemy import CheckConstraint, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class HostelRoom(Base):
    __tablename__ = "hostel_rooms"
    __table_args__ = (
        UniqueConstraint("room_number", name="uq_hostel_rooms_room_number"),
        CheckConstraint("capacity > 0", name="capacity_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    room_number: Mapped[str] = mapped_column(String(20), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    building: Mapped[str] = mapped_column(
        String(50), nullable=False, server_default="Main"
    )
