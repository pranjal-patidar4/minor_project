import asyncio
import base64
import binascii
from datetime import datetime, timezone
from pathlib import PurePosixPath, PureWindowsPath
import re
from typing import Any
from uuid import uuid4

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.core.database import get_database
from app.core.security import get_current_user, get_optional_current_user, hash_password
from app.routers.auth import ensure_campus_for_student
from app.schemas.auth import SUPER_ADMIN_EMAILS, UserResponse
from app.schemas.platform import (
    AddGroupMembersRequest,
    CreateAnnouncementRequest,
    CreateCommunityRequest,
    CreateConversationRequest,
    CreateDiscussionRequest,
    CreateEventRequest,
    CreateFileRequest,
    CreateReplyRequest,
    CreateStudentRequest,
    CreateUniversityRequest,
    CreateUploadRequest,
    ManageTargetAdminRequest,
    RemoveGroupMemberRequest,
    ReviewUploadRequest,
    SendMessageRequest,
    UpdateAdminScopesRequest,
    UpdateUserRoleRequest,
    UploadBlobRequest,
)

router = APIRouter(tags=["Platform"])


def _initials(name: str) -> str:
    parts = [part[0].upper() for part in name.split() if part]
    return ("".join(parts[:2]) or "ST")


def _is_community_joined(doc: dict[str, Any], user_email: str | None) -> bool:
    member_emails = doc.get("memberEmails") or []
    if user_email:
        if user_email in member_emails:
            return True
        return not member_emails and doc.get("status") == "Joined"
    return doc.get("status") == "Joined"


def _is_conversation_visible(doc: dict[str, Any], user_email: str | None) -> bool:
    participants = doc.get("participants") or []
    if not participants:
        return True
    return bool(user_email and user_email in participants)


def _serialize_community(doc: dict[str, Any], user_email: str | None) -> dict[str, Any]:
    item = dict(doc)
    item.pop("_id", None)
    if user_email:
        item["status"] = "Joined" if _is_community_joined(item, user_email) else "Public"
    return item


def _normalize_org_name(name: str) -> str:
    return " ".join(name.split()).lower()


async def _ensure_unique_org_name(
    db,
    raw_name: str,
    *,
    include_pending: bool = False,
) -> str:
    clean_name = " ".join(raw_name.split())
    normalized = clean_name.lower()
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Name must be at least 2 characters.",
        )

    existing_comms = await db["communities"].find({}, {"_id": 0, "name": 1}).to_list(200)
    for c in existing_comms:
        if _normalize_org_name(str(c.get("name") or "")) == normalized:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Name '{c.get('name')}' is already used by a community. Please choose a unique name.",
            )

    existing_unis = await db["universities"].find({}, {"_id": 0, "name": 1}).to_list(200)
    for u in existing_unis:
        if _normalize_org_name(str(u.get("name") or "")) == normalized:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Name '{u.get('name')}' is already used by a university. Please choose a unique name.",
            )

    if include_pending:
        pending_reqs = await db["upload_requests"].find(
            {"status": "pending"}, {"_id": 0, "requestType": 1, "targetName": 1}
        ).to_list(300)
        for req in pending_reqs:
            if req.get("requestType") in ("create_community", "create_university"):
                if _normalize_org_name(str(req.get("targetName") or "")) == normalized:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"A creation request for '{req.get('targetName')}' is already pending Global Admin approval.",
                    )

    return clean_name


async def _grant_creator_admin_scope(
    db,
    creator_email: str | None,
    field: str,
    org_name: str,
) -> dict[str, Any] | None:
    email = (creator_email or "").strip().lower()
    if not email:
        return None
    user_doc = await db["users"].find_one({"email": email})
    if user_doc is None:
        return None
    scopes = list(user_doc.get(field) or [])
    if org_name not in scopes:
        scopes.append(org_name)
    updates: dict[str, Any] = {field: scopes}
    if field == "adminColleges" and not user_doc.get("college"):
        updates["college"] = org_name
    await db["users"].update_one({"_id": user_doc["_id"]}, {"$set": updates})
    return await db["users"].find_one({"_id": user_doc["_id"]})


