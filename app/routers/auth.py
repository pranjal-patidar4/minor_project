import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from bson import ObjectId

from app.core.config import get_settings
from app.core.database import get_database
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.schemas.auth import (
    SUPER_ADMIN_EMAILS,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UpdateProfileRequest,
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
    hashed_password = await asyncio.to_thread(hash_password, payload.password)
    user_doc = {
        "username": payload.username,
        "username_lower": username_lower,
        "email": payload.email,
        "full_name": payload.full_name,
        "hashed_password": hashed_password,
        "role": "admin" if payload.email in SUPER_ADMIN_EMAILS else "member",
        "adminColleges": [],
        "adminCommunities": [],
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
    password_ok = (
        await asyncio.to_thread(
            verify_password, payload.password, user_doc["hashed_password"]
        )
        if user_doc is not None
        else False
    )
    if user_doc is None or not password_ok:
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


@router.patch(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update current authenticated user profile",
)
async def update_me(
    payload: UpdateProfileRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> UserResponse:
    updates = {
        "full_name": payload.full_name.strip() if payload.full_name else None,
        "college": payload.college.strip() if payload.college else None,
        "department": payload.department.strip() if payload.department else None,
        "year": payload.year.strip() if payload.year else None,
        "bio": payload.bio.strip() if payload.bio else None,
        "updated_at": datetime.now(timezone.utc),
    }
    await db["users"].update_one({"_id": ObjectId(current_user.id)}, {"$set": updates})
    updated_doc = await db["users"].find_one({"_id": ObjectId(current_user.id)})

    # Keep Student Directory in sync when a logged-in user saves college & department
    if updates["college"] and updates["department"]:
        students = db["students"]
        display_name = updates["full_name"] or current_user.username
        initials = "".join(part[0].upper() for part in display_name.split()[:2] if part) or "ST"
        existing_student = await students.find_one({"userId": current_user.id})
        if existing_student is not None:
            await students.update_one(
                {"userId": current_user.id},
                {
                    "$set": {
                        "name": display_name,
                        "initials": initials,
                        "college": updates["college"],
                        "department": updates["department"],
                        "year": updates["year"] or existing_student.get("year", "1st Year"),
                        "about": updates["bio"] or existing_student.get("about"),
                    }
                },
            )
        else:
            all_students = await students.find({}, {"_id": 0}).sort("id", 1).to_list(500)
            next_id = max((int(s.get("id", 0)) for s in all_students), default=0) + 1
            await students.insert_one(
                {
                    "id": next_id,
                    "userId": current_user.id,
                    "name": display_name,
                    "initials": initials,
                    "college": updates["college"],
                    "department": updates["department"],
                    "year": updates["year"] or "1st Year",
                    "skills": ["Student"],
                    "about": updates["bio"] or "Campus community member.",
                    "projects": [],
                    "achievements": [],
                }
            )

    return UserResponse.from_mongo(updated_doc)
