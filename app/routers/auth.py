from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.core.database import get_database
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


def _build_token_response(user_doc: dict) -> TokenResponse:
    settings = get_settings()
    user = UserResponse.from_mongo(user_doc)
    access_token = create_access_token(subject=user.id, role=user.role)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
        user=user,
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new user account",
    description="Registers a new user with the default `member` role and returns an access token.",
)
async def register(
    payload: RegisterRequest,
    db=Depends(get_database),
) -> TokenResponse:
    users = db["users"]
    username_lower = payload.username.lower()

    existing = await users.find_one(
        {"$or": [{"email": payload.email}, {"username_lower": username_lower}]}
    )
    if existing is not None:
        if existing.get("email") == payload.email:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This username is already taken.",
        )

    now = datetime.now(timezone.utc)
    user_doc = {
        "username": payload.username,
        "username_lower": username_lower,
        "email": payload.email,
        "full_name": payload.full_name,
        "hashed_password": hash_password(payload.password),
        "role": "member",
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = await users.insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or username already exists.",
        ) from exc

    user_doc["_id"] = result.inserted_id
    return _build_token_response(user_doc)


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate a user",
    description="Validates user email and password and returns a JWT bearer token.",
)
async def login(
    payload: LoginRequest,
    db=Depends(get_database),
) -> TokenResponse:
    user_doc = await db["users"].find_one({"email": payload.email})
    if user_doc is None or not verify_password(
        payload.password, user_doc["hashed_password"]
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user_doc.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user account.",
        )

    return _build_token_response(user_doc)


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve current authenticated user",
    description="Returns the profile of the user authenticated by the Bearer JWT.",
)
async def get_me(
    current_user: UserResponse = Depends(get_current_user),
) -> UserResponse:
    return current_user
