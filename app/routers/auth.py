import asyncio
import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from bson import ObjectId

from app.core.config import get_settings
from app.core.database import get_database
from app.core.email import (
    EmailQuotaExceededError,
    generate_otp,
    hash_otp,
    send_otp_email,
    verify_otp_hash,
)
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.schemas.auth import (
    SUPER_ADMIN_EMAILS,
    LoginRequest,
    RegisterOtpResponse,
    RegisterRequest,
    ResendOtpRequest,
    TokenResponse,
    UpdateProfileRequest,
    UserResponse,
    VerifyOtpRequest,
)

router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger(__name__)


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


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
    response_model=TokenResponse | RegisterOtpResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new user account",
    description="Registers a new user. When email verification is enabled, sends a 6-digit OTP to verify the email before login.",
)
async def register(
    payload: RegisterRequest,
    db=Depends(get_database),
) -> TokenResponse | RegisterOtpResponse:
    settings = get_settings()
    users = db["users"]
    username_lower = payload.username.lower()

    existing = await users.find_one(
        {"$or": [{"email": payload.email}, {"username_lower": username_lower}]}
    )
    if existing is not None:
        if existing.get("email") == payload.email:
            if settings.require_email_verification and existing.get("is_verified") is False:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This email is already registered but not verified yet. Please verify your OTP or request a new code.",
                )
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
    require_otp = settings.require_email_verification
    otp_code = generate_otp() if require_otp else None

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
        "is_verified": not require_otp,
        "created_at": now,
        "updated_at": now,
    }
    if require_otp and otp_code:
        user_doc["otp_hash"] = hash_otp(payload.email, otp_code)
        user_doc["otp_expires_at"] = now + timedelta(minutes=settings.otp_expire_minutes)
        user_doc["otp_sent_at"] = now
        user_doc["otp_attempts"] = 0

    try:
        result = await users.insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or username already exists.",
        ) from exc

    user_doc["_id"] = result.inserted_id
    if not require_otp or not otp_code:
        return _build_token_response(user_doc)

    try:
        delivery = await send_otp_email(
            to_email=payload.email,
            otp=otp_code,
            recipient_name=payload.full_name or payload.username,
            expire_minutes=settings.otp_expire_minutes,
        )
    except EmailQuotaExceededError:
        # Daily Brevo limit exhausted — allow direct registration without OTP
        # so new signups are never blocked.
        logger.warning(
            "Brevo OTP limit reached for %s; completing registration without OTP.",
            payload.email,
        )
        await users.update_one(
            {"_id": result.inserted_id},
            {
                "$set": {
                    "is_verified": True,
                    "otp_hash": None,
                    "otp_expires_at": None,
                    "otp_sent_at": None,
                    "otp_attempts": 0,
                    "otp_skipped_reason": "quota_exceeded",
                    "updated_at": datetime.now(timezone.utc),
                }
            },
        )
        verified_doc = await users.find_one({"_id": result.inserted_id})
        return _build_token_response(verified_doc)
    except HTTPException:
        # Remove the unverified record if initial email delivery failed so user can retry cleanly
        await users.delete_one({"_id": result.inserted_id})
        raise

    message = (
        f"Verification code sent to {payload.email}. Please check your Inbox or Spam folder."
        if delivery != "dev_console"
        else f"Verification code generated for {payload.email} (dev mode: check backend console)."
    )
    return RegisterOtpResponse(
        verification_required=True,
        email=payload.email,
        message=message,
        expires_in_minutes=settings.otp_expire_minutes,
        delivery=delivery,
    )


