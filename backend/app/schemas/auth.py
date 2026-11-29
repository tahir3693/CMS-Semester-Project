from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


class ErrorResponse(BaseModel):
    detail: str


class _ProfileBase(BaseModel):
    """Base for profile responses. Never includes password_hash."""

    model_config = ConfigDict(from_attributes=True, extra="ignore")


class StudentProfile(_ProfileBase):
    id: int
    user_id: int
    roll_number: str
    program: str
    full_name: str
    email: str


class FacultyProfile(_ProfileBase):
    id: int
    user_id: int
    department: str
    full_name: str
    email: str


class HostelAdminProfile(_ProfileBase):
    user_id: int
    full_name: str
    email: str
    role: str
