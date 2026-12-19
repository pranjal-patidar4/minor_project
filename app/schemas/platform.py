from typing import Literal

from pydantic import BaseModel, Field


class CreateDiscussionRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    content: str = Field(..., min_length=3, max_length=2000)
    tag: str = Field(default="General", min_length=1, max_length=40)


class CreateReplyRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)


class CreateConversationRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    type: Literal["direct", "groups"] = "direct"
    status: str = Field(default="Student", max_length=40)
    participantEmail: str | None = Field(default=None, max_length=160)
    participantEmails: list[str] = Field(default_factory=list)


class AddGroupMembersRequest(BaseModel):
    participantEmails: list[str] = Field(..., min_length=1)


class RemoveGroupMemberRequest(BaseModel):
    participantEmail: str = Field(..., min_length=3, max_length=160)


class ChatAttachment(BaseModel):
    blobId: str = Field(..., min_length=4, max_length=80)
    fileName: str = Field(..., min_length=1, max_length=200)
    contentType: str = Field(default="application/octet-stream", max_length=120)
    fileType: str = Field(default="FILE", max_length=20)
    size: str = Field(default="0 KB", max_length=24)
    url: str = Field(..., min_length=1, max_length=300)


class SendMessageRequest(BaseModel):
    text: str = Field(default="", max_length=2000)
    attachment: ChatAttachment | None = None


class UploadBlobRequest(BaseModel):
    fileName: str = Field(..., min_length=1, max_length=200)
    contentType: str = Field(default="application/octet-stream", max_length=120)
    dataBase64: str = Field(..., min_length=1)


class CreateFileRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    subject: str = Field(..., min_length=2, max_length=80)
    fileType: str = Field(default="PDF", min_length=1, max_length=16)
    size: str = Field(default="1.0 MB", min_length=1, max_length=24)
    description: str = Field(default="", max_length=500)
    url: str = Field(default="", max_length=300)
    sourceType: Literal["college", "community"] = "college"
    sourceName: str = Field(default="", max_length=120)


class CreateAnnouncementRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=1000)
    tag: str = Field(default="Campus Update", min_length=1, max_length=40)
    sourceType: Literal["college", "community"] = "college"
    sourceName: str = Field(default="", max_length=120)


class CreateEventRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    date: str = Field(..., min_length=2, max_length=60)
    location: str = Field(..., min_length=2, max_length=100)
    sourceType: Literal["college", "community"] = "college"
    sourceName: str = Field(default="", max_length=120)


class CreateCommunityRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    category: str = Field(default="Technology", min_length=2, max_length=40)
    short: str = Field(default="", max_length=8)
    description: str = Field(default="", max_length=500)


class CreateUniversityRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    short: str = Field(default="", max_length=12)
    location: str = Field(..., min_length=2, max_length=120)
    type: str = Field(default="Private Institute", min_length=2, max_length=60)
    filterCategory: str = Field(default="Technology", min_length=2, max_length=40)
    description: str = Field(default="", max_length=500)


class CreateUploadRequest(BaseModel):
    requestType: Literal[
        "file", "announcement", "join", "create_community", "create_university"
    ]
    targetType: Literal["college", "community"]
    targetName: str = Field(..., min_length=2, max_length=120)
    title: str = Field(..., min_length=2, max_length=1000)
    subject: str = Field(default="", max_length=80)
    fileType: str = Field(default="PDF", max_length=16)
    size: str = Field(default="1.0 MB", max_length=24)
    description: str = Field(default="", max_length=500)
    url: str = Field(default="", max_length=300)
    tag: str = Field(default="Campus Update", max_length=40)
    category: str = Field(default="", max_length=40)
    short: str = Field(default="", max_length=12)
    location: str = Field(default="", max_length=120)
    orgType: str = Field(default="", max_length=60)
    filterCategory: str = Field(default="", max_length=40)


class ReviewUploadRequest(BaseModel):
    action: Literal["approve", "reject"]
    reviewNote: str = Field(default="", max_length=300)


class UpdateUserRoleRequest(BaseModel):
    role: Literal["member", "admin"]


class UpdateAdminScopesRequest(BaseModel):
    adminColleges: list[str] = Field(default_factory=list)
    adminCommunities: list[str] = Field(default_factory=list)


class ManageTargetAdminRequest(BaseModel):
    targetType: Literal["college", "community"]
    targetName: str = Field(..., min_length=2, max_length=120)
    userEmail: str = Field(..., min_length=3, max_length=160)
    action: Literal["add", "remove"]


class ProjectItem(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    tech: str = Field(default="", max_length=120)


class CreateStudentRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    institutionType: Literal["college", "school", "professional"] = "college"
    college: str = Field(..., min_length=2, max_length=120)
    city: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    department: str = Field(..., min_length=2, max_length=120)
    year: str = Field(..., min_length=2, max_length=40)
    skills: list[str] = Field(default_factory=list)
    about: str | None = Field(default=None, max_length=600)
    github: str | None = Field(default=None, max_length=300)
    projects: list[ProjectItem] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)

