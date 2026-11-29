"""Password hashing (bcrypt) and JWT helpers.

Never log or return password hashes from this module.
"""

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from app.core.config import get_settings

JWT_ALGORITHM = "HS256"
_BCRYPT_MAX_BYTES = 72


def _to_bytes(password: str) -> bytes:
    # bcrypt only uses the first 72 bytes; newer versions raise on longer input.
    return password.encode("utf-8")[:_BCRYPT_MAX_BYTES]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_to_bytes(password), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_to_bytes(password), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(
    subject: str | int,
    role: str,
    expires_minutes: int | None = None,
    secret: str | None = None,
    now: datetime | None = None,
) -> str:
    """Create a signed JWT with claims ``sub``, ``role`` and ``exp``."""
    settings = get_settings()
    minutes = settings.jwt_expire_minutes if expires_minutes is None else expires_minutes
    issued = now or datetime.now(timezone.utc)
    claims: dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "exp": issued + timedelta(minutes=minutes),
    }
    return jwt.encode(claims, secret or settings.jwt_secret, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str, secret: str | None = None) -> dict[str, Any]:
    """Decode and verify a JWT.

    Raises ``jwt.InvalidTokenError`` (incl. ``ExpiredSignatureError`` and
    ``InvalidSignatureError``) when the token is invalid.
    """
    return jwt.decode(
        token,
        secret or get_settings().jwt_secret,
        algorithms=[JWT_ALGORITHM],
        options={"require": ["sub", "role", "exp"]},
    )
