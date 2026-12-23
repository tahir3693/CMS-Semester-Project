"""Feature: ai-assistant, Property 6: Contexts never contain secrets.

**Validates: Requirements 7.3**
"""
import json
import uuid
from datetime import date

from hypothesis import HealthCheck, given, settings, strategies as st

from app.core.config import get_settings
from app.models.attendance import Attendance
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.faculty import Faculty
from app.models.hostel_application import HostelApplication
from app.models.student import Student
from app.models.user import User
from app.services.ai_context import build_context

_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$./-_"
_body_st = st.text(alphabet=_ALPHABET, min_size=20, max_size=60)
# Realistic prefixes keep generated secrets from colliding with ordinary context text.
hash_st = _body_st.map(lambda s: "$2b$12$" + s)
token_st = _body_st.map(lambda s: "eyJ" + s)
key_st = _body_st.map(lambda s: "AIza" + s)


def _user(db, role, name, password_hash):
    user = User(
        email=f"{uuid.uuid4().hex}@example.test",
        password_hash=password_hash,
        role=role,
        full_name=name,
    )
    db.add(user)
    db.flush()
    return user


@settings(max_examples=100, deadline=None, suppress_health_check=list(HealthCheck))
@given(
    hashes=st.lists(hash_st, min_size=4, max_size=4, unique=True),
    token=token_st,
    api_key=key_st,
    statuses=st.lists(st.sampled_from(["present", "absent", "leave"]), max_size=5),
)
def test_property_6_contexts_never_contain_secrets(
    db_session, hashes, token, api_key, statuses
):
    # Feature: ai-assistant, Property 6: Contexts never contain secrets
    nested = db_session.begin_nested()
    try:
        s1 = _user(db_session, "student", "Fictional Student One", hashes[0])
        s2 = _user(db_session, "student", "Fictional Student Two", hashes[1])
        fac = _user(db_session, "faculty", "Fictional Faculty", hashes[2])
        adm = _user(db_session, "hostel_admin", "Fictional Warden", hashes[3])

        st1 = Student(user_id=s1.id, roll_number=f"R-{uuid.uuid4().hex[:8]}", program="BSSE")
        st2 = Student(user_id=s2.id, roll_number=f"R-{uuid.uuid4().hex[:8]}", program="BSSE")
        fac_row = Faculty(user_id=fac.id, department="Computer Science")
        db_session.add_all([st1, st2, fac_row])
        db_session.flush()

        course = Course(
            code=f"C{uuid.uuid4().hex[:10]}".upper(), title="Fictional Course",
            faculty_id=fac_row.id,
        )
        db_session.add(course)
        db_session.flush()
        for student in (st1, st2):
            db_session.add(Enrollment(student_id=student.id, course_id=course.id))
            for day, status in enumerate(statuses, start=1):
                db_session.add(
                    Attendance(
                        student_id=student.id, course_id=course.id,
                        attendance_date=date(2024, 1, day), status=status,
                    )
                )
        db_session.add(HostelApplication(student_id=st2.id, status="pending"))
        db_session.flush()

        # The configured key is also checked when one exists in the environment.
        configured_key = get_settings().gemini_api_key
        secrets = [*hashes, token, api_key]
        if configured_key:
            secrets.append(configured_key)

        for user in (s1, s2, fac, adm):
            serialized = json.dumps(build_context(db_session, user), default=str)
            assert "password_hash" not in serialized
            assert "Bearer" not in serialized and "bearer" not in serialized
            for secret in secrets:
                assert secret not in serialized
    finally:
        nested.rollback()
