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


def _make_initials(name: str) -> str:
    parts = [part[0].upper() for part in name.split() if part]
    return ("".join(parts[:2]) or "ST")


def _make_short_code(name: str) -> str:
    words = [w for w in name.split() if w]
    if len(words) == 1:
        return words[0][:6].upper()
    return "".join(w[0].upper() for w in words[:6]) or "CP"


async def ensure_campus_for_student(
    db,
    *,
    college: str,
    user_email: str,
    institution_type: str = "college",
    city: str | None = None,
    state: str | None = None,
) -> dict | None:
    """Ensure a student's college/school exists in `universities` and includes the student email."""
    clean_college = " ".join(college.split())
    if not clean_college:
        return None

    universities = db["universities"]
    existing_unis = await universities.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    target_norm = clean_college.lower()

    for uni in existing_unis:
        name_norm = " ".join(str(uni.get("name") or "").split()).lower()
        short_norm = " ".join(str(uni.get("short") or "").split()).lower()
        if target_norm in (name_norm, short_norm):
            member_emails = list(uni.get("memberEmails") or [])
            if user_email and user_email not in member_emails:
                member_emails.append(user_email)
                await universities.update_one(
                    {"id": uni["id"]},
                    {"$set": {"memberEmails": member_emails}},
                )
            return uni

    next_id = max((int(u.get("id", 0)) for u in existing_unis), default=0) + 1
    colors = ["acropolis", "davv", "iit", "iim"]
    location_parts = [p.strip() for p in (city, state) if p and p.strip()]
    location = ", ".join(location_parts) if location_parts else "India"
    is_school = institution_type == "school"
    org_type = "School" if is_school else "College / University"
    new_uni = {
        "id": next_id,
        "name": clean_college,
        "short": _make_short_code(clean_college),
        "location": location,
        "city": (city or "").strip() or None,
        "state": (state or "").strip() or None,
        "type": org_type,
        "color": colors[(next_id - 1) % len(colors)],
        "filterCategory": "School" if is_school else "Universities",
        "studentCount": 0,
        "description": f"Student {org_type.lower()} hub for {clean_college} ({location}).",
        "memberEmails": [user_email] if user_email else [],
        "autoCreated": True,
    }
    await universities.insert_one(new_uni)
    new_uni.pop("_id", None)
    return new_uni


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
    existing_doc = await db["users"].find_one({"_id": ObjectId(current_user.id)})
    fields_set = payload.model_fields_set

    def _clean(val: str | None) -> str | None:
        if val is None:
            return None
        cleaned = val.strip()
        return cleaned or None

    full_name = _clean(payload.full_name) if "full_name" in fields_set else existing_doc.get("full_name")
    institution_type = (
        payload.institutionType
        if "institutionType" in fields_set and payload.institutionType
        else existing_doc.get("institutionType") or "college"
    )
    college = _clean(payload.college) if "college" in fields_set else existing_doc.get("college")
    city = _clean(payload.city) if "city" in fields_set else existing_doc.get("city")
    state = _clean(payload.state) if "state" in fields_set else existing_doc.get("state")
    department = _clean(payload.department) if "department" in fields_set else existing_doc.get("department")
    year = _clean(payload.year) if "year" in fields_set else existing_doc.get("year")
    bio = _clean(payload.bio) if "bio" in fields_set else existing_doc.get("bio")

    if "skills" in fields_set and payload.skills is not None:
        cleaned_skills = [s.strip() for s in payload.skills if s.strip()]
    else:
        cleaned_skills = list(existing_doc.get("skills") or [])

    profile_completed = bool(college and department)

    updates = {
        "full_name": full_name,
        "institutionType": institution_type,
        "college": college,
        "city": city,
        "state": state,
        "department": department,
        "year": year,
        "skills": cleaned_skills,
        "bio": bio,
        "profileCompleted": profile_completed,
        "updated_at": datetime.now(timezone.utc),
    }
    await db["users"].update_one({"_id": ObjectId(current_user.id)}, {"$set": updates})
    updated_doc = await db["users"].find_one({"_id": ObjectId(current_user.id)})

    # Keep the user's single default Student Profile and Campus in sync
    if college and department:
        students = db["students"]
        display_name = full_name or current_user.username
        initials = _make_initials(display_name)
        default_year = "Class 10" if institution_type == "school" else "1st Year"
        resolved_year = year or default_year
        resolved_skills = cleaned_skills or ["Student"]

        existing_student = await students.find_one({"userId": current_user.id})
        if existing_student is not None:
            await students.update_one(
                {"userId": current_user.id},
                {
                    "$set": {
                        "name": display_name,
                        "initials": initials,
                        "email": current_user.email,
                        "institutionType": institution_type,
                        "college": college,
                        "city": city,
                        "state": state,
                        "department": department,
                        "year": resolved_year,
                        "skills": cleaned_skills or existing_student.get("skills") or ["Student"],
                        "about": bio or existing_student.get("about") or "Campus community member.",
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
                    "email": current_user.email,
                    "name": display_name,
                    "initials": initials,
                    "institutionType": institution_type,
                    "college": college,
                    "city": city,
                    "state": state,
                    "department": department,
                    "year": resolved_year,
                    "skills": resolved_skills,
                    "about": bio or "Campus community member.",
                    "projects": [],
                    "achievements": [],
                    "createdBy": current_user.username,
                }
            )

        await ensure_campus_for_student(
            db,
            college=college,
            user_email=current_user.email,
            institution_type=institution_type,
            city=city,
            state=state,
        )

    return UserResponse.from_mongo(updated_doc)
