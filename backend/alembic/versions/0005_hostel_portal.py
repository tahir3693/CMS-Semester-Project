"""hostel portal: room building, bed availability, complaint assignment/resolution,
one active allocation per application

Revision ID: 0005
Revises: 0004
Create Date: 2025-01-05 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # hostel_rooms
    op.add_column(
        "hostel_rooms",
        sa.Column(
            "building", sa.String(length=50), nullable=False, server_default="Main"
        ),
    )

    # hostel_beds
    op.add_column(
        "hostel_beds",
        sa.Column(
            "is_unavailable",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )

    # complaints
    op.add_column(
        "complaints",
        sa.Column("assigned_to_user_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        op.f("fk_complaints_assigned_to_user_id_users"),
        "complaints",
        "users",
        ["assigned_to_user_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.add_column(
        "complaints",
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("complaints", sa.Column("resolution_note", sa.Text(), nullable=True))

    # hostel_allocations: at most one active allocation per application
    op.create_index(
        "uq_hostel_allocations_active_application_id",
        "hostel_allocations",
        ["application_id"],
        unique=True,
        postgresql_where=sa.text("active"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_hostel_allocations_active_application_id",
        table_name="hostel_allocations",
        postgresql_where=sa.text("active"),
    )
    op.drop_column("complaints", "resolution_note")
    op.drop_column("complaints", "resolved_at")
    op.drop_constraint(
        op.f("fk_complaints_assigned_to_user_id_users"), "complaints", type_="foreignkey"
    )
    op.drop_column("complaints", "assigned_to_user_id")
    op.drop_column("hostel_beds", "is_unavailable")
    op.drop_column("hostel_rooms", "building")
