from fastapi import APIRouter, Depends

from app.core.deps import require_role
from app.models.user import User
from app.schemas.auth import HostelAdminProfile

router = APIRouter(prefix="/hostel", tags=["hostel"])


@router.get("/me", response_model=HostelAdminProfile)
def get_my_profile(
    user: User = Depends(require_role("hostel_admin")),
) -> HostelAdminProfile:
    return HostelAdminProfile(
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
    )
