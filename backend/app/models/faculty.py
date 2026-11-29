from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class Faculty(Base):
    __tablename__ = "faculty"
    __table_args__ = (UniqueConstraint("user_id", name="uq_faculty_user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    department: Mapped[str] = mapped_column(String(100), nullable=False)
