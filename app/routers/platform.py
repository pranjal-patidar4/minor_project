from datetime import datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.database import get_database
from app.core.security import get_current_user, get_optional_current_user
from app.schemas.auth import UserResponse
from app.schemas.platform import (
    CreateAnnouncementRequest,
    CreateConversationRequest,
    CreateDiscussionRequest,
    CreateEventRequest,
    CreateFileRequest,
    CreateReplyRequest,
    SendMessageRequest,
    UpdateUserRoleRequest,
)

router = APIRouter(tags=["Platform"])


def _initials(name: str) -> str:
    parts = [part[0].upper() for part in name.split() if part]
    return ("".join(parts[:2]) or "ST")


def _serialize_community(doc: dict[str, Any], user_email: str | None) -> dict[str, Any]:
    item = dict(doc)
    item.pop("_id", None)
    member_emails = item.get("memberEmails") or []
    if user_email:
        item["status"] = "Joined" if user_email in member_emails else item.get("status", "Public")
    return item


@router.get("/dashboard", summary="Get dashboard overview data")
async def get_dashboard(
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    conversations = await db["conversations"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", 1).to_list(20)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(20)

    user_email = current_user.email if current_user else None
    joined_count = sum(
        1
        for community in communities
        if (
            (user_email and user_email in (community.get("memberEmails") or []))
            or (not user_email and community.get("status") == "Joined")
        )
    )
    total_messages = sum(len(chat.get("messages") or []) for chat in conversations)
    files_count = await db["files"].count_documents({})
    total_resources = files_count + sum(len(community.get("resources") or []) for community in communities)

    return {
        "stats": {
            "communities": joined_count,
            "totalCommunities": len(communities),
            "messages": total_messages,
            "sharedFiles": total_resources,
            "announcements": len(announcements),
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
    is_member = current_user.email in member_emails or (
        not member_emails and community.get("status") == "Joined"
    )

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


@router.get("/students/{student_id}", summary="Get student profile by ID")
async def get_student(student_id: int, db=Depends(get_database)) -> dict[str, Any]:
    student = await db["students"].find_one({"id": student_id}, {"_id": 0})
    if student is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")
    return student


@router.get("/chats", summary="List direct and group conversations")
async def list_conversations(db=Depends(get_database)) -> list[dict[str, Any]]:
    return await db["conversations"].find({}, {"_id": 0}).sort("id", 1).to_list(100)


@router.post("/chats", status_code=status.HTTP_201_CREATED, summary="Create a new conversation")
async def create_conversation(
    payload: CreateConversationRequest,
    current_user: UserResponse | None = Depends(get_optional_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    conversations = db["conversations"]
    existing = await conversations.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(c.get("id", 0)) for c in existing), default=0) + 1
    doc = {
        "id": next_id,
        "name": payload.name.strip(),
        "initials": _initials(payload.name),
        "type": payload.type,
        "status": payload.status.strip() or ("Group chat" if payload.type == "groups" else "Student"),
        "createdBy": current_user.username if current_user else "guest",
        "messages": [],
    }
    await conversations.insert_one(doc)
    doc.pop("_id", None)
    return doc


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
    }

    await conversations.update_one(
        {"id": conversation_id},
        {"$push": {"messages": new_message}},
    )
    updated = await conversations.find_one({"id": conversation_id}, {"_id": 0})
    return updated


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


@router.post("/files", status_code=status.HTTP_201_CREATED, summary="Share a new study file or note")
async def create_file(
    payload: CreateFileRequest,
    current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    files = db["files"]
    existing = await files.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(f.get("id", 0)) for f in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "subject": payload.subject.strip(),
        "fileType": payload.fileType.strip().upper() or "PDF",
        "size": payload.size.strip() or "1.0 MB",
        "description": payload.description.strip() or "Shared by campus member.",
        "url": payload.url.strip(),
        "author": current_user.full_name or current_user.username,
        "uploadedAt": "Just now",
    }
    await files.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("/announcements", summary="List campus announcements and upcoming events")
async def list_announcements(db=Depends(get_database)) -> dict[str, Any]:
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(100)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    return {"announcements": announcements, "events": events}


@router.post(
    "/announcements",
    status_code=status.HTTP_201_CREATED,
    summary="Publish a new campus announcement",
)
async def create_announcement(
    payload: CreateAnnouncementRequest,
    _current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    announcements = db["announcements"]
    existing = await announcements.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(a.get("id", 0)) for a in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "tag": payload.tag.strip() or "Campus Update",
        "time": "Just now",
    }
    await announcements.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.post(
    "/events",
    status_code=status.HTTP_201_CREATED,
    summary="Create an upcoming campus event",
)
async def create_event(
    payload: CreateEventRequest,
    _current_user: UserResponse = Depends(get_current_user),
    db=Depends(get_database),
) -> dict[str, Any]:
    events = db["events"]
    existing = await events.find({}, {"_id": 0}).sort("id", 1).to_list(200)
    next_id = max((int(e.get("id", 0)) for e in existing), default=0) + 1
    doc = {
        "id": next_id,
        "title": payload.title.strip(),
        "date": payload.date.strip(),
        "location": payload.location.strip(),
    }
    await events.insert_one(doc)
    doc.pop("_id", None)
    return doc


@router.get("/admin/overview", summary="Get admin and teacher management overview")
async def get_admin_overview(db=Depends(get_database)) -> dict[str, Any]:
    users_docs = await db["users"].find({}, {"hashed_password": 0}).to_list(200)
    users = [UserResponse.from_mongo(doc).model_dump() for doc in users_docs]
    communities = await db["communities"].find({}, {"_id": 0}).sort("id", 1).to_list(100)
    announcements = await db["announcements"].find({}, {"_id": 0}).sort("id", -1).to_list(50)
    events = await db["events"].find({}, {"_id": 0}).sort("id", 1).to_list(50)
    files_count = await db["files"].count_documents({})
    students_count = await db["students"].count_documents({})

    return {
        "counts": {
            "users": len(users),
            "students": students_count,
            "communities": len(communities),
            "announcements": len(announcements),
            "events": len(events),
            "files": files_count,
        },
        "users": users,
        "communities": communities,
        "announcements": announcements,
        "events": events,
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
    "files": [
        {
            "id": 5,
            "title": "Minor Project Presentation Deck (FastAPI + MongoDB)",
            "subject": "Minor Project",
            "fileType": "PPT",
            "size": "4.1 MB",
            "description": "Complete MongoDB Atlas, FastAPI REST API, and JWT authentication project architecture slides.",
            "url": "https://github.com/pranjal-patidar4/minor_project",
            "author": "Aarav Sharma",
            "uploadedAt": "Today",
        },
        {
            "id": 6,
            "title": "DBMS & OS Viva Question Bank",
            "subject": "Computer Science",
            "fileType": "PDF",
            "size": "2.9 MB",
            "description": "Solved Operating Systems, DBMS, and Computer Networks viva questions for final year students.",
            "url": "https://github.com/pranjal-patidar4/minor_project",
            "author": "Karan Mehta",
            "uploadedAt": "Yesterday",
        },
    ],
    "announcements": [
        {
            "id": 3,
            "title": "Minor Project Live Demo & Viva Presentations begin this week in CS Seminar Hall.",
            "tag": "Minor Project",
            "time": "Today",
        },
        {
            "id": 4,
            "title": "Mock Technical Interviews & Resume Review sessions open for 3rd and 4th year students.",
            "tag": "Placements",
            "time": "Yesterday",
        },
    ],
    "events": [
        {
            "id": 3,
            "title": "Minor Project Live Showcase & Jury Review",
            "date": "Dec 22, 2026",
            "location": "Main Seminar Hall",
        },
        {
            "id": 4,
            "title": "Mock Interview & Coding Sprint",
            "date": "Dec 27, 2026",
            "location": "Placement Cell",
        },
    ],
}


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

    return {
        "status": "ok",
        "inserted": inserted_counts,
        "totals": totals,
    }
