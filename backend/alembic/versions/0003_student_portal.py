"""student portal: profile fields, hostel application preferences, complaint timestamp

Revision ID: 0003
Revises: 0002
Create Date: 2025-01-03 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # students
    op.add_column("students", sa.Column("phone", sa.String(20), nullable=True))
    op.add_column("students", sa.Column("address", sa.String(255), nullable=True))

    # hostel_applications
    op.add_column(
        "hostel_applications",
        sa.Column("preferred_room_type", sa.String(10), nullable=False, server_default="double"),
    )
    op.create_check_constraint(
        op.f("ck_hostel_applications_preferred_room_type"),
        "hostel_applications",
        "preferred_room_type IN ('single', 'double', 'shared')",
    )
    op.add_column("hostel_applications", sa.Column("special_requirements", sa.Text(), nullable=True))
    op.create_index(
        "uq_hostel_applications_active_student_id",
        "hostel_applications",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'approved')"),
    )

    # complaints
    op.add_column(
        "complaints",
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_column("complaints", "created_at")
    op.drop_index(
        "uq_hostel_applications_active_student_id",
        table_name="hostel_applications",
        postgresql_where=sa.text("status IN ('pending', 'approved')"),
    )
    op.drop_column("hostel_applications", "special_requirements")
    op.drop_constraint(
        op.f("ck_hostel_applications_preferred_room_type"), "hostel_applications", type_="check"
    )
    op.drop_column("hostel_applications", "preferred_room_type")
    op.drop_column("students", "address")
    op.drop_column("students", "phone")
