"""Property test for the pure student context assembly.

Feature: ai-assistant, Property 4: Student context matches the reference computation
"""

from decimal import Decimal
from types import SimpleNamespace

from hypothesis import given, settings, strategies as st

from app.services.ai_context import assemble_student_context
from app.services.attendance import summarize
from app.services.marks import summarize_marks

COURSE_IDS = [1, 2, 3]
COURSES = [
    SimpleNamespace(id=cid, code=f"CS{cid}0{cid}", title=f"Course {cid}")
    for cid in COURSE_IDS
]

attendance_strategy = st.lists(
    st.builds(
        SimpleNamespace,
        course_id=st.sampled_from(COURSE_IDS),
        status=st.sampled_from(["present", "absent", "leave"]),
    ),
    max_size=60,
)


@st.composite
def mark_strategy(draw):
    max_score = draw(st.integers(min_value=1, max_value=100))
    score = draw(st.integers(min_value=0, max_value=max_score))
    return SimpleNamespace(
        course_id=draw(st.sampled_from(COURSE_IDS)),
        assessment_type=draw(st.sampled_from(["quiz", "midterm", "final", "assignment"])),
        score=Decimal(score),
        max_score=Decimal(max_score),
        is_published=draw(st.booleans()),
    )


marks_strategy = st.lists(mark_strategy(), max_size=30)


# Feature: ai-assistant, Property 4: Student context matches the reference computation
# **Validates: Requirements 4.3, 4.4, 4.7**
@settings(max_examples=100, deadline=None)
@given(attendance=attendance_strategy, all_marks=marks_strategy)
def test_student_context_matches_reference(attendance, all_marks):
    published = [m for m in all_marks if m.is_published]
    context = assemble_student_context(
        student_name="Test Student",
        roll_number="R-1",
        courses=COURSES,
        attendance_rows=attendance,
        published_marks=published,
        latest_application=None,
        active_allocation=None,
    )

    assert [c["code"] for c in context["courses"]] == [c.code for c in COURSES]
    for course, entry in zip(COURSES, context["courses"]):
        rows = [r for r in attendance if r.course_id == course.id]
        counts = summarize(rows)
        att = entry["attendance"]
        assert att["present"] == counts.present
        assert att["absent"] == counts.absent
        assert att["leave"] == counts.leave
        assert att["total"] == counts.total
        assert att["percentage"] == f"{counts.percentage:.2f}"

        course_published = [m for m in published if m.course_id == course.id]
        assert [
            (m["assessment_type"], m["score"], m["max_score"]) for m in entry["marks"]
        ] == [
            (m.assessment_type, f"{m.score:.2f}", f"{m.max_score:.2f}")
            for m in course_published
        ]
        summary = summarize_marks(course_published)
        assert entry["marks_summary"]["percentage"] == f"{summary.percentage:.2f}"
        assert entry["marks_summary"]["grade"] == summary.grade
