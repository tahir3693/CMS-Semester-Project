import logging
import os

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.routers import ai, announcements, auth, courses, faculty, hostel, marks, students

logger = logging.getLogger("app")

API_PREFIX = "/api/v1"
VITE_DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]

def get_cors_origins() -> list[str]:
    """Read CORS_ORIGINS (comma-separated); fall back to the Vite dev origins.

    Wildcard entries ("*") are dropped so the API never allows every origin.
    """
    origins = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "").split(",")]
    origins = [o for o in origins if o and o != "*"]
    return origins or list(VITE_DEV_ORIGINS)


app = FastAPI(title="University CMS API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


for _router in (auth.router, students.router, faculty.router, hostel.router, courses.router, marks.router, announcements.router, ai.router):
    app.include_router(_router, prefix=API_PREFIX)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # Drop the echoed "input"/"ctx" fields so submitted passwords are not reflected.
    errors = [
        {"loc": list(e.get("loc", ())), "msg": e.get("msg", ""), "type": e.get("type", "")}
        for e in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Log only the exception type and route; never request bodies, which can
    # contain passwords, and never user rows, which contain password_hash.
    logger.error(
        "Unhandled error on %s %s: %s",
        request.method,
        request.url.path,
        type(exc).__name__,
    )
    return JSONResponse(
        status_code=500, content={"detail": "Internal server error"}
    )
