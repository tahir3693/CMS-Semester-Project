"""FastAPI dependencies: authentication and role-based access control."""

from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.database import get_db
from app.models.course import Course
from app.models.faculty import Faculty
from app.models.student import Student
from app.models.user import User

# auto_error=False so a missing header yields 401 (not FastAPI's default 403).
_bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Not authenticated",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the authenticated user from the Bearer JWT.

    Returns 401 for a missing, malformed, badly signed or expired token, or
    when the token's subject no longer maps to a user.
    """
    if credentials is None or not credentials.credentials:
        raise _unauthorized()
    try:
        claims = decode_access_token(credentials.credentials)
        user_id = int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise _unauthorized()

    user = db.get(User, user_id)
    if user is None:
        raise _unauthorized()
    return user


def require_role(*roles: str) -> Callable[..., User]:
    """Return a dependency that allows only users whose role is in ``roles``."""

    def _guard(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return user

    # Markers used by the route inventory to detect role-guarded routes.
    _guard.allowed_roles = frozenset(roles)
    _guard.is_role_guard = True
    return _guard


def get_current_student(
    user: User = Depends(require_role("student")),
    db: Session = Depends(get_db),
) -> Student:
    """Load the Student row linked to the authenticated user (via user_id).

    The student is derived only from the JWT-authenticated user, never from a
    client-supplied identifier.
    """
    student = db.scalar(select(Student).where(Student.user_id == user.id))
    if student is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Student profile not found",
        )
    return student


def get_current_faculty(
    user: User = Depends(require_role("faculty")),
    db: Session = Depends(get_db),
) -> Faculty:
    """Load the Faculty row linked to the authenticated user (via user_id)."""
    faculty = db.scalar(select(Faculty).where(Faculty.user_id == user.id))
    if faculty is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Faculty profile not found",
        )
    return faculty


def get_assigned_course(
    course_id: int,
    faculty: Faculty = Depends(get_current_faculty),
    db: Session = Depends(get_db),
) -> Course:
    """Load a course the current faculty member teaches.

    404 when the course does not exist (checked first), 403 when it is
    assigned to a different faculty member.
    """
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Course not found",
        )
    if course.faculty_id != faculty.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )
    return course
