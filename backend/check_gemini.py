"""Send one short test prompt to Gemini using the app's settings.

Run from backend/ with the venv active:  python check_gemini.py
Prints SUCCESS, or the exact HTTP status and message returned by Google.
The API key is never printed.
"""
import sys

from google.genai import errors as genai_errors

from app.ai.assistant import GoogleGeminiClient
from app.core.config import get_settings


def main() -> int:
    settings = get_settings()
    if not settings.gemini_api_key.strip():
        print("FAILED: GEMINI_API_KEY is empty")
        return 1
    client = GoogleGeminiClient(settings.gemini_api_key, settings.gemini_model)
    print(f"Model: {settings.gemini_model}")
    try:
        reply = client.generate(
            "You are a connectivity test. Reply briefly.",
            "{}",
            "Reply with the single word: OK",
        )
    except genai_errors.ClientError as exc:
        print(f"FAILED: status={exc.code} message={exc.message}")
        return 1
    except Exception as exc:  # noqa: BLE001
        print(f"FAILED: {type(exc).__name__}: {exc}")
        return 1
    print(f"SUCCESS: {reply.strip()[:80]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
