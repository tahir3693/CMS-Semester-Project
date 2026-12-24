"""Documentation deliverable checks (final-polish task 9.6).

Light content tests so the docs cannot drift from the code.

Validates: Requirements 3.1, 3.2, 3.3, 7.11, 8.7, 9.7
"""
import re
import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT = BACKEND_DIR.parent
DOCS = ROOT / "docs"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings  # noqa: E402
from app.main import app  # noqa: E402
import seed  # noqa: E402

try:
    from tests.route_inventory import iter_routes
except ModuleNotFoundError:  # tests/ is not a package under rootdir import mode
    from route_inventory import iter_routes


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


README = ROOT / "README.md"
AUDIT = DOCS / "security-audit.md"
ACCOUNTS = DOCS / "demo-accounts.md"
SCRIPT = DOCS / "demo-script.md"
ER_DIAGRAM = DOCS / "diagrams" / "er-diagram.md"


# ---------------------------------------------------------------- existence
@pytest.mark.parametrize("path", [README, AUDIT, ACCOUNTS, SCRIPT, ER_DIAGRAM])
def test_deliverable_exists_and_not_empty(path):
    assert path.is_file(), f"missing {path}"
    assert _read(path).strip()


# ------------------------------------------------------------------- README
@pytest.mark.parametrize(
    "target",
    [
        "docs/demo-accounts.md",
        "docs/demo-script.md",
        "docs/security-audit.md",
        "docs/diagrams/er-diagram.md",
    ],
)
def test_readme_links_to_docs_and_targets_exist(target):
    text = _read(README)
    assert f"]({target})" in text
    assert (ROOT / target).is_file()


@pytest.mark.parametrize(
    "command",
    [
        "python -m venv venv",
        r".\venv\Scripts\activate",
        "pip install -r requirements.txt",
        "alembic upgrade head",
        "python seed.py",
        "uvicorn app.main:app",
        "npm install",
        "npm run dev",
        "pytest",
        "npm test",
        "Python 3.13",
        "Node.js 18",
        "PostgreSQL",
    ],
)
def test_readme_has_setup_and_test_commands(command):
    assert command in _read(README)


def test_readme_drops_single_branch_statement():
    text = _read(README).lower()
    assert "spec/db-auth" not in text
    assert "only the database" not in text


# ------------------------------------------------------------ demo accounts
def test_demo_accounts_doc_matches_seed():
    text = _read(ACCOUNTS)
    for role, email, password, name in seed.DEMO_ACCOUNTS:
        assert f"`{email}`" in text, f"{email} missing"
        assert f"`{password}`" in text, f"password for {email} missing"
        assert name in text, f"name {name} missing"
    assert f"`{seed.STUDENT_PASSWORD}`" in text
    for i in range(1, len(seed.STUDENT_NAMES) + 1):
        assert f"`{seed.student_email(i)}`" in text
    for name in seed.STUDENT_NAMES:
        assert name in text
    for email in (seed.DEMO_APPLICANT_EMAIL, seed.DEMO_PENDING_EMAIL, seed.DEMO_FACULTY_EMAIL):
        assert email in text


def test_demo_accounts_doc_states_fictional_and_seed_required():
    text = _read(ACCOUNTS).lower()
    assert "fictional" in text
    assert "python seed.py" in text


def test_readme_labels_demo_passwords_fictional():
    text = _read(README)
    assert "fictional demo credentials" in text.lower()
    assert seed.STUDENT_PASSWORD in text


# -------------------------------------------------------------- demo script
def test_demo_script_has_eight_ordered_steps():
    text = _read(SCRIPT)
    numbers = [int(n) for n in re.findall(r"^### Step (\d+)\.", text, flags=re.M)]
    assert numbers == list(range(1, 9))
    for label in ("**Account:**", "**Action:**", "**Expected result:**"):
        assert text.count(label) >= 8


def test_demo_script_has_preconditions_and_reset_procedure():
    text = _read(SCRIPT)
    assert "## Preconditions" in text
    assert "GEMINI_API_KEY" in text
    assert "## Reset procedure" in text
    for command in ("alembic downgrade base", "alembic upgrade head", "python seed.py"):
        assert command in text


def test_demo_script_quoted_fallback_text_matches_assistant():
    text = _read(SCRIPT)
    source = _read(BACKEND_DIR / "app" / "ai" / "assistant.py")
    from app.ai import assistant

    fallback = assistant.FALLBACK_MESSAGE
    assert fallback in text
    assert fallback in source


# ------------------------------------------------------ gitignore / env file
def test_env_is_gitignored():
    lines = [ln.strip() for ln in _read(ROOT / ".gitignore").splitlines()]
    assert ".env" in lines


def test_env_example_covers_settings_and_has_placeholders_only():
    text = _read(ROOT / ".env.example")
    keys = {}
    for line in text.splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            keys[k.strip()] = v.strip()
    for field in Settings.model_fields:
        assert field.upper() in keys, f"{field.upper()} missing from .env.example"
    assert "CORS_ORIGINS" in keys
    assert "your_password" in keys["DATABASE_URL"]
    assert keys["JWT_SECRET"].startswith("change-me")
    assert keys["GEMINI_API_KEY"] in ("", "your-gemini-api-key")


def test_readme_documents_every_env_variable():
    readme = _read(README)
    names = re.findall(r"^([A-Z][A-Z0-9_]*)=", _read(ROOT / ".env.example"), flags=re.M)
    assert names
    for name in names:
        assert f"`{name}`" in readme, f"{name} not documented in README"
    assert "`VITE_API_URL`" in readme


# --------------------------------------------------------------- audit rows
def test_audit_rows_match_route_inventory():
    text = _read(AUDIT)
    routes = iter_routes(app)
    assert routes
    for r in routes:
        assert f"| {r.method} | `{r.path}` |" in text, f"audit row missing: {r.method} {r.path}"
    rows = re.findall(r"^\| (GET|POST|PATCH|PUT|DELETE) \| `([^`]+)` \|", text, flags=re.M)
    assert set(rows) == {(r.method, r.path) for r in routes}, "audit has stale rows"


# ------------------------------------------------------------ secret scans
_SECRET_PATTERNS = {
    "database URL with credentials": re.compile(
        r"postgres(?:ql)?(?:\+\w+)?://[^\s:/@'\"]+:[^\s@'\"]+@"
    ),
    "Google API key": re.compile(r"AIza[0-9A-Za-z_\-]{30,}"),
    "bcrypt hash": re.compile(r"\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}"),
    "hard-coded secret assignment": re.compile(
        r"(?i)\b(jwt_secret|gemini_api_key|secret_key)\b\s*[:=]\s*[\"'][^\"']{8,}[\"']"
    ),
}
_SCAN_SUFFIXES = {".py", ".js", ".jsx", ".ts", ".tsx", ".md", ".json", ".css", ".html"}


def _scan_files(base: Path):
    for path in base.rglob("*"):
        if not path.is_file() or path.suffix not in _SCAN_SUFFIXES:
            continue
        if {"__pycache__", "node_modules"} & set(path.parts):
            continue
        yield path


@pytest.mark.parametrize(
    "base",
    [BACKEND_DIR / "app", ROOT / "frontend" / "src", DOCS],
    ids=["backend/app", "frontend/src", "docs"],
)
def test_no_secret_patterns(base):
    assert base.is_dir()
    hits = []
    for path in _scan_files(base):
        content = path.read_text(encoding="utf-8", errors="ignore")
        for label, pattern in _SECRET_PATTERNS.items():
            if pattern.search(content):
                hits.append(f"{path.relative_to(ROOT)}: {label}")
    assert not hits, hits
