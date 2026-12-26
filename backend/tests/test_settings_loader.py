"""Unit tests for Settings_Loader (app/core/config.py).

Requirements: 2.1, 2.7
"""
from pathlib import Path

import pytest

from app.core import config
from app.core.config import ConfigError, Settings, get_settings

# GEMINI_API_KEY is optional since the ai-assistant spec (design, Requirement 11.4):
# a missing key loads as "" and the assistant returns its fallback message.
REQUIRED = ["DATABASE_URL", "JWT_SECRET"]
OPTIONAL = ["GEMINI_API_KEY"]
VALUES = {
    "DATABASE_URL": "postgresql://user:pw@localhost:5432/test_db",
    "JWT_SECRET": "unit-test-secret",
    "GEMINI_API_KEY": "unit-test-gemini-key",
}


@pytest.fixture(autouse=True)
def clean_settings(monkeypatch):
    for name in [*REQUIRED, *OPTIONAL, "JWT_EXPIRE_MINUTES"]:
        monkeypatch.delenv(name, raising=False)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _write_env(path: Path, values: dict) -> Path:
    path.write_text("\n".join(f"{k}={v}" for k, v in values.items()) + "\n", encoding="utf-8")
    return path


def _use_env_file(monkeypatch, env_file: Path):
    monkeypatch.setitem(Settings.model_config, "env_file", env_file)


def test_root_env_path_is_absolute_and_in_project_root():
    project_root = Path(__file__).resolve().parents[2]
    assert config.ROOT_ENV_PATH.is_absolute()
    assert config.ROOT_ENV_PATH == project_root / ".env"


def test_loads_env_file_regardless_of_cwd(tmp_path, monkeypatch):
    env_file = _write_env(tmp_path / "root.env", VALUES)
    _use_env_file(monkeypatch, env_file)

    other_dir = tmp_path / "elsewhere"
    other_dir.mkdir()
    for cwd in (other_dir, Path(config.ROOT_ENV_PATH).parent / "backend"):
        monkeypatch.chdir(cwd)
        get_settings.cache_clear()
        s = get_settings()
        assert s.database_url == VALUES["DATABASE_URL"]
        assert s.jwt_secret == VALUES["JWT_SECRET"]
        assert s.gemini_api_key == VALUES["GEMINI_API_KEY"]
        assert s.jwt_expire_minutes == 60


def test_cwd_env_file_is_ignored(tmp_path, monkeypatch):
    """A .env in the working directory must not be used."""
    cwd_dir = tmp_path / "cwd"
    cwd_dir.mkdir()
    _write_env(cwd_dir / ".env", {k: "from-cwd" for k in REQUIRED})
    _use_env_file(monkeypatch, _write_env(tmp_path / "root.env", VALUES))
    monkeypatch.chdir(cwd_dir)

    assert get_settings().jwt_secret == VALUES["JWT_SECRET"]


@pytest.mark.parametrize("missing", REQUIRED)
def test_missing_required_setting_raises_error_naming_it(missing, tmp_path, monkeypatch):
    values = {k: v for k, v in VALUES.items() if k != missing}
    _use_env_file(monkeypatch, _write_env(tmp_path / "root.env", values))

    with pytest.raises(ConfigError) as exc_info:
        get_settings()

    message = str(exc_info.value)
    assert missing in message
    for other in REQUIRED:
        if other != missing:
            assert other not in message


def test_missing_gemini_api_key_loads_as_empty_string(tmp_path, monkeypatch):
    values = {k: v for k, v in VALUES.items() if k != "GEMINI_API_KEY"}
    _use_env_file(monkeypatch, _write_env(tmp_path / "root.env", values))

    assert get_settings().gemini_api_key == ""
