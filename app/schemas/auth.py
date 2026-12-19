import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

UserRole = Literal["member", "admin"]
SUPER_ADMIN_EMAILS = {"pranjal@example.com", "pranjal@exmaple.com"}
_USERNAME_RE = re.compile(r"^[a-zA-Z0-9_-]+$")


class RegisterRequest(BaseModel):
    """Payload for registering a new user account."""

    username: str = Field(..., min_length=3, max_length=30, examples=["alex_dev"])
    email: EmailStr = Field(..., examples=["alex@example.com"])
    password: str = Field(..., min_length=8, max_length=72, examples=["StrongPass123!"])
    full_name: str | None = Field(default=None, max_length=100, examples=["Alex Rivera"])

    @field_validator("username")
    @classmethod
    def validate_username(cls, value: str) -> str:
        cleaned = value.strip()
        if not _USERNAME_RE.match(cleaned):
            raise ValueError(
                "Username may only contain letters, numbers, underscores, and hyphens."
            )
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        from app.core.email import is_disposable_email

        normalized = str(value).strip().lower()
        if is_disposable_email(normalized):
            raise ValueError(
                "Disposable or temporary email addresses are not allowed. Please use a real email address (e.g. Gmail)."
            )
        return normalized

    @field_validator("password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 bytes.")
        return value

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class LoginRequest(BaseModel):
    """Payload for authenticating with email and password."""

    email: EmailStr = Field(..., examples=["alex@example.com"])
    password: str = Field(..., min_length=1, examples=["StrongPass123!"])

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UpdateProfileRequest(BaseModel):
    """Payload for updating the current user's profile settings."""

    full_name: str | None = Field(default=None, max_length=100)
    institutionType: Literal["college", "school", "professional"] | None = None
    college: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    department: str | None = Field(default=None, max_length=120)
    year: str | None = Field(default=None, max_length=40)
    skills: list[str] | None = None
    bio: str | None = Field(default=None, max_length=500)


class UserResponse(BaseModel):
    """Public representation of a user account."""

    id: str
    username: str
    email: EmailStr
    full_name: str | None = None
    institutionType: str | None = None
    college: str | None = None
    city: str | None = None
    state: str | None = None
    department: str | None = None
    year: str | None = None
    skills: list[str] = Field(default_factory=list)
    bio: str | None = None
    profileCompleted: bool = False
    role: UserRole = "member"
    adminColleges: list[str] = Field(default_factory=list)
    adminCommunities: list[str] = Field(default_factory=list)
    is_active: bool = True
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_mongo(cls, doc: dict) -> "UserResponse":
        email = str(doc["email"]).strip().lower()
        resolved_role: UserRole = (
            "admin" if email in SUPER_ADMIN_EMAILS else doc.get("role", "member")
        )
        college = doc.get("college")
        department = doc.get("department")
        profile_completed = bool(
            doc.get("profileCompleted") or (college and department)
        )
        return cls(
            id=str(doc["_id"]),
            username=doc["username"],
            email=doc["email"],
            full_name=doc.get("full_name"),
            institutionType=doc.get("institutionType"),
            college=college,
            city=doc.get("city"),
            state=doc.get("state"),
            department=department,
            year=doc.get("year"),
            skills=list(doc.get("skills") or []),
            bio=doc.get("bio"),
            profileCompleted=profile_completed,
            role=resolved_role,
            adminColleges=list(doc.get("adminColleges") or []),
            adminCommunities=list(doc.get("adminCommunities") or []),
            is_active=doc.get("is_active", True),
            created_at=doc["created_at"],
            updated_at=doc["updated_at"],
        )


class TokenResponse(BaseModel):
    """JWT access token paired with the authenticated user profile."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class VerifyOtpRequest(BaseModel):
    """Payload for verifying a newly registered email with a 6-digit OTP."""

    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("otp")
    @classmethod
    def validate_otp_digits(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.isdigit() or len(cleaned) != 6:
            raise ValueError("OTP must be a 6-digit numeric code.")
        return cleaned


class ResendOtpRequest(BaseModel):
    """Payload for requesting a fresh OTP code for an unverified account."""

    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class RegisterOtpResponse(BaseModel):
    """Response returned by /auth/register when email OTP verification is required."""

    verification_required: bool = True
    email: EmailStr
    message: str
    expires_in_minutes: int
    delivery: str = "email"