@router.post(
    "/verify-otp",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify a newly registered email address with a 6-digit OTP",
)
async def verify_otp(
    payload: VerifyOtpRequest,
    db=Depends(get_database),
) -> TokenResponse:
    settings = get_settings()
    users = db["users"]
    user_doc = await users.find_one({"email": payload.email})
    if user_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found for this email address.",
        )

    if user_doc.get("is_verified", True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This email is already verified. Please login normally.",
        )

    attempts = int(user_doc.get("otp_attempts") or 0)
    if attempts >= settings.otp_max_attempts:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts. Please request a new OTP code.",
        )

    now = datetime.now(timezone.utc)
    expires_at = _ensure_utc(user_doc.get("otp_expires_at"))
    if expires_at is None or now > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new OTP code.",
        )

    stored_hash = str(user_doc.get("otp_hash") or "")
    if not stored_hash or not verify_otp_hash(payload.email, payload.otp, stored_hash):
        await users.update_one(
            {"_id": user_doc["_id"]},
            {"$set": {"otp_attempts": attempts + 1}},
        )
        remaining = max(0, settings.otp_max_attempts - (attempts + 1))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Invalid verification code. {remaining} attempt"
                f"{'' if remaining == 1 else 's'} remaining."
            ),
        )

    await users.update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "is_verified": True,
                "otp_hash": None,
                "otp_expires_at": None,
                "otp_sent_at": None,
                "otp_attempts": 0,
                "updated_at": now,
            }
        },
    )
    verified_doc = await users.find_one({"_id": user_doc["_id"]})
    return _build_token_response(verified_doc)


@router.post(
    "/resend-otp",
    response_model=RegisterOtpResponse,
    status_code=status.HTTP_200_OK,
    summary="Resend a fresh 6-digit OTP to an unverified account",
)
async def resend_otp(
    payload: ResendOtpRequest,
    db=Depends(get_database),
) -> RegisterOtpResponse:
    settings = get_settings()
    users = db["users"]
    user_doc = await users.find_one({"email": payload.email})
    if user_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found for this email address.",
        )

    if user_doc.get("is_verified", True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This email is already verified. Please login normally.",
        )

    now = datetime.now(timezone.utc)
    last_sent = _ensure_utc(user_doc.get("otp_sent_at"))
    if last_sent is not None:
        elapsed = (now - last_sent).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds:
            wait_sec = int(settings.otp_resend_cooldown_seconds - elapsed) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_sec} seconds before requesting another code.",
            )

    otp_code = generate_otp()
    try:
        delivery = await send_otp_email(
            to_email=payload.email,
            otp=otp_code,
            recipient_name=str(user_doc.get("full_name") or user_doc.get("username") or "Student"),
            expire_minutes=settings.otp_expire_minutes,
        )
    except EmailQuotaExceededError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Daily OTP email limit has been reached. Please try again later.",
        ) from exc
    await users.update_one(
        {"_id": user_doc["_id"]},
        {
            "$set": {
                "otp_hash": hash_otp(payload.email, otp_code),
                "otp_expires_at": now + timedelta(minutes=settings.otp_expire_minutes),
                "otp_sent_at": now,
                "otp_attempts": 0,
                "updated_at": now,
            }
        },
    )

    message = (
        f"A new verification code has been sent to {payload.email}. Please check your Inbox or Spam folder."
        if delivery != "dev_console"
        else f"New verification code generated for {payload.email} (dev mode: check backend console)."
    )
    return RegisterOtpResponse(
        verification_required=True,
        email=payload.email,
        message=message,
        expires_in_minutes=settings.otp_expire_minutes,
        delivery=delivery,
    )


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

    # Existing accounts created before OTP verification have no `is_verified` field
    # and remain fully accessible. When OTP verification is disabled via env var,
    # also allow previously unverified signups to log in normally.
    if get_settings().require_email_verification and user_doc.get("is_verified") is False:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address with the OTP code before logging in.",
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
    """Link the student email to an existing official campus if matched.

    Never auto-creates a new campus document — official campuses must go through
    the Global Admin approval request flow. Unmatched students are automatically
    grouped under 'Other Universities' or 'Other Schools'.
    """
    if institution_type == "professional":
        return None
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

    return None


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
        default_year = (
            "Class 10"
            if institution_type == "school"
            else "0–2 yrs"
            if institution_type == "professional"
            else "1st Year"
        )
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
