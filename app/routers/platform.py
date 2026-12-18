import asyncio
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.database import get_database
from app.core.security import get_current_user, get_optional_current_user, hash_password
from app.schemas.auth import UserResponse
from app.schemas.platform import (
    AddGroupMembersRequest,
    CreateAnnouncementRequest,
    CreateConversationRequest,
    CreateDiscussionRequest,
    CreateEventRequest,
    CreateFileRequest,
    CreateReplyRequest,
    CreateStudentRequest,
    CreateUploadRequest,
    ReviewUploadRequest,
    SendMessageRequest,
    UpdateUserRoleRequest,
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


@router.get("/campus", summary="Get campus explorer directory data")
async def get_campus(db=Depends(get_database)) -> dict[str, Any]:
    universities = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(3)
    students = await db["students"].find({}, {"_id": 0}).sort("id", 1).to_list(3)
    return {
        "universities": universities,
        "communities": communities,
        "students": students,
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
            if not (name_match or skill_match):
                continue
        results.append(doc)
    return results


@router.post("/students", status_code=status.HTTP_201_CREATED, summary="Create a new student profile")
async def create_student(
    payload: CreateStudentRequest,
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    students = db["students"]
    existing = await students.find({}, {"_id": 0}).sort("id", 1).to_list(500)
    next_id = max((int(s.get("id", 0)) for s in existing), default=0) + 1

    cleaned_skills = [skill.strip() for skill in payload.skills if skill.strip()]
    cleaned_achievements = [item.strip() for item in payload.achievements if item.strip()]
    doc = {
        "id": next_id,
        "name": payload.name.strip(),
        "initials": _initials(payload.name),
        "college": payload.college.strip(),
        "department": payload.department.strip(),
        "year": payload.year.strip(),
        "skills": cleaned_skills or ["Student"],
        "about": (payload.about or "").strip() or None,
        "github": (payload.github or "").strip() or None,
        "projects": [project.model_dump() for project in payload.projects],
        "achievements": cleaned_achievements,
        "createdBy": current_user.username if current_user else "campus",
    }
    await students.insert_one(doc)
    doc.pop("_id", None)
    return doc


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


@router.get("/universities", summary="List universities with branches, years, and students by department")
async def list_universities_with_students(db=Depends(get_database)) -> list[dict[str, Any]]:
    universities = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    students = await db["students"].find({}, {"_id": 0}).sort("id", 1).to_list(500)

    enriched: list[dict[str, Any]] = []
    for uni in universities:
        uni_name = str(uni.get("name", ""))
        uni_short = str(uni.get("short", ""))
        aliases = {uni_name.strip().lower(), uni_short.strip().lower()}

        matched_students = [
            student
            for student in students
            if str(student.get("college", "")).strip().lower() in aliases
        ]

        dept_map: dict[str, list[dict[str, Any]]] = {
            branch: [] for branch in _UNIVERSITY_DEFAULT_BRANCHES.get(uni_name, [])
        }
        year_counts: dict[str, int] = {year: 0 for year in _STANDARD_YEARS}

        for student in matched_students:
            dept = str(student.get("department") or "General").strip()
            dept_map.setdefault(dept, []).append(student)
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

        item = dict(uni)
        item["totalBranches"] = len(departments)
        item["years"] = list(year_counts.keys())
        item["yearCounts"] = year_counts
        item["totalStudentsInDirectory"] = len(matched_students)
        item["departments"] = departments
        item["students"] = matched_students
        enriched.append(item)

    return enriched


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
        if term:
            haystack = f"{name} {username} {email} {college} {department}".lower()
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
        "participants": participants,
        "participantProfiles": participant_profiles,
        "messages": [],
    }
    await conversations.insert_one(doc)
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

    existing_messages = list(chat.get("messages") or [])
    next_msg_id = max((int(m.get("id", 0)) for m in existing_messages), default=0) + 1
    new_message = {
        "id": next_msg_id,
        "text": payload.text.strip(),
        "time": datetime.now().strftime("%I:%M %p").lstrip("0"),
        "sent": True,
        "sender": (current_user.full_name or current_user.username) if current_user else "Student",
        "senderEmail": current_user.email if current_user else None,
    }

    await conversations.update_one(
        {"id": conversation_id},
        {"$push": {"messages": new_message}},
    )
    updated = await conversations.find_one({"id": conversation_id}, {"_id": 0})
    return _serialize_chat(updated, current_user)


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


def _require_admin(current_user: UserResponse, detail: str) -> None:
    if current_user.role != "admin":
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
    _require_admin(
        current_user,
        "Only college or community admins can upload files directly. Please submit a file upload request instead.",
    )
    files = db["files"]
    existing = await files.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(f.get("id", 0)) for f in existing), default=0) + 1
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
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
    return doc


@router.delete("/files/{file_id}", summary="Delete a study file or note (Admin only)")
async def delete_file(
    file_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    _require_admin(current_user, "Only admins can delete files.")
    result = await db["files"].delete_one({"id": file_id})
    if getattr(result, "deleted_count", 0) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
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
    _require_admin(
        current_user,
        "Only college or community admins can publish announcements directly. Please submit an announcement request instead.",
    )
    announcements = db["announcements"]
    existing = await announcements.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(a.get("id", 0)) for a in existing), default=0) + 1
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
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
    return doc


