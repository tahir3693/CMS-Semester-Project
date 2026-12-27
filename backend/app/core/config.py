"""Settings_Loader: single source of truth for configuration.

Reads the project-root ``.env`` (resolved from this file's location, not the
current working directory). Real environment variables take precedence.

Usage::

    from app.core.config import get_settings
    settings = get_settings()

``from app.core.config import settings`` also works; it is loaded lazily on
first access, so importing this module never fails on its own.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

# config.py -> core -> app -> backend -> <project root>
ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"


class ConfigError(RuntimeError):
    """Raised when required configuration is missing or invalid."""


class Settings(BaseSettings):
    database_url: str
    jwt_secret: str
    jwt_expire_minutes: int = 60
    # Empty key is allowed: the AI assistant then returns its fallback message.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_PATH,
        env_file_encoding="utf-8",
        extra="ignore",
    )


def _setting_name(error: dict) -> str:
    loc = error.get("loc") or ("?",)
    return str(loc[0]).upper()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load settings once; raise a single-line ConfigError on problems."""
    try:
        return Settings()
    except ValidationError as exc:
        missing = []
        invalid = []
        for err in exc.errors():
            name = _setting_name(err)
            target = missing if err.get("type") == "missing" else invalid
            if name not in target:
                target.append(name)
        parts = []
        if missing:
            parts.append("Missing required setting: " + ", ".join(missing))
        if invalid:
            parts.append("Invalid setting value: " + ", ".join(invalid))
        # `from None` hides the pydantic trace, which could echo secret values.
        raise ConfigError("; ".join(parts)) from None


def __getattr__(name: str):
    # Lazy module-level `settings` so a bad .env doesn't break plain imports.
    if name == "settings":
        return get_settings()
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