async def _create_community_doc(
    db,
    *,
    name: str,
    category: str,
    short: str,
    description: str,
    creator_email: str,
    creator_name: str,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    clean_name = await _ensure_unique_org_name(db, name)
    communities = db["communities"]
    existing = await communities.find({}, {"_id": 0, "id": 1}).sort("id", 1).to_list(200)
    next_id = max((int(c.get("id", 0)) for c in existing), default=0) + 1
    colors = ["cc-purple", "cc-blue", "cc-pink", "cc-green"]
    initials = (short.strip().upper()[:4] or _initials(clean_name))
    doc = {
        "id": next_id,
        "name": clean_name,
        "category": category.strip() or "Technology",
        "short": initials,
        "description": description.strip() or f"Student community for {clean_name}.",
        "members": 1,
        "color": colors[(next_id - 1) % len(colors)],
        "initials": initials,
        "status": "Public",
        "moderator": creator_name,
        "memberEmails": [creator_email] if creator_email else [],
        "discussions": [],
        "resources": [],
        "people": [
            {
                "name": creator_name,
                "initials": _initials(creator_name),
                "role": "Admin",
                "color": "person-purple",
            }
        ],
    }
    await communities.insert_one(doc)
    doc.pop("_id", None)
    updated_user = await _grant_creator_admin_scope(db, creator_email, "adminCommunities", clean_name)
    return doc, updated_user


async def _create_university_doc(
    db,
    *,
    name: str,
    short: str,
    location: str,
    org_type: str,
    filter_category: str,
    description: str,
    creator_email: str,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    clean_name = await _ensure_unique_org_name(db, name)
    universities = db["universities"]
    existing = await universities.find({}, {"_id": 0, "id": 1}).sort("id", 1).to_list(200)
    next_id = max((int(u.get("id", 0)) for u in existing), default=0) + 1
    colors = ["acropolis", "davv", "iit", "iim"]
    short_code = (short.strip().upper()[:12] or _initials(clean_name))
    doc = {
        "id": next_id,
        "name": clean_name,
        "short": short_code,
        "location": location.strip() or "India",
        "type": org_type.strip() or "Private Institute",
        "color": colors[(next_id - 1) % len(colors)],
        "filterCategory": filter_category.strip() or "Technology",
        "studentCount": 0,
        "description": description.strip() or f"Campus hub and departments for {clean_name}.",
        "memberEmails": [creator_email] if creator_email else [],
    }
    await universities.insert_one(doc)
    doc.pop("_id", None)
    updated_user = await _grant_creator_admin_scope(db, creator_email, "adminColleges", clean_name)
    return doc, updated_user


async def _create_notification(
    db,
    *,
    recipient_email: str,
    category: str,
    title: str,
    message: str,
    actor: str | None = None,
    target_type: str | None = None,
    target_name: str | None = None,
    link_page: str | None = None,
) -> dict[str, Any] | None:
    email = recipient_email.strip().lower()
    if not email:
        return None
    col = db["notifications"]
    existing = await col.find({}, {"_id": 0, "id": 1}).sort("id", -1).to_list(1)
    next_id = (int(existing[0].get("id", 0)) if existing else 0) + 1
    doc = {
        "id": next_id,
        "recipientEmail": email,
        "category": category,
        "title": title,
        "message": message,
        "actor": actor,
        "targetType": target_type,
        "targetName": target_name,
        "linkPage": link_page or "notifications",
        "read": False,
        "createdAt": datetime.now(timezone.utc).strftime("%b %d, %Y %I:%M %p"),
    }
    await col.insert_one(doc)
    doc.pop("_id", None)
    return doc


async def _notify_target_admins(
    db,
    *,
    target_type: str,
    target_name: str,
    actor_email: str | None,
    category: str,
    title: str,
    message: str,
    actor: str | None = None,
    link_page: str | None = None,
) -> None:
    users = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    actor_norm = (actor_email or "").strip().lower()
    seen: set[str] = set()
    for u in users:
        email = str(u.get("email") or "").strip().lower()
        if not email or email == actor_norm or email in seen:
            continue
        is_global = u.get("role") == "admin" or email in SUPER_ADMIN_EMAILS
        is_scoped = (
            (target_type == "college" and target_name in (u.get("adminColleges") or []))
            or (target_type == "community" and target_name in (u.get("adminCommunities") or []))
        )
        if is_global or is_scoped:
            seen.add(email)
            await _create_notification(
                db,
                recipient_email=email,
                category=category,
                title=title,
                message=message,
                actor=actor,
                target_type=target_type,
                target_name=target_name,
                link_page=link_page,
            )


async def _notify_global_admins(
    db,
    *,
    actor_email: str | None,
    category: str,
    title: str,
    message: str,
    actor: str | None = None,
    target_type: str | None = None,
    target_name: str | None = None,
    link_page: str | None = None,
) -> None:
    users = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    actor_norm = (actor_email or "").strip().lower()
    seen: set[str] = set()
    for u in users:
        email = str(u.get("email") or "").strip().lower()
        if not email or email == actor_norm or email in seen:
            continue
        if u.get("role") == "admin" or email in SUPER_ADMIN_EMAILS:
            seen.add(email)
            await _create_notification(
                db,
                recipient_email=email,
                category=category,
                title=title,
                message=message,
                actor=actor,
                target_type=target_type,
                target_name=target_name,
                link_page=link_page,
            )


def _can_review_request(current_user: UserResponse, req_doc: dict[str, Any]) -> bool:
    if req_doc.get("requestType") in ("create_community", "create_university"):
        return current_user.role == "admin"
    return _can_manage_target(
        current_user, req_doc.get("targetType"), req_doc.get("targetName")
    )


async def _notify_target_members(
    db,
    *,
    target_type: str,
    target_name: str,
    actor_email: str | None,
    category: str,
    title: str,
    message: str,
    actor: str | None = None,
    link_page: str | None = None,
) -> None:
    col_name = "universities" if target_type == "college" else "communities"
    target_doc = await db[col_name].find_one({"name": target_name})
    if not target_doc:
        return
    actor_norm = (actor_email or "").strip().lower()
    seen: set[str] = set()
    for raw_email in target_doc.get("memberEmails") or []:
        email = str(raw_email or "").strip().lower()
        if not email or email == actor_norm or email in seen:
            continue
        seen.add(email)
        await _create_notification(
            db,
            recipient_email=email,
            category=category,
            title=title,
            message=message,
            actor=actor,
            target_type=target_type,
            target_name=target_name,
            link_page=link_page,
        )


@router.get("/dashboard", summary="Get dashboard overview data")
async def get_dashboard(
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    communities, conversations, announcements, events, files_count, students_count = await asyncio.gather(
        db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100),
        db["conversations"].find({}, {"_id": 0}).sort("id", 1).to_list(100),
        db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(100),
        db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(100),
        db["files"].count_documents({}),
        db["students"].count_documents({}),
    )

    user_email = current_user.email if current_user else None
    joined_count = sum(
        1 for community in communities if _is_community_joined(community, user_email)
    )
    total_messages = sum(
        len(chat.get("messages") or [])
        for chat in conversations
        if _is_conversation_visible(chat, user_email)
    )

    return {
        "stats": {
            "communities": joined_count,
            "totalCommunities": len(communities),
            "messages": total_messages,
            "sharedFiles": files_count,
            "announcements": len(announcements),
            "students": students_count,
        },
        "events": events,
        "announcements": announcements,
    }


_OTHER_UNIVERSITIES_ID = 10001
_OTHER_SCHOOLS_ID = 10002
_PROFESSIONALS_ID = 10003

_OTHER_HUB_DEFINITIONS: list[dict[str, Any]] = [
    {
        "id": _OTHER_UNIVERSITIES_ID,
        "name": "Other Universities",
        "short": "OTHER",
        "location": "Various Cities, India",
        "type": "Other Universities",
        "color": "davv",
        "filterCategory": "Universities",
        "description": "Registered college & university students whose campus is awaiting official listing.",
        "memberEmails": [],
        "isOtherHub": True,
        "hubKind": "college",
    },
    {
        "id": _OTHER_SCHOOLS_ID,
        "name": "Other Schools",
        "short": "SCHOOL",
        "location": "Various Cities, India",
        "type": "School",
        "color": "iit",
        "filterCategory": "School",
        "description": "Registered school students whose school is awaiting official listing.",
        "memberEmails": [],
        "isOtherHub": True,
        "hubKind": "school",
    },
    {
        "id": _PROFESSIONALS_ID,
        "name": "Professionals & Alumni",
        "short": "PRO",
        "location": "Various Cities, India",
        "type": "Professionals",
        "color": "iim",
        "filterCategory": "Professionals",
        "description": "Working professionals, engineers, freelancers, and alumni connecting with campus communities.",
        "memberEmails": [],
        "isOtherHub": True,
        "hubKind": "professional",
    },
]


def _get_official_aliases(universities_raw: list[dict[str, Any]]) -> set[str]:
    aliases: set[str] = set()
    for uni in universities_raw:
        name = str(uni.get("name", "")).strip().lower()
        short = str(uni.get("short", "")).strip().lower()
        if name:
            aliases.add(name)
        if short:
            aliases.add(short)
    return aliases


def _is_school_student(student: dict[str, Any]) -> bool:
    return str(student.get("institutionType") or "").strip().lower() == "school"


def _is_professional_profile(student: dict[str, Any]) -> bool:
    return str(student.get("institutionType") or "").strip().lower() == "professional"


def _match_students_for_hub(
    hub: dict[str, Any],
    students: list[dict[str, Any]],
    official_aliases: set[str],
) -> list[dict[str, Any]]:
    hub_kind = hub.get("hubKind")
    matched = []
    for student in students:
        is_professional = _is_professional_profile(student)
        if hub_kind == "professional":
            if is_professional:
                matched.append(student)
            continue
        if is_professional:
            continue
        college_norm = str(student.get("college", "")).strip().lower()
        if college_norm in official_aliases:
            continue
        is_school = _is_school_student(student)
        if hub_kind == "school" and is_school:
            matched.append(student)
        elif hub_kind == "college" and not is_school:
            matched.append(student)
    return matched


def _count_registered_students_for_uni(
    uni: dict[str, Any], students: list[dict[str, Any]]
) -> int:
    uni_name = str(uni.get("name", "")).strip().lower()
    uni_short = str(uni.get("short", "")).strip().lower()
    aliases = {a for a in (uni_name, uni_short) if a}
    return sum(
        1
        for student in students
        if student.get("userId")
        and not _is_professional_profile(student)
        and str(student.get("college", "")).strip().lower() in aliases
    )


@router.get("/campus", summary="Get campus explorer directory data")
async def get_campus(db=Depends(get_database)) -> dict[str, Any]:
    universities_raw = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    all_students = await db["students"].find({}, {"_id": 0}).sort("id", 1).to_list(500)
    official_aliases = _get_official_aliases(universities_raw)

    universities = []
    for uni in universities_raw:
        reg_count = _count_registered_students_for_uni(uni, all_students)
        item = dict(uni)
        item["studentCount"] = reg_count
        item["registeredStudentCount"] = reg_count
        universities.append(item)

    for hub_def in _OTHER_HUB_DEFINITIONS:
        hub_students = _match_students_for_hub(hub_def, all_students, official_aliases)
        reg_count = sum(1 for st in hub_students if st.get("userId"))
        campus_names = list(
            dict.fromkeys(
                str(st.get("college") or "").strip()
                for st in hub_students
                if str(st.get("college") or "").strip()
            )
        )
        hub_item = dict(hub_def)
        hub_item["studentCount"] = reg_count
        hub_item["registeredStudentCount"] = reg_count
        hub_item["campusNames"] = campus_names
        universities.append(hub_item)

    return {
        "universities": universities,
        "communities": communities,
        "students": [_serialize_student(s) for s in all_students[:3]],
    }


@router.get("/communities", summary="List communities with discussions and resources")
async def list_communities(
    search: str = Query(default=""),
    category: str = Query(default="All"),
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    user_email = current_user.email if current_user else None
    term = search.strip().lower()

    results = []
    for doc in docs:
        if category != "All" and doc.get("category") != category:
            continue
        if term:
            haystack = f"{doc.get('name', '')} {doc.get('description', '')}".lower()
            if term not in haystack:
                continue
        results.append(_serialize_community(doc, user_email))
    return results


@router.post(
    "/communities",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new community (Global Admin direct creation)",
)
async def create_community(
    payload: CreateCommunityRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    _require_admin(
        current_user,
        "Only Global Admin can create communities directly. Please submit a community creation request instead.",
    )
    creator_name = current_user.full_name or current_user.username
    doc, updated_user = await _create_community_doc(
        db,
        name=payload.name,
        category=payload.category,
        short=payload.short,
        description=payload.description,
        creator_email=current_user.email,
        creator_name=creator_name,
    )
    return {
        "community": _serialize_community(doc, current_user.email),
        "user": (
            UserResponse.from_mongo(updated_user).model_dump()
            if updated_user
            else current_user.model_dump()
        ),
    }


@router.post("/communities/{community_id}/join", summary="Join or leave a community")
async def toggle_join_community(
    community_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    communities = db["communities"]
    community = await communities.find_one({"id": community_id})
    if community is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Community not found.")

    member_emails = list(community.get("memberEmails") or [])
    is_member = _is_community_joined(community, current_user.email)

    if is_member:
        member_emails = [email for email in member_emails if email != current_user.email]
        new_members = max(0, int(community.get("members", 0)) - 1)
        new_status = "Public"
    else:
        if current_user.email not in member_emails:
            member_emails.append(current_user.email)
        new_members = int(community.get("members", 0)) + 1
        new_status = "Joined"

    await communities.update_one(
        {"id": community_id},
        {
            "$set": {
                "memberEmails": member_emails,
                "members": new_members,
                "status": new_status,
            }
        },
    )
    updated = await communities.find_one({"id": community_id}, {"_id": 0})
    return _serialize_community(updated, current_user.email)


@router.post(
    "/communities/{community_id}/discussions",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new community discussion post",
)
async def create_discussion(
    community_id: int,
    payload: CreateDiscussionRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    communities = db["communities"]
    community = await communities.find_one({"id": community_id})
    if community is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Community not found.")

    author_name = current_user.full_name or current_user.username
    existing = community.get("discussions") or []
    next_id = max((int(d.get("id", 0)) for d in existing), default=0) + 1
    post = {
        "id": next_id,
        "author": author_name,
        "initials": _initials(author_name),
        "time": "Just now",
        "title": payload.title.strip(),
        "content": payload.content.strip(),
        "tag": payload.tag.strip() or "General",
        "replies": [],
        "repliesCount": 0,
    }

    await communities.update_one(
        {"id": community_id},
        {"$set": {"discussions": [post, *existing]}},
    )
    updated = await communities.find_one({"id": community_id}, {"_id": 0})
    return _serialize_community(updated, current_user.email)


@router.post(
    "/communities/{community_id}/discussions/{discussion_id}/replies",
    status_code=status.HTTP_201_CREATED,
    summary="Add a reply to a community discussion",
)
async def add_discussion_reply(
    community_id: int,
    discussion_id: int,
    payload: CreateReplyRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    communities = db["communities"]
    community = await communities.find_one({"id": community_id})
    if community is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Community not found.")

    author_name = current_user.full_name or current_user.username
    discussions = list(community.get("discussions") or [])
    found = False
    for discussion in discussions:
        if int(discussion.get("id", -1)) == discussion_id:
            replies = list(discussion.get("replies") or [])
            next_reply_id = max((int(r.get("id", 0)) for r in replies), default=100) + 1
            replies.append(
                {
                    "id": next_reply_id,
                    "author": author_name,
                    "content": payload.content.strip(),
                    "time": "Just now",
                }
            )
            discussion["replies"] = replies
            discussion["repliesCount"] = int(discussion.get("repliesCount", 0)) + 1
            found = True
            break

    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Discussion not found.")

    await communities.update_one({"id": community_id}, {"$set": {"discussions": discussions}})
    updated = await communities.find_one({"id": community_id}, {"_id": 0})
    return _serialize_community(updated, current_user.email)


def _serialize_student(doc: dict[str, Any]) -> dict[str, Any]:
    item = dict(doc)
    item.pop("_id", None)
    item["isRegistered"] = bool(item.get("userId"))
    return item


@router.get("/students", summary="List student profiles")
async def list_students(
    search: str = Query(default=""),
    college: str = Query(default="All Colleges"),
    department: str = Query(default="All Departments"),
    year: str = Query(default="All Years"),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = await db["students"].find({}, {"_id": 0}).sort("id", 1).to_list(200)
    term = search.strip().lower()

    results = []
    for doc in docs:
        if college != "All Colleges" and doc.get("college") != college:
            continue
        if department != "All Departments" and doc.get("department") != department:
            continue
        if year != "All Years" and doc.get("year") != year:
            continue
        if term:
            name_match = term in str(doc.get("name", "")).lower()
            skill_match = any(term in str(skill).lower() for skill in (doc.get("skills") or []))
            city_match = term in str(doc.get("city", "")).lower()
            state_match = term in str(doc.get("state", "")).lower()
            college_match = term in str(doc.get("college", "")).lower()
            if not (name_match or skill_match or city_match or state_match or college_match):
                continue
        results.append(_serialize_student(doc))
    return results


@router.post("/students", status_code=status.HTTP_201_CREATED, summary="Create a student profile (1 per registered account)")
async def create_student(
    payload: CreateStudentRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    students = db["students"]

    # Enforce 1 account = 1 student profile for regular registered members.
    existing_own = await students.find_one({"userId": current_user.id})
    if existing_own is not None and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a student profile. Please update it from Edit My Profile.",
        )

    existing = await students.find({}, {"_id": 0}).sort("id", 1).to_list(500)
    next_id = max((int(s.get("id", 0)) for s in existing), default=0) + 1

    cleaned_skills = [skill.strip() for skill in payload.skills if skill.strip()]
    cleaned_achievements = [item.strip() for item in payload.achievements if item.strip()]
    city = (payload.city or "").strip() or None
    state = (payload.state or "").strip() or None
    attach_owner = existing_own is None

    doc = {
        "id": next_id,
        "userId": current_user.id if attach_owner else None,
        "email": current_user.email if attach_owner else None,
        "name": payload.name.strip(),
        "initials": _initials(payload.name),
        "institutionType": payload.institutionType,
        "college": payload.college.strip(),
        "city": city,
        "state": state,
        "department": payload.department.strip(),
        "year": payload.year.strip(),
        "skills": cleaned_skills or ["Student"],
        "about": (payload.about or "").strip() or "Campus community member.",
        "github": (payload.github or "").strip() or None,
        "projects": [project.model_dump() for project in payload.projects],
        "achievements": cleaned_achievements,
        "createdBy": current_user.username,
    }
    await students.insert_one(doc)
    doc.pop("_id", None)

    if attach_owner:
        await db["users"].update_one(
            {"_id": ObjectId(current_user.id)},
            {
                "$set": {
                    "institutionType": payload.institutionType,
                    "college": payload.college.strip(),
                    "city": city,
                    "state": state,
                    "department": payload.department.strip(),
                    "year": payload.year.strip(),
                    "skills": cleaned_skills or ["Student"],
                    "bio": (payload.about or "").strip() or current_user.bio,
                    "profileCompleted": True,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
        )
        await ensure_campus_for_student(
            db,
            college=payload.college.strip(),
            user_email=current_user.email,
            institution_type=payload.institutionType,
            city=city,
            state=state,
        )

    return _serialize_student(doc)


@router.get("/students/{student_id}", summary="Get student profile by ID")
async def get_student(student_id: int, db=Depends(get_database)) -> dict[str, Any]:
    student = await db["students"].find_one({"id": student_id}, {"_id": 0})
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    return student


_UNIVERSITY_DEFAULT_BRANCHES: dict[str, list[str]] = {
    "Acropolis Institute": [
        "Computer Science",
        "Information Technology",
        "Electronics & Communication",
        "Mechanical Engineering",
    ],
    "Devi Ahilya Vishwavidyalaya": [
        "Computer Science",
        "Information Technology",
        "Data Science",
        "Management Studies",
    ],
    "IIT Indore": [
        "Computer Science",
        "Electrical Engineering",
        "Mechanical Engineering",
        "Civil Engineering",
    ],
    "IIM Indore": [
        "Management",
        "Information Technology",
        "Business Analytics",
        "Finance & Economics",
    ],
}

_STANDARD_YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year"]
_SCHOOL_YEARS = ["Class 9", "Class 10", "Class 11", "Class 12"]
_PROFESSIONAL_EXPERIENCE = ["Fresher", "0–2 yrs", "2–5 yrs", "5+ yrs"]


@router.get("/universities", summary="List universities with branches, years, and students by department")
async def list_universities_with_students(
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    universities_raw = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    students = await db["students"].find({}, {"_id": 0}).sort("id", 1).to_list(500)
    user_email = current_user.email if current_user else None
    official_aliases = _get_official_aliases(universities_raw)

    all_entries: list[dict[str, Any]] = [*universities_raw, *_OTHER_HUB_DEFINITIONS]
    enriched: list[dict[str, Any]] = []
    for uni in all_entries:
        uni_name = str(uni.get("name", ""))
        uni_short = str(uni.get("short", ""))
        is_other_hub = bool(uni.get("isOtherHub"))
        is_professional_hub = uni.get("hubKind") == "professional"
        is_school = str(uni.get("type") or "").strip().lower() == "school"
        is_auto_created = bool(uni.get("autoCreated"))

        if is_other_hub:
            matched_students = [
                _serialize_student(student)
                for student in _match_students_for_hub(uni, students, official_aliases)
            ]
        else:
            aliases = {uni_name.strip().lower(), uni_short.strip().lower()}
            matched_students = [
                _serialize_student(student)
                for student in students
                if not _is_professional_profile(student)
                and str(student.get("college", "")).strip().lower() in aliases
            ]

        if uni_name in _UNIVERSITY_DEFAULT_BRANCHES:
            default_branches = _UNIVERSITY_DEFAULT_BRANCHES[uni_name]
        elif is_other_hub or is_auto_created or is_school:
            default_branches = []
        else:
            default_branches = ["Computer Science", "Information Technology", "Electronics & Communication"]

        dept_map: dict[str, list[dict[str, Any]]] = {
            branch: [] for branch in default_branches
        }
        dept_key_lookup: dict[str, str] = {
            branch.strip().lower(): branch for branch in default_branches
        }
        base_years = (
            _PROFESSIONAL_EXPERIENCE
            if is_professional_hub
            else _SCHOOL_YEARS
            if is_school
            else _STANDARD_YEARS
        )
        year_counts: dict[str, int] = {year: 0 for year in base_years}

        for student in matched_students:
            raw_dept = str(student.get("department") or "General").strip()
            dept_key = raw_dept.lower()
            canonical_dept = dept_key_lookup.get(dept_key)
            if canonical_dept is None:
                canonical_dept = raw_dept
                dept_key_lookup[dept_key] = canonical_dept
                dept_map[canonical_dept] = []
            dept_map[canonical_dept].append(student)
            yr = str(student.get("year") or "").strip()
            if yr:
                year_counts[yr] = year_counts.get(yr, 0) + 1

        departments = []
        for dept_name, dept_students in dept_map.items():
            dept_years: dict[str, int] = {}
            for st in dept_students:
                st_yr = str(st.get("year") or "Unspecified")
                dept_years[st_yr] = dept_years.get(st_yr, 0) + 1
            departments.append(
                {
                    "name": dept_name,
                    "studentCount": len(dept_students),
                    "years": dept_years,
                    "students": dept_students,
                }
            )

        registered_count = sum(1 for st in matched_students if st.get("isRegistered"))
        item = dict(uni)
        member_emails = list(item.get("memberEmails") or [])
        item["memberCount"] = len(member_emails)
        item["isJoined"] = bool(user_email and user_email in member_emails)
        item["totalBranches"] = len(departments)
        item["years"] = list(year_counts.keys())
        item["yearCounts"] = year_counts
        item["registeredStudentCount"] = registered_count
        item["studentCount"] = registered_count
        item["totalStudentsInDirectory"] = len(matched_students)
        if is_other_hub:
            item["campusNames"] = list(
                dict.fromkeys(
                    str(st.get("college") or "").strip()
                    for st in matched_students
                    if str(st.get("college") or "").strip()
                )
            )
        item["departments"] = departments
        item["students"] = matched_students
        enriched.append(item)

    return enriched


@router.post(
    "/universities",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new university/college (Global Admin direct creation)",
)
async def create_university(
    payload: CreateUniversityRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    _require_admin(
        current_user,
        "Only Global Admin can create universities directly. Please submit a university creation request instead.",
    )
    doc, updated_user = await _create_university_doc(
        db,
        name=payload.name,
        short=payload.short,
        location=payload.location,
        org_type=payload.type,
        filter_category=payload.filterCategory,
        description=payload.description,
        creator_email=current_user.email,
    )
    return {
        "university": doc,
        "user": (
            UserResponse.from_mongo(updated_user).model_dump()
            if updated_user
            else current_user.model_dump()
        ),
    }


@router.post("/universities/{university_id}/join", summary="Join or leave a college")
async def toggle_join_university(
    university_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    universities = db["universities"]
    uni = await universities.find_one({"id": university_id})
    if uni is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="College not found.")

    member_emails = list(uni.get("memberEmails") or [])
    if current_user.email in member_emails:
        member_emails = [e for e in member_emails if e != current_user.email]
        is_joined = False
    else:
        member_emails.append(current_user.email)
        is_joined = True

    await universities.update_one(
        {"id": university_id},
        {"$set": {"memberEmails": member_emails}},
    )
    return {
        "id": university_id,
        "name": uni.get("name"),
        "isJoined": is_joined,
        "memberCount": len(member_emails),
    }


def _serialize_chat(doc: dict[str, Any], current_user: UserResponse | None) -> dict[str, Any]:
    item = dict(doc)
    item.pop("_id", None)
    user_email = current_user.email if current_user else None

    profiles = item.get("participantProfiles") or []
    if item.get("type") == "direct" and user_email and profiles:
        other = next((p for p in profiles if p.get("email") != user_email), None)
        if other:
            item["name"] = other.get("name") or item.get("name", "Student")
            item["initials"] = other.get("initials") or _initials(item["name"])

    serialized_messages = []
    for msg in item.get("messages") or []:
        m = dict(msg)
        if user_email and m.get("senderEmail"):
            m["sent"] = m["senderEmail"] == user_email
        serialized_messages.append(m)
    item["messages"] = serialized_messages
    return item


@router.get("/chats/users", summary="Search registered members to start a direct chat")
async def list_chat_users(
    search: str = Query(default=""),
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    term = search.strip().lower()
    results = []
    for doc in docs:
        email = str(doc.get("email", ""))
        if current_user and email == current_user.email:
            continue
        name = str(doc.get("full_name") or doc.get("username") or "Student")
        username = str(doc.get("username") or "")
        college = str(doc.get("college") or "")
        department = str(doc.get("department") or "")
        city = str(doc.get("city") or "")
        state = str(doc.get("state") or "")
        year = str(doc.get("year") or "")
        institution_type = str(doc.get("institutionType") or "")
        if term:
            haystack = f"{name} {username} {email} {college} {department} {city} {state} {year} {institution_type}".lower()
            if term not in haystack:
                continue
        results.append(
            {
                "id": str(doc["_id"]),
                "name": name,
                "username": username,
                "email": email,
                "initials": _initials(name),
                "college": college,
                "department": department,
                "city": city,
                "state": state,
                "year": year,
                "institutionType": institution_type,
            }
        )
    return results


@router.get("/chats", summary="List direct and group conversations")
async def list_conversations(
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = await db["conversations"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    user_email = current_user.email if current_user else None
    results = []
    for doc in docs:
        if not _is_conversation_visible(doc, user_email):
            continue
        results.append(_serialize_chat(doc, current_user))
    return results


@router.post("/chats", status_code=status.HTTP_201_CREATED, summary="Create a new conversation")
async def create_conversation(
    payload: CreateConversationRequest,
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    conversations = db["conversations"]
    existing = await conversations.find({}, {"_id": 0}).sort("id", 1).to_list(200)

    participants: list[str] = []
    participant_profiles: list[dict[str, str]] = []
    chat_name = payload.name.strip()
    chat_status = payload.status.strip() or (
        "Group chat" if payload.type == "groups" else "Student"
    )

    if payload.type == "direct" and payload.participantEmail and current_user:
        target_email = payload.participantEmail.strip().lower()
        pair = sorted([current_user.email, target_email])
        for conv in existing:
            if conv.get("type") == "direct" and sorted(conv.get("participants") or []) == pair:
                return _serialize_chat(conv, current_user)

        target_doc = await db["users"].find_one({"email": target_email})
        target_name = (
            (target_doc.get("full_name") or target_doc.get("username"))
            if target_doc
            else chat_name
        )
        my_name = current_user.full_name or current_user.username
        participants = pair
        participant_profiles = [
            {"email": current_user.email, "name": my_name, "initials": _initials(my_name)},
            {"email": target_email, "name": target_name, "initials": _initials(target_name)},
        ]
        chat_name = target_name
        if target_doc and target_doc.get("department"):
            chat_status = f"{target_doc.get('department')}"
    elif payload.type == "groups" and payload.participantEmails:
        raw_emails = [
            email.strip().lower() for email in payload.participantEmails if email.strip()
        ]
        if current_user and current_user.email not in raw_emails:
            raw_emails.insert(0, current_user.email)
        participants = list(dict.fromkeys(raw_emails))
        for email in participants:
            user_doc = await db["users"].find_one({"email": email})
            display = (
                (user_doc.get("full_name") or user_doc.get("username"))
                if user_doc
                else email.split("@")[0]
            )
            participant_profiles.append(
                {"email": email, "name": display, "initials": _initials(display)}
            )
        chat_status = f"{len(participants)} members"

    next_id = max((int(c.get("id", 0)) for c in existing), default=0) + 1
    doc = {
        "id": next_id,
        "name": chat_name,
        "initials": _initials(chat_name),
        "type": payload.type,
        "status": chat_status,
        "createdBy": current_user.username if current_user else "guest",
        "createdByEmail": current_user.email if current_user else None,
        "participants": participants,
        "participantProfiles": participant_profiles,
        "messages": [],
    }
    await conversations.insert_one(doc)
    if current_user and participants:
        actor_name = current_user.full_name or current_user.username
        for p_email in participants:
            if p_email == current_user.email:
                continue
            await _create_notification(
                db,
                recipient_email=p_email,
                category="chat",
                title=(
                    f"Added to group \"{chat_name}\""
                    if payload.type == "groups"
                    else f"New chat started with {actor_name}"
                ),
                message=(
                    f"{actor_name} added you to the group conversation \"{chat_name}\"."
                    if payload.type == "groups"
                    else f"{actor_name} started a direct conversation with you."
                ),
                actor=actor_name,
                link_page="chat",
            )
    return _serialize_chat(doc, current_user)


@router.post(
    "/chats/{conversation_id}/members",
    summary="Add members to a group conversation",
)
async def add_group_members(
    conversation_id: int,
    payload: AddGroupMembersRequest,
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    conversations = db["conversations"]
    chat = await conversations.find_one({"id": conversation_id})
    if chat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    if chat.get("type") != "groups":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Members can only be added to group chats.")

    existing_participants = list(chat.get("participants") or [])
    if current_user and not existing_participants:
        existing_participants.append(current_user.email)

    new_emails = [email.strip().lower() for email in payload.participantEmails if email.strip()]
    merged_emails = list(dict.fromkeys([*existing_participants, *new_emails]))

    profiles = []
    for email in merged_emails:
        user_doc = await db["users"].find_one({"email": email})
        display = (
            (user_doc.get("full_name") or user_doc.get("username"))
            if user_doc
            else email.split("@")[0]
        )
        profiles.append({"email": email, "name": display, "initials": _initials(display)})

    await conversations.update_one(
        {"id": conversation_id},
        {
            "$set": {
                "participants": merged_emails,
                "participantProfiles": profiles,
                "status": f"{len(merged_emails)} members",
            }
        },
    )
    updated = await conversations.find_one({"id": conversation_id}, {"_id": 0})
    actor_name = (current_user.full_name or current_user.username) if current_user else "Member"
    actor_email = current_user.email if current_user else ""
    group_title = str((updated or {}).get("name") or "Group chat")
    for added_email in new_emails:
        if added_email != actor_email and added_email not in existing_participants:
            await _create_notification(
                db,
                recipient_email=added_email,
                category="chat",
                title=f"Added to group \"{group_title}\"",
                message=f"{actor_name} added you to \"{group_title}\".",
                actor=actor_name,
                link_page="chat",
            )
    return _serialize_chat(updated, current_user)


@router.post(
    "/chats/{conversation_id}/members/remove",
    summary="Remove a member from a group conversation (or leave the group)",
)
async def remove_group_member(
    conversation_id: int,
    payload: RemoveGroupMemberRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    conversations = db["conversations"]
    chat = await conversations.find_one({"id": conversation_id})
    if chat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    if chat.get("type") != "groups":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Members can only be removed from group chats.",
        )

    target_email = payload.participantEmail.strip().lower()
    existing_participants = [
        str(e).strip().lower() for e in (chat.get("participants") or []) if str(e).strip()
    ]
    if target_email not in existing_participants:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member is not part of this group.",
        )

    is_self = target_email == current_user.email
    created_by = str(chat.get("createdBy") or "").strip().lower()
    created_by_email = str(chat.get("createdByEmail") or "").strip().lower()
    is_group_admin = (
        current_user.role == "admin"
        or (created_by_email and created_by_email == current_user.email)
        or (created_by and created_by == current_user.username.lower())
    )

    if not is_self and not is_group_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the group admin can remove other members.",
        )

    remaining_emails = [e for e in existing_participants if e != target_email]
    existing_profiles = list(chat.get("participantProfiles") or [])
    remaining_profiles = [
        p
        for p in existing_profiles
        if str(p.get("email") or "").strip().lower() != target_email
    ]
    # Ensure profile list covers any remaining participant emails
    profile_emails = {
        str(p.get("email") or "").strip().lower() for p in remaining_profiles
    }
    for email in remaining_emails:
        if email not in profile_emails:
            user_doc = await db["users"].find_one({"email": email})
            display = (
                (user_doc.get("full_name") or user_doc.get("username"))
                if user_doc
                else email.split("@")[0]
            )
            remaining_profiles.append(
                {"email": email, "name": display, "initials": _initials(display)}
            )

    await conversations.update_one(
        {"id": conversation_id},
        {
            "$set": {
                "participants": remaining_emails,
                "participantProfiles": remaining_profiles,
                "status": f"{len(remaining_emails)} member"
                + ("" if len(remaining_emails) == 1 else "s"),
            }
        },
    )
    updated = await conversations.find_one({"id": conversation_id}, {"_id": 0})

    if not is_self:
        actor_name = current_user.full_name or current_user.username
        group_title = str((updated or {}).get("name") or "Group chat")
        await _create_notification(
            db,
            recipient_email=target_email,
            category="chat",
            title=f"Removed from group \"{group_title}\"",
            message=f"{actor_name} removed you from \"{group_title}\".",
            actor=actor_name,
            link_page="chat",
        )

    return _serialize_chat(updated, current_user)


@router.post(
    "/chats/{conversation_id}/messages",
    status_code=status.HTTP_201_CREATED,
    summary="Send a message in a conversation",
)
async def send_chat_message(
    conversation_id: int,
    payload: SendMessageRequest,
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    conversations = db["conversations"]
    chat = await conversations.find_one({"id": conversation_id})
    if chat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    message_text = payload.text.strip()
    if not message_text and payload.attachment is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a message or attach a file.",
        )

    existing_messages = list(chat.get("messages") or [])
    next_msg_id = max((int(m.get("id", 0)) for m in existing_messages), default=0) + 1
    new_message: dict[str, Any] = {
        "id": next_msg_id,
        "text": message_text,
        "time": datetime.now().strftime("%I:%M %p").lstrip("0"),
        "sent": True,
        "sender": (current_user.full_name or current_user.username) if current_user else "Student",
        "senderEmail": current_user.email if current_user else None,
    }
    if payload.attachment is not None:
        new_message["attachment"] = payload.attachment.model_dump()

    await conversations.update_one(
        {"id": conversation_id},
        {"$push": {"messages": new_message}},
    )
    updated = await conversations.find_one({"id": conversation_id}, {"_id": 0})
    return _serialize_chat(updated, current_user)


_MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def _sanitize_filename(name: str) -> str:
    """Return a clean single-segment filename safe for Content-Disposition headers."""
    base = PureWindowsPath(name).name
    base = PurePosixPath(base).name
    cleaned = re.sub(r'[\r\n"\\]+', "_", base).strip()
    return cleaned[:180] or "uploaded-file"


def _format_file_size(size_bytes: int) -> str:
    if size_bytes < 1024:
        return f"{size_bytes} B"
    if size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.1f} KB"
    return f"{size_bytes / (1024 * 1024):.1f} MB"


def _infer_file_type(file_name: str, content_type: str) -> str:
    ext = PurePosixPath(file_name.lower()).suffix
    mapping = {
        ".pdf": "PDF",
        ".doc": "DOCX",
        ".docx": "DOCX",
        ".ppt": "PPT",
        ".pptx": "PPT",
        ".txt": "TXT",
        ".md": "TXT",
        ".csv": "CSV",
        ".zip": "ZIP",
        ".rar": "ZIP",
        ".png": "IMAGE",
        ".jpg": "IMAGE",
        ".jpeg": "IMAGE",
        ".webp": "IMAGE",
        ".gif": "IMAGE",
    }
    if ext in mapping:
        return mapping[ext]
    if content_type.lower().startswith("image/"):
        return "IMAGE"
    if "pdf" in content_type.lower():
        return "PDF"
    return "FILE"


@router.post(
    "/files/upload",
    status_code=status.HTTP_201_CREATED,
    summary="Upload a file directly from a user device (up to 10 MB)",
)
async def upload_file_blob(
    payload: UploadBlobRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    raw_b64 = payload.dataBase64.strip()
    if "," in raw_b64 and raw_b64.lower().startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(raw_b64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file encoding. Please select the file again.",
        ) from exc

    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(raw_bytes) > _MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds the 10 MB upload limit.",
        )

    safe_name = _sanitize_filename(payload.fileName)
    content_type = (payload.contentType or "application/octet-stream").strip() or "application/octet-stream"
    file_type = _infer_file_type(safe_name, content_type)
    size_label = _format_file_size(len(raw_bytes))
    blob_id = uuid4().hex

    await db["file_blobs"].insert_one(
        {
            "blobId": blob_id,
            "fileName": safe_name,
            "contentType": content_type,
            "fileType": file_type,
            "sizeBytes": len(raw_bytes),
            "sizeLabel": size_label,
            "uploadedByEmail": current_user.email,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "data": raw_bytes,
        }
    )

    return {
        "blobId": blob_id,
        "fileName": safe_name,
        "contentType": content_type,
        "fileType": file_type,
        "size": size_label,
        "sizeBytes": len(raw_bytes),
        "url": f"/files/blob/{blob_id}",
    }


@router.get("/files/blob/{blob_id}", summary="Preview or download an uploaded file")
async def get_file_blob(
    blob_id: str,
    download: bool = Query(default=False),
    db=Depends(get_database),
) -> Response:
    doc = await db["file_blobs"].find_one({"blobId": blob_id})
    if doc is None or "data" not in doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")

    safe_name = _sanitize_filename(str(doc.get("fileName") or "file"))
    disposition = "attachment" if download else "inline"
    return Response(
        content=bytes(doc["data"]),
        media_type=str(doc.get("contentType") or "application/octet-stream"),
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_name}"',
            "Cache-Control": "public, max-age=31536000, immutable",
        },
    )


@router.get("/files", summary="List shared study files and notes")
async def list_files(
    search: str = Query(default=""),
    subject: str = Query(default="All"),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = await db["files"].find({}, {"_id": 0}).sort("id", -1).to_list(200)
    term = search.strip().lower()
    results = []
    for doc in docs:
        if subject != "All" and doc.get("subject") != subject:
            continue
        if term:
            haystack = f"{doc.get('title', '')} {doc.get('subject', '')} {doc.get('author', '')} {doc.get('description', '')}".lower()
            if term not in haystack:
                continue
        results.append(doc)
    return results


def _can_manage_target(
    current_user: UserResponse,
    target_type: str | None,
    target_name: str | None,
) -> bool:
    if current_user.role == "admin":
        return True
    name = (target_name or "").strip()
    if not name:
        return False
    if target_type == "college":
        return name in (current_user.adminColleges or [])
    if target_type == "community":
        return name in (current_user.adminCommunities or [])
    return False


def _require_admin(current_user: UserResponse, detail: str) -> None:
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )


def _require_target_admin(
    current_user: UserResponse,
    target_type: str | None,
    target_name: str | None,
    detail: str,
) -> None:
    if not _can_manage_target(current_user, target_type, target_name):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )


@router.post("/files", status_code=status.HTTP_201_CREATED, summary="Share a new study file or note (College/Community Admin)")
async def create_file(
    payload: CreateFileRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
    _require_target_admin(
        current_user,
        payload.sourceType,
        source_name,
        f"Only admins of {source_name} can upload files directly. Please submit a file upload request instead.",
    )
    files = db["files"]
    existing = await files.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(f.get("id", 0)) for f in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "subject": payload.subject.strip(),
        "fileType": payload.fileType.strip().upper() or "PDF",
        "size": payload.size.strip() or "1.0 MB",
        "description": payload.description.strip() or f"Published by {source_name}.",
        "url": payload.url.strip(),
        "author": current_user.full_name or current_user.username,
        "sourceType": payload.sourceType,
        "sourceName": source_name,
        "uploadedAt": datetime.now(timezone.utc).strftime("%b %d, %Y"),
    }
    await files.insert_one(doc)
    doc.pop("_id", None)
    await _notify_target_members(
        db,
        target_type=payload.sourceType,
        target_name=source_name,
        actor_email=current_user.email,
        category="file",
        title=f"New study note in {source_name}",
        message=f"{doc['author']} uploaded \"{doc['title']}\" ({doc['fileType']}).",
        actor=doc["author"],
        link_page="files",
    )
    return doc


@router.delete("/files/{file_id}", summary="Delete a study file or note (Admin only)")
async def delete_file(
    file_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    existing = await db["files"].find_one({"id": file_id}, {"_id": 0})
    if existing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    _require_target_admin(
        current_user,
        existing.get("sourceType"),
        existing.get("sourceName"),
        "Only admins can delete files.",
    )
    await db["files"].delete_one({"id": file_id})
    file_url = str(existing.get("url") or "")
    if file_url.startswith("/files/blob/"):
        blob_id = file_url.removeprefix("/files/blob/").split("?", 1)[0].strip()
        if blob_id:
            await db["file_blobs"].delete_one({"blobId": blob_id})
    return {"status": "deleted"}


@router.get("/announcements", summary="List campus announcements and upcoming events")
async def list_announcements(db=Depends(get_database)) -> dict[str, Any]:
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(100)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    return {"announcements": announcements, "events": events}


@router.post(
    "/announcements",
    status_code=status.HTTP_201_CREATED,
    summary="Publish a new campus announcement (College/Community Admin)",
)
async def create_announcement(
    payload: CreateAnnouncementRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
    _require_target_admin(
        current_user,
        payload.sourceType,
        source_name,
        f"Only admins of {source_name} can publish announcements directly. Please submit an announcement request instead.",
    )
    announcements = db["announcements"]
    existing = await announcements.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(a.get("id", 0)) for a in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "tag": payload.tag.strip() or "Campus Update",
        "sourceType": payload.sourceType,
        "sourceName": source_name,
        "author": current_user.full_name or current_user.username,
        "time": datetime.now(timezone.utc).strftime("%b %d, %Y"),
    }
    await announcements.insert_one(doc)
    doc.pop("_id", None)
    await _notify_target_members(
        db,
        target_type=payload.sourceType,
        target_name=source_name,
        actor_email=current_user.email,
        category="announcement",
        title=f"New announcement in {source_name}",
        message=f"{doc['author']}: \"{doc['title']}\"",
        actor=doc["author"],
        link_page="announcements",
    )
    return doc


@router.delete("/announcements/{announcement_id}", summary="Delete an announcement (Admin only)")
async def delete_announcement(
    announcement_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    existing = await db["announcements"].find_one({"id": announcement_id}, {"_id": 0})
    if existing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Announcement not found.")
    _require_target_admin(
        current_user,
        existing.get("sourceType"),
        existing.get("sourceName"),
        "Only admins can delete announcements.",
    )
    await db["announcements"].delete_one({"id": announcement_id})
    return {"status": "deleted"}


@router.post(
    "/events",
    status_code=status.HTTP_201_CREATED,
    summary="Create an upcoming campus event (College/Community Admin)",
)
async def create_event(
    payload: CreateEventRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
    _require_target_admin(
        current_user,
        payload.sourceType,
        source_name,
        f"Only admins of {source_name} can schedule events directly.",
    )
    events = db["events"]
    existing = await events.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(e.get("id", 0)) for e in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "date": payload.date.strip(),
        "location": payload.location.strip(),
        "sourceType": payload.sourceType,
        "sourceName": source_name,
    }
    await events.insert_one(doc)
    doc.pop("_id", None)
    actor_name = current_user.full_name or current_user.username
    await _notify_target_members(
        db,
        target_type=payload.sourceType,
        target_name=source_name,
        actor_email=current_user.email,
        category="event",
        title=f"New event in {source_name}",
        message=f"\"{doc['title']}\" on {doc['date']} at {doc['location']}.",
        actor=actor_name,
        link_page="announcements",
    )
    return doc


@router.delete("/events/{event_id}", summary="Delete an event (Admin only)")
async def delete_event(
    event_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    existing = await db["events"].find_one({"id": event_id}, {"_id": 0})
    if existing is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    _require_target_admin(
        current_user,
        existing.get("sourceType"),
        existing.get("sourceName"),
        "Only admins can delete events.",
    )
    await db["events"].delete_one({"id": event_id})
    return {"status": "deleted"}


@router.get("/requests", summary="List file and announcement upload requests")
async def list_upload_requests(
    request_type: str = Query(default="all"),
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if request_type in (
        "file",
        "announcement",
        "join",
        "create_community",
        "create_university",
    ):
        query["requestType"] = request_type

    all_docs = (
        await db["upload_requests"]
        .find(query, {"_id": 0})
        .sort("id", -1)
        .to_list(200)
    )
    if current_user.role == "admin":
        return all_docs

    return [
        doc
        for doc in all_docs
        if doc.get("requestedByEmail") == current_user.email
        or _can_review_request(current_user, doc)
    ]


@router.post(
    "/requests",
    status_code=status.HTTP_201_CREATED,
    summary="Submit a file or announcement request to College or Community admins",
)
async def create_upload_request(
    payload: CreateUploadRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    requests_col = db["upload_requests"]
    existing = await requests_col.find({}, {"_id": 0}).sort("id", 1).to_list(300)
    next_id = max((int(r.get("id", 0)) for r in existing), default=0) + 1

    target_name = payload.targetName.strip()
    if payload.requestType in ("create_community", "create_university"):
        target_name = await _ensure_unique_org_name(
            db, target_name or payload.title, include_pending=True
        )
    elif payload.requestType == "file" and not payload.subject.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Subject is required for file upload requests.",
        )

    if payload.requestType == "join":
        # Avoid duplicate pending join requests for the same college or community
        for item in existing:
            if (
                item.get("requestType") == "join"
                and item.get("status") == "pending"
                and item.get("requestedByEmail") == current_user.email
                and item.get("targetType") == payload.targetType
                and item.get("targetName") == target_name
            ):
                return item

        if payload.targetType == "community":
            comm = await db["communities"].find_one({"name": target_name})
            if comm and _is_community_joined(comm, current_user.email):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"You have already joined {target_name}.",
                )
        else:
            uni = await db["universities"].find_one({"name": target_name})
            if uni and current_user.email in (uni.get("memberEmails") or []):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"You have already joined {target_name}.",
                )

    doc = {
        "id": next_id,
        "requestType": payload.requestType,
        "targetType": payload.targetType,
        "targetName": target_name,
        "status": "pending",
        "title": payload.title.strip(),
        "subject": payload.subject.strip(),
        "fileType": payload.fileType.strip().upper() or "PDF",
        "size": payload.size.strip() or "1.0 MB",
        "description": payload.description.strip(),
        "url": payload.url.strip(),
        "tag": payload.tag.strip() or "Campus Update",
        "category": payload.category.strip(),
        "short": payload.short.strip(),
        "location": payload.location.strip(),
        "orgType": payload.orgType.strip(),
        "filterCategory": payload.filterCategory.strip(),
        "requestedBy": current_user.full_name or current_user.username,
        "requestedByEmail": current_user.email,
        "createdAt": datetime.now(timezone.utc).strftime("%b %d, %Y %I:%M %p"),
        "reviewedBy": None,
        "reviewedAt": None,
        "reviewNote": None,
    }
    await requests_col.insert_one(doc)
    doc.pop("_id", None)
    if payload.requestType in ("create_community", "create_university"):
        kind_label = (
            "New Community Request"
            if payload.requestType == "create_community"
            else "New University Request"
        )
        await _notify_global_admins(
            db,
            actor_email=current_user.email,
            category="incoming_request",
            title=f"{kind_label}: {target_name}",
            message=f"{doc['requestedBy']} requested to create '{target_name}'.",
            actor=doc["requestedBy"],
            target_type=payload.targetType,
            target_name=target_name,
            link_page="notifications",
        )
    else:
        req_label = (
            "Join Request"
            if payload.requestType == "join"
            else "File Upload Request"
            if payload.requestType == "file"
            else "Announcement Request"
        )
        await _notify_target_admins(
            db,
            target_type=payload.targetType,
            target_name=target_name,
            actor_email=current_user.email,
            category="incoming_request",
            title=f"New {req_label}: {target_name}",
            message=f"{doc['requestedBy']} submitted \"{doc['title']}\" for {target_name}.",
            actor=doc["requestedBy"],
            link_page="notifications",
        )
    return doc


@router.post(
    "/requests/{request_id}/review",
    summary="Approve or reject a pending file/announcement request (Admin only)",
)
async def review_upload_request(
    request_id: int,
    payload: ReviewUploadRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    requests_col = db["upload_requests"]
    req_doc = await requests_col.find_one({"id": request_id})
    if req_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found.")
    if not _can_review_request(current_user, req_doc):
        detail = (
            "Only Global Admin can approve or reject Community/University creation requests."
            if req_doc.get("requestType") in ("create_community", "create_university")
            else f"Only admins of {req_doc.get('targetName')} can review this request."
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=detail,
        )
    if req_doc.get("status") != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request has already been {req_doc.get('status')}.",
        )

    now_str = datetime.now(timezone.utc).strftime("%b %d, %Y %I:%M %p")
    reviewer = current_user.full_name or current_user.username
    published_item: dict[str, Any] | None = None

    if payload.action == "approve":
        if req_doc.get("requestType") == "file":
            files_col = db["files"]
            existing_files = await files_col.find({}, {"_id": 0}).sort("id", 1).to_list(200)
            next_file_id = max((int(f.get("id", 0)) for f in existing_files), default=0) + 1
            published_item = {
                "id": next_file_id,
                "title": req_doc["title"],
                "subject": req_doc.get("subject") or "General",
                "fileType": req_doc.get("fileType") or "PDF",
                "size": req_doc.get("size") or "1.0 MB",
                "description": req_doc.get("description") or f"Approved by {req_doc['targetName']}.",
                "url": req_doc.get("url") or "",
                "author": f"{req_doc['requestedBy']} (Approved by {reviewer})",
                "sourceType": req_doc["targetType"],
                "sourceName": req_doc["targetName"],
                "uploadedAt": datetime.now(timezone.utc).strftime("%b %d, %Y"),
            }
            await files_col.insert_one(dict(published_item))
        elif req_doc.get("requestType") == "announcement":
            ann_col = db["announcements"]
            existing_anns = await ann_col.find({}, {"_id": 0}).sort("id", 1).to_list(200)
            next_ann_id = max((int(a.get("id", 0)) for a in existing_anns), default=0) + 1
            published_item = {
                "id": next_ann_id,
                "title": req_doc["title"],
                "tag": req_doc.get("tag") or "Campus Update",
                "sourceType": req_doc["targetType"],
                "sourceName": req_doc["targetName"],
                "author": f"{req_doc['requestedBy']} (Approved by {reviewer})",
                "time": datetime.now(timezone.utc).strftime("%b %d, %Y"),
            }
            await ann_col.insert_one(dict(published_item))
        elif req_doc.get("requestType") == "join":
            requester_email = req_doc.get("requestedByEmail")
            requester_name = req_doc.get("requestedBy") or "Student"
            target_name = req_doc.get("targetName")
            if req_doc.get("targetType") == "community":
                comm_col = db["communities"]
                comm = await comm_col.find_one({"name": target_name})
                if comm is not None:
                    member_emails = list(comm.get("memberEmails") or [])
                    people = list(comm.get("people") or [])
                    new_members = int(comm.get("members", 0))
                    if requester_email and requester_email not in member_emails:
                        member_emails.append(requester_email)
                        new_members += 1
                    if not any(p.get("name") == requester_name for p in people):
                        people.append(
                            {
                                "name": requester_name,
                                "initials": _initials(requester_name),
                                "role": "Member",
                                "color": "person-purple",
                            }
                        )
                    await comm_col.update_one(
                        {"id": comm["id"]},
                        {
                            "$set": {
                                "memberEmails": member_emails,
                                "members": new_members,
                                "status": "Joined",
                                "people": people,
                            }
                        },
                    )
                    published_item = await comm_col.find_one({"id": comm["id"]}, {"_id": 0})
            else:
                uni_col = db["universities"]
                uni = await uni_col.find_one({"name": target_name})
                if uni is not None:
                    member_emails = list(uni.get("memberEmails") or [])
                    if requester_email and requester_email not in member_emails:
                        member_emails.append(requester_email)
                    await uni_col.update_one(
                        {"id": uni["id"]},
                        {"$set": {"memberEmails": member_emails}},
                    )
                    published_item = await uni_col.find_one({"id": uni["id"]}, {"_id": 0})

                if requester_email:
                    await db["users"].update_one(
                        {"email": requester_email},
                        {"$set": {"college": target_name}},
                    )
        elif req_doc.get("requestType") == "create_community":
            requester_email = str(req_doc.get("requestedByEmail") or "").strip().lower()
            requester_name = str(req_doc.get("requestedBy") or "Admin")
            created_comm, _ = await _create_community_doc(
                db,
                name=str(req_doc.get("targetName") or req_doc.get("title") or ""),
                category=str(req_doc.get("category") or "Technology"),
                short=str(req_doc.get("short") or ""),
                description=str(req_doc.get("description") or ""),
                creator_email=requester_email,
                creator_name=requester_name,
            )
            published_item = _serialize_community(created_comm, current_user.email)
        elif req_doc.get("requestType") == "create_university":
            requester_email = str(req_doc.get("requestedByEmail") or "").strip().lower()
            created_uni, _ = await _create_university_doc(
                db,
                name=str(req_doc.get("targetName") or req_doc.get("title") or ""),
                short=str(req_doc.get("short") or ""),
                location=str(req_doc.get("location") or "India"),
                org_type=str(req_doc.get("orgType") or "Private Institute"),
                filter_category=str(req_doc.get("filterCategory") or "Technology"),
                description=str(req_doc.get("description") or ""),
                creator_email=requester_email,
            )
            published_item = created_uni

        new_status = "approved"
    else:
        new_status = "rejected"

    await requests_col.update_one(
        {"id": request_id},
        {
            "$set": {
                "status": new_status,
                "reviewedBy": reviewer,
                "reviewedAt": now_str,
                "reviewNote": payload.reviewNote.strip() or None,
            }
        },
    )
    updated_request = await requests_col.find_one({"id": request_id}, {"_id": 0})
    requester_email = str(req_doc.get("requestedByEmail") or "").strip().lower()
    if requester_email and requester_email != current_user.email:
        req_type = req_doc.get("requestType")
        target_name = str(req_doc.get("targetName") or "")
        target_type = str(req_doc.get("targetType") or "community")
        dest_page = (
            "communities"
            if req_type in ("join", "create_community") and target_type == "community"
            else "campus"
            if req_type in ("join", "create_university")
            else "files"
            if req_type == "file"
            else "announcements"
        )
        await _create_notification(
            db,
            recipient_email=requester_email,
            category="request",
            title=f"Request {new_status.title()}: {req_doc.get('title')}",
            message=(
                f"{reviewer} {new_status} your {req_type} request for {target_name}."
                + (f" Note: {payload.reviewNote.strip()}" if payload.reviewNote.strip() else "")
            ),
            actor=reviewer,
            target_type=target_type,
            target_name=target_name,
            link_page=dest_page,
        )
    if new_status == "approved" and req_doc.get("requestType") in ("file", "announcement"):
        await _notify_target_members(
            db,
            target_type=str(req_doc.get("targetType") or "community"),
            target_name=str(req_doc.get("targetName") or ""),
            actor_email=requester_email or current_user.email,
            category=str(req_doc.get("requestType")),
            title=f"New {req_doc.get('requestType')} in {req_doc.get('targetName')}",
            message=f"{req_doc.get('requestedBy')} published \"{req_doc.get('title')}\" (approved by {reviewer}).",
            actor=str(req_doc.get("requestedBy") or reviewer),
            link_page="files" if req_doc.get("requestType") == "file" else "announcements",
        )
    return {"request": updated_request, "published": published_item}


@router.get("/admin/overview", summary="Get admin and teacher management overview")
async def get_admin_overview(
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    users_docs = await db["users"].find({}, {"hashed_password": 0}).to_list(1000)
    all_users = [UserResponse.from_mongo(doc).model_dump() for doc in users_docs]
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    universities = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(50)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(50)
    requests_list = await db["upload_requests"].find({}, {"_id": 0}).sort("id", -1).to_list(100)
    files_count = await db["files"].count_documents({})
    students_count = await db["students"].count_documents({})
    pending_requests = sum(1 for r in requests_list if r.get("status") == "pending")

    is_super_admin = bool(
        current_user
        and (
            current_user.role == "admin"
            or current_user.email in SUPER_ADMIN_EMAILS
        )
    )
    scoped_colleges = list(current_user.adminColleges or []) if current_user else []
    scoped_communities = list(current_user.adminCommunities or []) if current_user else []

    if is_super_admin:
        visible_scope = "all"
        users = all_users
    elif current_user and (scoped_colleges or scoped_communities):
        visible_scope = "scoped"
        college_norms = {" ".join(c.split()).lower() for c in scoped_colleges if c.strip()}
        comm_norms = {" ".join(c.split()).lower() for c in scoped_communities if c.strip()}
        allowed_emails: set[str] = {current_user.email.strip().lower()}
        allowed_college_aliases: set[str] = set(college_norms)

        for uni in universities:
            uni_name_norm = " ".join(str(uni.get("name") or "").split()).lower()
            uni_short_norm = " ".join(str(uni.get("short") or "").split()).lower()
            if uni_name_norm in college_norms or uni_short_norm in college_norms:
                if uni_name_norm:
                    allowed_college_aliases.add(uni_name_norm)
                if uni_short_norm:
                    allowed_college_aliases.add(uni_short_norm)
                for raw_email in uni.get("memberEmails") or []:
                    em = str(raw_email or "").strip().lower()
                    if em:
                        allowed_emails.add(em)

        for comm in communities:
            comm_name_norm = " ".join(str(comm.get("name") or "").split()).lower()
            if comm_name_norm in comm_norms:
                for raw_email in comm.get("memberEmails") or []:
                    em = str(raw_email or "").strip().lower()
                    if em:
                        allowed_emails.add(em)

        users = []
        for u in all_users:
            u_email = str(u.get("email") or "").strip().lower()
            u_college = " ".join(str(u.get("college") or "").split()).lower()
            if u_email in allowed_emails or (u_college and u_college in allowed_college_aliases):
                users.append(u)
    else:
        visible_scope = "none"
        users = []

    return {
        "visibleScope": visible_scope,
        "counts": {
            "users": len(users),
            "students": students_count,
            "communities": len(communities),
            "announcements": len(announcements),
            "events": len(events),
            "files": files_count,
            "pendingRequests": pending_requests,
        },
        "users": users,
        "communities": communities,
        "universities": universities,
        "announcements": announcements,
        "events": events,
        "requests": requests_list,
    }


@router.patch("/admin/users/{user_id}/role", summary="Update a user role")
async def update_user_role(
    user_id: str,
    payload: UpdateUserRoleRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    _require_admin(current_user, "Only Super Admin can change global admin roles.")
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID.")

    target_doc = await db["users"].find_one({"_id": ObjectId(user_id)})
    if target_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    target_email = str(target_doc.get("email", "")).strip().lower()
    if target_email in SUPER_ADMIN_EMAILS and payload.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Primary owner Super Admin cannot be demoted.",
        )

    await db["users"].update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"role": payload.role}},
    )
    updated_doc = await db["users"].find_one({"_id": ObjectId(user_id)})
    actor_name = current_user.full_name or current_user.username
    if target_email != current_user.email:
        await _create_notification(
            db,
            recipient_email=target_email,
            category="admin",
            title=(
                "You were promoted to Global Admin"
                if payload.role == "admin"
                else "Your account role was updated"
            ),
            message=(
                f"{actor_name} granted you Global Admin access across all Colleges and Communities."
                if payload.role == "admin"
                else f"{actor_name} changed your global account role to Member."
            ),
            actor=actor_name,
            link_page="admin" if payload.role == "admin" else "dashboard",
        )
    return UserResponse.from_mongo(updated_doc).model_dump()


@router.delete(
    "/admin/users/{user_id}",
    summary="Delete a user account and linked student profile (Super Admin only)",
)
async def delete_user_account(
    user_id: str,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    _require_admin(current_user, "Only Super Admin can delete user accounts.")
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID.")

    target_doc = await db["users"].find_one({"_id": ObjectId(user_id)})
    if target_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    target_email = str(target_doc.get("email", "")).strip().lower()
    if str(target_doc["_id"]) == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own Super Admin account.",
        )
    if target_email in SUPER_ADMIN_EMAILS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Primary owner Super Admin account cannot be deleted.",
        )

    await db["users"].delete_one({"_id": ObjectId(user_id)})
    await db["students"].delete_many({"userId": user_id})
    if target_email:
        await db["students"].delete_many({"email": target_email})
        await db["notifications"].delete_many({"recipientEmail": target_email})

        # Remove the deleted user's email from joined campuses and communities.
        for col_name in ("universities", "communities"):
            docs = await db[col_name].find({}, {"_id": 0, "id": 1, "memberEmails": 1}).to_list(500)
            for doc in docs:
                members = list(doc.get("memberEmails") or [])
                filtered = [m for m in members if str(m or "").strip().lower() != target_email]
                if len(filtered) != len(members):
                    await db[col_name].update_one(
                        {"id": doc["id"]},
                        {"$set": {"memberEmails": filtered}},
                    )

    return {"status": "deleted", "id": user_id, "email": target_email}


@router.patch(
    "/admin/users/{user_id}/scopes",
    summary="Assign specific Colleges and Communities a user administers",
)
async def update_user_admin_scopes(
    user_id: str,
    payload: UpdateAdminScopesRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    _require_admin(current_user, "Only Super Admin can assign bulk admin scopes.")
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID.")

    colleges = list(dict.fromkeys(c.strip() for c in payload.adminColleges if c.strip()))
    communities = list(dict.fromkeys(c.strip() for c in payload.adminCommunities if c.strip()))

    result = await db["users"].update_one(
        {"_id": ObjectId(user_id)},
        {
            "$set": {
                "adminColleges": colleges,
                "adminCommunities": communities,
            }
        },
    )
    if getattr(result, "matched_count", 0) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    updated_doc = await db["users"].find_one({"_id": ObjectId(user_id)})
    target_email = str(updated_doc.get("email") or "").strip().lower()
    actor_name = current_user.full_name or current_user.username
    if target_email and target_email != current_user.email:
        parts = []
        if colleges:
            parts.append(f"Colleges: {', '.join(colleges)}")
        if communities:
            parts.append(f"Communities: {', '.join(communities)}")
        summary = " · ".join(parts) if parts else "No College or Community admin assignments"
        await _create_notification(
            db,
            recipient_email=target_email,
            category="admin",
            title="Admin permissions updated",
            message=f"{actor_name} updated your admin permissions ({summary}).",
            actor=actor_name,
            link_page="admin",
        )
    return UserResponse.from_mongo(updated_doc).model_dump()


@router.get("/admins/members", summary="List registered users and their College/Community admin status")
async def list_admin_members(db=Depends(get_database)) -> list[dict[str, Any]]:
    docs = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    results = []
    for doc in docs:
        user = UserResponse.from_mongo(doc)
        display_name = user.full_name or user.username
        results.append(
            {
                "id": user.id,
                "name": display_name,
                "username": user.username,
                "email": str(user.email),
                "initials": _initials(display_name),
                "role": user.role,
                "isSuperAdmin": str(user.email).lower() in SUPER_ADMIN_EMAILS or user.role == "admin",
                "adminColleges": user.adminColleges,
                "adminCommunities": user.adminCommunities,
            }
        )
    return results


@router.post(
    "/admins/manage",
    summary="Add or remove a College or Community admin (WhatsApp-style group admin control)",
)
async def manage_target_admin(
    payload: ManageTargetAdminRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    target_name = payload.targetName.strip()
    _require_target_admin(
        current_user,
        payload.targetType,
        target_name,
        f"Only Super Admin or an existing admin of {target_name} can change admins here.",
    )

    target_email = payload.userEmail.strip().lower()
    user_doc = await db["users"].find_one({"email": target_email})
    if user_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if payload.action == "remove" and (
        target_email in SUPER_ADMIN_EMAILS or user_doc.get("role") == "admin"
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Super Admin cannot be removed from admin access.",
        )

    field = "adminColleges" if payload.targetType == "college" else "adminCommunities"
    current_list = list(user_doc.get(field) or [])

    if payload.action == "add":
        if target_name not in current_list:
            current_list.append(target_name)
    else:
        current_list = [item for item in current_list if item != target_name]

    await db["users"].update_one(
        {"_id": user_doc["_id"]},
        {"$set": {field: current_list}},
    )

    # Keep community moderator display synced with assigned community admins
    if payload.targetType == "community":
        all_users = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
        admin_names = [
            (u.get("full_name") or u.get("username"))
            for u in all_users
            if target_name in (u.get("adminCommunities") or [])
        ]
        if admin_names:
            await db["communities"].update_one(
                {"name": target_name},
                {"$set": {"moderator": ", ".join(admin_names)}},
            )

    updated_doc = await db["users"].find_one({"_id": user_doc["_id"]})
    actor_name = current_user.full_name or current_user.username
    if target_email != current_user.email:
        dest_page = "communities" if payload.targetType == "community" else "campus"
        await _create_notification(
            db,
            recipient_email=target_email,
            category="admin",
            title=(
                f"You are now Admin of {target_name}"
                if payload.action == "add"
                else f"Admin access removed: {target_name}"
            ),
            message=(
                f"{actor_name} made you a {payload.targetType} admin for {target_name}. You can now upload files, post announcements, and approve requests."
                if payload.action == "add"
                else f"{actor_name} removed your {payload.targetType} admin access for {target_name}."
            ),
            actor=actor_name,
            target_type=payload.targetType,
            target_name=target_name,
            link_page=dest_page,
        )
    return UserResponse.from_mongo(updated_doc).model_dump()


@router.get("/notifications", summary="List current user's personal and activity notifications")
async def list_notifications(
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    docs = (
        await db["notifications"]
        .find({"recipientEmail": current_user.email}, {"_id": 0})
        .sort("id", -1)
        .to_list(100)
    )
    return docs


@router.get("/notifications/summary", summary="Get unread notifications and pending admin requests count")
async def notifications_summary(
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, int]:
    notifs = await db["notifications"].find(
        {"recipientEmail": current_user.email}, {"_id": 0}
    ).to_list(200)
    unread_personal = sum(
        1
        for n in notifs
        if not n.get("read") and n.get("category") != "incoming_request"
    )
    all_requests = await db["upload_requests"].find({}, {"_id": 0}).to_list(200)
    pending_action_requests = sum(
        1
        for r in all_requests
        if r.get("status") == "pending" and _can_review_request(current_user, r)
    )
    return {
        "unreadNotifications": unread_personal,
        "pendingActionRequests": pending_action_requests,
        "totalBadge": unread_personal + pending_action_requests,
    }


@router.post("/notifications/{notification_id}/read", summary="Mark a notification as read")
async def mark_notification_read(
    notification_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    existing = await db["notifications"].find_one({"id": notification_id})
    if existing is None or existing.get("recipientEmail") != current_user.email:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    await db["notifications"].update_one(
        {"id": notification_id},
        {"$set": {"read": True}},
    )
    return {"status": "read"}


@router.post("/notifications/read-all", summary="Mark all user notifications as read")
async def mark_all_notifications_read(
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    await db["notifications"].update_many(
        {"recipientEmail": current_user.email},
        {"$set": {"read": True}},
    )
    return {"status": "ok"}


_DEMO_SEED_DATA: dict[str, list[dict[str, Any]]] = {
    "universities": [
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore, Madhya Pradesh",
            "type": "Private Institute",
            "color": "acropolis",
            "filterCategory": "Technology",
            "studentCount": 1420,
            "description": "Discover students and campus communities across engineering and computer science.",
        },
        {
            "id": 2,
            "name": "Devi Ahilya Vishwavidyalaya",
            "short": "DAVV",
            "location": "Indore, Madhya Pradesh",
            "type": "State University",
            "color": "davv",
            "filterCategory": "Universities",
            "studentCount": 2150,
            "description": "Explore academic communities, research clubs, and student connections.",
        },
        {
            "id": 3,
            "name": "IIT Indore",
            "short": "IIT",
            "location": "Simrol, Indore",
            "type": "Institute of Technology",
            "color": "iit",
            "filterCategory": "Technology",
            "studentCount": 1890,
            "description": "Connect with the campus student network, coding clubs, and innovation labs.",
        },
        {
            "id": 4,
            "name": "IIM Indore",
            "short": "IIM",
            "location": "Rau, Indore",
            "type": "Management Institute",
            "color": "iim",
            "filterCategory": "Management",
            "studentCount": 1120,
            "description": "Explore campus connections, leadership forums, and entrepreneurship communities.",
        },
    ],
    "students": [
        {
            "id": 1,
            "name": "Aarav Sharma",
            "initials": "AS",
            "college": "Acropolis Institute",
            "department": "Computer Science",
            "year": "3rd Year",
            "skills": ["Python", "React", "SQL"],
            "about": "Full-stack learner passionate about Python backends, React UIs, and open-source campus tools.",
        },
        {
            "id": 2,
            "name": "Priya Verma",
            "initials": "PV",
            "college": "Acropolis Institute",
            "department": "Information Technology",
            "year": "2nd Year",
            "skills": ["Java", "UI/UX", "Figma"],
            "about": "UI/UX enthusiast focused on accessible design systems and frontend engineering.",
        },
        {
            "id": 7,
            "name": "Rohan Joshi",
            "initials": "RJ",
            "college": "DAVV",
            "department": "Computer Science",
            "year": "4th Year",
            "skills": ["Python", "MongoDB", "Docker"],
            "about": "Backend developer building scalable REST APIs and cloud-native student tools.",
        },
        {
            "id": 8,
            "name": "Meera Nair",
            "initials": "MN",
            "college": "IIM Indore",
            "department": "Information Technology",
            "year": "3rd Year",
            "skills": ["SQL", "Python", "Data Analysis"],
            "about": "Aspiring data analyst turning campus survey and placement data into interactive dashboards.",
        },
    ],
    "communities": [
        {
            "id": 1,
            "name": "Coding & Development",
            "category": "Technology",
            "short": "CD",
            "description": "A space for developers and coding enthusiasts to learn, build projects, solve problems and grow together.",
            "members": 1248,
            "color": "cc-purple",
            "initials": "CD",
            "status": "Public",
            "moderator": "Alex Morgan",
            "memberEmails": [],
            "discussions": [
                {
                    "id": 1,
                    "author": "Alex Morgan",
                    "initials": "AM",
                    "time": "2 hours ago",
                    "title": "What are you building this semester?",
                    "content": "Let's share our current projects, ideas and tech stacks!",
                    "replies": [],
                    "repliesCount": 18,
                    "tag": "Projects",
                }
            ],
            "resources": [],
            "people": [
                {"name": "Alex Morgan", "initials": "AM", "role": "Moderator", "color": "person-purple"}
            ],
        },
        {
            "id": 2,
            "name": "Data Science Hub",
            "category": "Technology",
            "short": "DS",
            "description": "Explore data science, Python, analytics, machine learning and real-world projects.",
            "members": 864,
            "color": "cc-blue",
            "initials": "DS",
            "status": "Public",
            "moderator": "Priya Sharma",
            "memberEmails": [],
            "discussions": [],
            "resources": [],
            "people": [],
        },
    ],
    "conversations": [
        {
            "id": 4,
            "name": "Karan Mehta",
            "initials": "KM",
            "type": "direct",
            "status": "Student",
            "messages": [
                {"id": 1, "text": "Are the slides ready for our MongoDB + FastAPI demo?", "time": "9:15 AM", "sent": False},
                {"id": 2, "text": "Yes! All APIs and Atlas collections are live and tested.", "time": "9:18 AM", "sent": True},
            ],
        },
        {
            "id": 5,
            "name": "Minor Project Team",
            "initials": "MP",
            "type": "groups",
            "status": "5 members",
            "messages": [
                {"id": 1, "text": "Minor project presentation starts at 11 AM in CS Seminar Hall.", "time": "10:00 AM", "sent": False},
                {"id": 2, "text": "Awesome, we will demonstrate live signup, communities, and chat!", "time": "10:04 AM", "sent": True},
            ],
        },
    ],
}


_LEGACY_FAKE_TITLES = {
    "files": [
        "Data Structures & Algorithms Notes",
        "Python for Data Analysis Handbook",
        "Full-Stack Web Development Roadmap",
        "Campus Placement Aptitude & DSA Sheet",
        "Minor Project Presentation Deck (FastAPI + MongoDB)",
        "DBMS & OS Viva Question Bank",
    ],
    "announcements": [
        "MongoDB Atlas backend is now live for Student Community!",
        "Annual Campus Hackathon registrations close this Friday.",
        "Minor Project Live Demo & Viva Presentations begin this week in CS Seminar Hall.",
        "Mock Technical Interviews & Resume Review sessions open for 3rd and 4th year students.",
        "Hands-on MongoDB Atlas & Cloud Backend session recording uploaded in Files / Notes.",
    ],
    "events": [
        "Full-Stack & MongoDB Workshop",
        "Campus Project Demo Day",
        "Minor Project Live Showcase & Jury Review",
        "Mock Interview & Coding Sprint",
    ],
}


@router.post("/admin/cleanup-fake-content", summary="Remove legacy fake demo files, announcements, and events (Admin only)")
async def cleanup_fake_content(
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    _require_admin(current_user, "Only admins can remove fake demo content.")
    removed: dict[str, int] = {}
    for collection_name, titles in _LEGACY_FAKE_TITLES.items():
        col = db[collection_name]
        count = 0
        for title in titles:
            res = await col.delete_many({"title": title})
            count += getattr(res, "deleted_count", 0)
        removed[collection_name] = count

    comms = await db["communities"].find({}, {"_id": 0, "id": 1, "resources": 1}).to_list(100)
    comm_res_cleared = 0
    for comm in comms:
        if comm.get("resources"):
            await db["communities"].update_one({"id": comm["id"]}, {"$set": {"resources": []}})
            comm_res_cleared += len(comm["resources"])
    removed["communityResources"] = comm_res_cleared

    return {"status": "ok", "removed": removed}


@router.post("/admin/seed-demo", summary="Insert presentation dummy data into MongoDB")
async def seed_presentation_demo_data(db=Depends(get_database)) -> dict[str, Any]:
    inserted_counts: dict[str, int] = {}
    totals: dict[str, int] = {}

    for collection_name, docs in _DEMO_SEED_DATA.items():
        col = db[collection_name]
        inserted = 0
        for doc in docs:
            existing = await col.find_one({"id": doc["id"]})
            if existing is None:
                await col.insert_one(dict(doc))
                inserted += 1
        inserted_counts[collection_name] = inserted
        totals[collection_name] = await col.count_documents({})

    users_col = db["users"]
    demo_email = "aarav@campus.edu"
    existing_demo = await users_col.find_one({"email": demo_email})
    if existing_demo is None:
        now = datetime.now(timezone.utc)
        hashed_pw = await asyncio.to_thread(hash_password, "Student@123")
        await users_col.insert_one(
            {
                "username": "aarav_sharma",
                "username_lower": "aarav_sharma",
                "email": demo_email,
                "full_name": "Aarav Sharma",
                "college": "Acropolis Institute",
                "department": "Computer Science",
                "year": "3rd Year",
                "bio": "Full-stack learner passionate about Python backends and React UIs.",
                "hashed_password": hashed_pw,
                "role": "member",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            }
        )
        inserted_counts["users"] = 1
    else:
        inserted_counts["users"] = 0
    totals["users"] = await users_col.count_documents({})

    return {
        "status": "ok",
        "inserted": inserted_counts,
        "totals": totals,
    }