@router.delete("/announcements/{announcement_id}", summary="Delete an announcement (Admin only)")
async def delete_announcement(
    announcement_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    _require_admin(current_user, "Only admins can delete announcements.")
    result = await db["announcements"].delete_one({"id": announcement_id})
    if getattr(result, "deleted_count", 0) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Announcement not found.")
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
    _require_admin(
        current_user,
        "Only college or community admins can schedule events directly.",
    )
    events = db["events"]
    existing = await events.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(e.get("id", 0)) for e in existing), default=0) + 1
    source_name = payload.sourceName.strip() or current_user.college or (
        "College Admin" if payload.sourceType == "college" else "Community Admin"
    )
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
    return doc


@router.delete("/events/{event_id}", summary="Delete an event (Admin only)")
async def delete_event(
    event_id: int,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, str]:
    _require_admin(current_user, "Only admins can delete events.")
    result = await db["events"].delete_one({"id": event_id})
    if getattr(result, "deleted_count", 0) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    return {"status": "deleted"}


@router.get("/requests", summary="List file and announcement upload requests")
async def list_upload_requests(
    request_type: str = Query(default="all"),
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> list[dict[str, Any]]:
    query: dict[str, Any] = {}
    if current_user.role != "admin":
        query["requestedByEmail"] = current_user.email
    if request_type in ("file", "announcement"):
        query["requestType"] = request_type

    return (
        await db["upload_requests"]
        .find(query, {"_id": 0})
        .sort("id", -1)
        .to_list(200)
    )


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
    if payload.requestType == "file" and not payload.subject.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Subject is required for file upload requests.",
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
        "requestedBy": current_user.full_name or current_user.username,
        "requestedByEmail": current_user.email,
        "createdAt": datetime.now(timezone.utc).strftime("%b %d, %Y %I:%M %p"),
        "reviewedBy": None,
        "reviewedAt": None,
        "reviewNote": None,
    }
    await requests_col.insert_one(doc)
    doc.pop("_id", None)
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
    _require_admin(current_user, "Only college or community admins can review requests.")
    requests_col = db["upload_requests"]
    req_doc = await requests_col.find_one({"id": request_id})
    if req_doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found.")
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
                "author": f"{req_doc['requestedBy']} (via {req_doc['targetName']})",
                "sourceType": req_doc["targetType"],
                "sourceName": req_doc["targetName"],
                "uploadedAt": datetime.now(timezone.utc).strftime("%b %d, %Y"),
            }
            await files_col.insert_one(dict(published_item))
        else:
            ann_col = db["announcements"]
            existing_anns = await ann_col.find({}, {"_id": 0}).sort("id", 1).to_list(200)
            next_ann_id = max((int(a.get("id", 0)) for a in existing_anns), default=0) + 1
            published_item = {
                "id": next_ann_id,
                "title": req_doc["title"],
                "tag": req_doc.get("tag") or "Campus Update",
                "sourceType": req_doc["targetType"],
                "sourceName": req_doc["targetName"],
                "author": f"{req_doc['requestedBy']} (via {req_doc['targetName']})",
                "time": datetime.now(timezone.utc).strftime("%b %d, %Y"),
            }
            await ann_col.insert_one(dict(published_item))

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
    return {"request": updated_request, "published": published_item}


@router.get("/admin/overview", summary="Get admin and teacher management overview")
async def get_admin_overview(db=Depends(get_database)) -> dict[str, Any]:
    users_docs = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    users = [UserResponse.from_mongo(doc).model_dump() for doc in users_docs]
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    universities = await db["universities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(50)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(50)
    requests_list = await db["upload_requests"].find({}, {"_id": 0}).sort("id", -1).to_list(100)
    files_count = await db["files"].count_documents({})
    students_count = await db["students"].count_documents({})
    pending_requests = sum(1 for r in requests_list if r.get("status") == "pending")

    return {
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
    _current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user ID.")

    result = await db["users"].update_one(
        {"_id": ObjectId(user_id)},
        {"$set": {"role": payload.role}},
    )
    if getattr(result, "matched_count", 0) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    updated_doc = await db["users"].find_one({"_id": ObjectId(user_id)})
    return UserResponse.from_mongo(updated_doc).model_dump()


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
            "status": "Joined",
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
            "resources": [
                {
                    "name": "Data Structures & Algorithms Notes",
                    "type": "PDF",
                    "size": "2.4 MB",
                    "author": "Alex Morgan",
                }
            ],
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
            "status": "Joined",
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
        "Minor Project Presentation Deck (FastAPI + MongoDB)",
        "DBMS & OS Viva Question Bank",
    ],
    "announcements": [
        "Minor Project Live Demo & Viva Presentations begin this week in CS Seminar Hall.",
        "Mock Technical Interviews & Resume Review sessions open for 3rd and 4th year students.",
    ],
    "events": [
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
