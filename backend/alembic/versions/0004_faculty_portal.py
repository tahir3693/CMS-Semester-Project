"""faculty portal: marks integrity constraints, students.semester

Revision ID: 0004
Revises: 0003
Create Date: 2025-01-04 00:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # marks
    op.create_unique_constraint(
        "uq_marks_student_course_assessment",
        "marks",
        ["student_id", "course_id", "assessment_type"],
    )
    op.create_check_constraint(
        op.f("ck_marks_assessment_type_allowed"),
        "marks",
        "assessment_type IN ('quiz', 'assignment', 'midterm', 'final')",
    )
    op.create_check_constraint(
        op.f("ck_marks_score_range"),
        "marks",
        "score >= 0 AND max_score > 0 AND score <= max_score",
    )

    # students
    op.add_column("students", sa.Column("semester", sa.SmallInteger(), nullable=True))
    op.create_check_constraint(
        op.f("ck_students_semester_range"),
        "students",
        "semester IS NULL OR (semester BETWEEN 1 AND 12)",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_students_semester_range"), "students", type_="check")
    op.drop_column("students", "semester")
    op.drop_constraint(op.f("ck_marks_score_range"), "marks", type_="check")
    op.drop_constraint(op.f("ck_marks_assessment_type_allowed"), "marks", type_="check")
    op.drop_constraint("uq_marks_student_course_assessment", "marks", type_="unique")
