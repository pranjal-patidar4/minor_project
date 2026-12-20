def _auth_headers(client) -> dict[str, str]:
    resp = client.post(
        "/auth/register",
        json={
            "username": "campus_tester",
            "email": "tester@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Campus Tester",
        },
    )
    assert resp.status_code == 201
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_dashboard_and_campus_endpoints(client, fake_db) -> None:
    fake_db["universities"].docs.append(
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore",
            "type": "Private Institute",
            "color": "acropolis",
            "description": "Engineering campus",
        }
    )
    fake_db["announcements"].docs.append(
        {"id": 1, "title": "Welcome", "tag": "Campus", "time": "Today"}
    )
    fake_db["events"].docs.append(
        {"id": 1, "title": "Workshop", "date": "Dec 20", "location": "Lab 1"}
    )

    dash = client.get("/dashboard")
    assert dash.status_code == 200
    assert dash.json()["stats"]["announcements"] == 1
    assert len(dash.json()["events"]) == 1

    campus = client.get("/campus")
    assert campus.status_code == 200
    assert campus.json()["universities"][0]["name"] == "Acropolis Institute"


def test_communities_join_discussion_and_reply(client, fake_db) -> None:
    fake_db["communities"].docs.append(
        {
            "id": 1,
            "name": "Coding & Development",
            "category": "Technology",
            "short": "CD",
            "description": "Developers community",
            "members": 10,
            "color": "cc-purple",
            "initials": "CD",
            "status": "Public",
            "moderator": "Alex",
            "memberEmails": [],
            "discussions": [],
            "resources": [],
            "people": [],
        }
    )
    headers = _auth_headers(client)

    joined = client.post("/communities/1/join", headers=headers)
    assert joined.status_code == 200
    assert joined.json()["status"] == "Joined"
    assert joined.json()["members"] == 11

    created = client.post(
        "/communities/1/discussions",
        headers=headers,
        json={
            "title": "FastAPI + MongoDB",
            "content": "Let's share tips!",
            "tag": "Backend",
        },
    )
    assert created.status_code == 201
    discussions = created.json()["discussions"]
    assert len(discussions) == 1
    disc_id = discussions[0]["id"]

    replied = client.post(
        f"/communities/1/discussions/{disc_id}/replies",
        headers=headers,
        json={"content": "Great idea!"},
    )
    assert replied.status_code == 201
    assert replied.json()["discussions"][0]["repliesCount"] == 1


def test_students_and_chat_endpoints(client, fake_db) -> None:
    fake_db["students"].docs.append(
        {
            "id": 1,
            "name": "Aarav Sharma",
            "initials": "AS",
            "college": "Acropolis Institute",
            "department": "Computer Science",
            "year": "3rd Year",
            "skills": ["Python", "React"],
        }
    )
    fake_db["conversations"].docs.append(
        {
            "id": 1,
            "name": "Aarav Sharma",
            "initials": "AS",
            "type": "direct",
            "status": "Student",
            "messages": [],
        }
    )

    students = client.get("/students?search=Python")
    assert students.status_code == 200
    assert len(students.json()) == 1

    sent = client.post("/chats/1/messages", json={"text": "Hello from test"})
    assert sent.status_code == 201
    assert len(sent.json()["messages"]) == 1
    assert sent.json()["messages"][0]["text"] == "Hello from test"


def test_files_announcements_admin_and_profile_settings(client, fake_db) -> None:
    headers = _auth_headers(client)

    # Regular member cannot upload files or publish announcements directly
    blocked_file = client.post(
        "/files",
        headers=headers,
        json={"title": "DBMS Notes", "subject": "Computer Science"},
    )
    assert blocked_file.status_code == 403

    blocked_ann = client.post(
        "/announcements",
        headers=headers,
        json={"title": "Semester Exams Next Month", "tag": "Exam"},
    )
    assert blocked_ann.status_code == 403

    # Regular member submits approval requests to College / Community admins
    file_req = client.post(
        "/requests",
        headers=headers,
        json={
            "requestType": "file",
            "targetType": "community",
            "targetName": "Coding & Development",
            "title": "Requested DSA Sheet",
            "subject": "Algorithms",
            "fileType": "PDF",
            "size": "1.0 MB",
            "description": "Practice problems",
        },
    )
    assert file_req.status_code == 201
    assert file_req.json()["status"] == "pending"

    ann_req = client.post(
        "/requests",
        headers=headers,
        json={
            "requestType": "announcement",
            "targetType": "college",
            "targetName": "Acropolis Institute",
            "title": "Requested Coding Meetup",
            "tag": "Club",
        },
    )
    assert ann_req.status_code == 201

    # Unauthenticated / regular members cannot enumerate all registered user emails
    anon_overview = client.get("/admin/overview")
    assert anon_overview.status_code == 200
    assert anon_overview.json()["visibleScope"] == "none"
    assert anon_overview.json()["users"] == []

    # Regular member cannot promote themselves
    user_id = client.get("/auth/me", headers=headers).json()["id"]
    self_promote = client.patch(
        f"/admin/users/{user_id}/role",
        headers=headers,
        json={"role": "admin"},
    )
    assert self_promote.status_code == 403

    # Owner Super Admin (pranjal@example.com) automatically gets admin role and sees all emails
    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "pranjal_owner",
            "email": "pranjal@example.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal",
        },
    )
    assert owner_reg.status_code == 201
    assert owner_reg.json()["user"]["role"] == "admin"
    owner_headers = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}

    owner_overview = client.get("/admin/overview", headers=owner_headers)
    assert owner_overview.status_code == 200
    assert owner_overview.json()["visibleScope"] == "all"
    assert owner_overview.json()["counts"]["users"] == 2
    assert owner_overview.json()["counts"]["pendingRequests"] == 2
    assert all("hashed_password" not in u for u in owner_overview.json()["users"])

    role_resp = client.patch(
        f"/admin/users/{user_id}/role",
        headers=owner_headers,
        json={"role": "admin"},
    )
    assert role_resp.status_code == 200
    assert role_resp.json()["role"] == "admin"

    # Admin approves file request -> published to /files
    approved = client.post(
        f"/requests/{file_req.json()['id']}/review",
        headers=headers,
        json={"action": "approve"},
    )
    assert approved.status_code == 200
    assert approved.json()["request"]["status"] == "approved"
    assert approved.json()["published"]["sourceName"] == "Coding & Development"

    # Admin rejects announcement request -> not published
    rejected = client.post(
        f"/requests/{ann_req.json()['id']}/review",
        headers=headers,
        json={"action": "reject", "reviewNote": "Duplicate"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["request"]["status"] == "rejected"

    # Admin publishes directly on behalf of a College
    created_file = client.post(
        "/files",
        headers=headers,
        json={
            "title": "DBMS Notes",
            "subject": "Computer Science",
            "fileType": "PDF",
            "size": "1.2 MB",
            "description": "Unit 1 to 5 summary",
            "sourceType": "college",
            "sourceName": "Acropolis Institute",
        },
    )
    assert created_file.status_code == 201
    assert created_file.json()["title"] == "DBMS Notes"
    assert created_file.json()["sourceName"] == "Acropolis Institute"

    files_list = client.get("/files?search=DBMS")
    assert files_list.status_code == 200
    assert len(files_list.json()) == 1

    ann = client.post(
        "/announcements",
        headers=headers,
        json={
            "title": "Semester Exams Next Month",
            "tag": "Exam",
            "sourceType": "college",
            "sourceName": "Acropolis Institute",
        },
    )
    assert ann.status_code == 201

    evt = client.post(
        "/events",
        headers=headers,
        json={
            "title": "Hackathon Kickoff",
            "date": "Jan 5, 2027",
            "location": "Auditorium",
            "sourceType": "community",
            "sourceName": "Coding & Development",
        },
    )
    assert evt.status_code == 201

    ann_page = client.get("/announcements")
    assert ann_page.status_code == 200
    assert len(ann_page.json()["announcements"]) == 1
    assert len(ann_page.json()["events"]) == 1

    # Admin can clean up legacy fake items
    fake_db["files"].docs.append({"id": 99, "title": "DBMS & OS Viva Question Bank"})
    cleaned = client.post("/admin/cleanup-fake-content", headers=headers)
    assert cleaned.status_code == 200
    assert cleaned.json()["removed"]["files"] == 1

    updated_me = client.patch(
        "/auth/me",
        headers=headers,
        json={
            "full_name": "Updated Tester",
            "college": "Acropolis Institute",
            "department": "Computer Science",
            "year": "3rd Year",
            "bio": "Building campus apps",
        },
    )
    assert updated_me.status_code == 200
    assert updated_me.json()["college"] == "Acropolis Institute"


def test_seed_presentation_demo_data_is_idempotent(client) -> None:
    first = client.post("/admin/seed-demo")
    assert first.status_code == 200
    assert first.json()["status"] == "ok"
    assert first.json()["totals"]["students"] >= 4
    assert first.json()["totals"].get("files", 0) == 0
    assert first.json()["totals"].get("announcements", 0) == 0

    second = client.post("/admin/seed-demo")
    assert second.status_code == 200
    assert second.json()["inserted"]["students"] == 0


def test_create_student_and_universities_breakdown(client, fake_db) -> None:
    fake_db["universities"].docs.append(
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore",
            "type": "Private Institute",
            "color": "acropolis",
            "description": "Engineering campus",
        }
    )

    # Anonymous student profile creation is now blocked
    anon = client.post(
        "/students",
        json={
            "name": "Ghost User",
            "college": "Acropolis Institute",
            "department": "Computer Science",
            "year": "2nd Year",
        },
    )
    assert anon.status_code == 401

    headers = _auth_headers(client)
    created = client.post(
        "/students",
        headers=headers,
        json={
            "name": "Sneha Tiwari",
            "college": "Acropolis Institute",
            "city": "Indore",
            "state": "Madhya Pradesh",
            "department": "Computer Science",
            "year": "2nd Year",
            "skills": ["Python", "MongoDB"],
        },
    )
    assert created.status_code == 201
    assert created.json()["name"] == "Sneha Tiwari"
    assert created.json()["isRegistered"] is True

    # Regular account cannot create a second student profile
    duplicate = client.post(
        "/students",
        headers=headers,
        json={
            "name": "Fake Second Profile",
            "college": "Acropolis Institute",
            "department": "IT",
            "year": "1st Year",
        },
    )
    assert duplicate.status_code == 409

    universities = client.get("/universities")
    assert universities.status_code == 200
    uni = universities.json()[0]
    assert uni["totalStudentsInDirectory"] == 1
    assert uni["registeredStudentCount"] == 1
    assert uni["studentCount"] == 1
    assert uni["totalBranches"] >= 4
    assert uni["yearCounts"]["2nd Year"] == 1
    cs_dept = next(d for d in uni["departments"] if d["name"] == "Computer Science")
    assert cs_dept["studentCount"] == 1
    assert cs_dept["students"][0]["name"] == "Sneha Tiwari"
    assert cs_dept["students"][0]["isRegistered"] is True

    # Legacy unregistered profile stays visible in directory, but is NOT counted in registered student count
    fake_db["students"].docs.append(
        {
            "id": 999,
            "name": "Legacy Demo Student",
            "initials": "LD",
            "college": "Acropolis Institute",
            "department": "Computer Science",
            "year": "3rd Year",
            "skills": ["Java"],
        }
    )
    campus_data = client.get("/campus").json()
    acropolis_campus = next(u for u in campus_data["universities"] if u["id"] == 1)
    assert acropolis_campus["studentCount"] == 1
    assert acropolis_campus["registeredStudentCount"] == 1

    uni_after = client.get("/universities").json()[0]
    assert uni_after["registeredStudentCount"] == 1
    assert uni_after["studentCount"] == 1
    assert uni_after["totalStudentsInDirectory"] == 2


def test_post_registration_school_student_auto_creates_profile_and_campus(client, fake_db) -> None:
    reg = client.post(
        "/auth/register",
        json={
            "username": "rohan_school",
            "email": "rohan.school@example.com",
            "password": "StrongPass123!",
            "full_name": "Rohan Verma",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["profileCompleted"] is False
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    updated = client.patch(
        "/auth/me",
        headers=headers,
        json={
            "institutionType": "school",
            "college": "Delhi Public School Indore",
            "city": "Indore",
            "state": "Madhya Pradesh",
            "department": "Science (PCM)",
            "year": "Class 12",
            "skills": ["Physics", "Robotics"],
        },
    )
    assert updated.status_code == 200
    user_data = updated.json()
    assert user_data["profileCompleted"] is True
    assert user_data["institutionType"] == "school"
    assert user_data["city"] == "Indore"
    assert user_data["state"] == "Madhya Pradesh"

    # Must NOT auto-create an official campus document in db["universities"]
    assert all(u["name"] != "Delhi Public School Indore" for u in fake_db["universities"].docs)

    # School student is automatically grouped under "Other Schools"
    universities = client.get("/universities").json()
    other_schools = next(u for u in universities if u["name"] == "Other Schools")
    assert other_schools["isOtherHub"] is True
    assert other_schools["type"] == "School"
    assert other_schools["filterCategory"] == "School"
    assert other_schools["registeredStudentCount"] == 1
    assert other_schools["studentCount"] == 1
    assert other_schools["campusNames"] == ["Delhi Public School Indore"]
    assert other_schools["departments"][0]["name"] == "Science (PCM)"
    assert other_schools["departments"][0]["students"][0]["name"] == "Rohan Verma"
    assert other_schools["departments"][0]["students"][0]["college"] == "Delhi Public School Indore"
    assert other_schools["departments"][0]["students"][0]["isRegistered"] is True
    assert other_schools["yearCounts"]["Class 12"] == 1

    # Unlisted college student goes under "Other Universities"
    college_reg = client.post(
        "/auth/register",
        json={
            "username": "neha_college",
            "email": "neha.college@example.com",
            "password": "StrongPass123!",
            "full_name": "Neha Joshi",
        },
    )
    college_headers = {"Authorization": f"Bearer {college_reg.json()['access_token']}"}
    client.patch(
        "/auth/me",
        headers=college_headers,
        json={
            "institutionType": "college",
            "college": "SGSITS Indore",
            "city": "Indore",
            "state": "Madhya Pradesh",
            "department": "Mechanical",
            "year": "2nd Year",
        },
    )
    assert all(u["name"] != "SGSITS Indore" for u in fake_db["universities"].docs)

    uni_after = client.get("/universities").json()
    other_unis = next(u for u in uni_after if u["name"] == "Other Universities")
    assert other_unis["registeredStudentCount"] == 1
    assert other_unis["departments"][0]["students"][0]["name"] == "Neha Joshi"
    assert other_unis["departments"][0]["students"][0]["college"] == "SGSITS Indore"

    # Also shown in /campus with real registered student counts
    campus_unis = client.get("/campus").json()["universities"]
    assert next(u for u in campus_unis if u["name"] == "Other Schools")["studentCount"] == 1
    assert next(u for u in campus_unis if u["name"] == "Other Universities")["studentCount"] == 1

    # Once an official campus is approved/added, the student automatically moves out of Other Schools
    fake_db["universities"].docs.append(
        {
            "id": 10,
            "name": "Delhi Public School Indore",
            "short": "DPSI",
            "location": "Indore, Madhya Pradesh",
            "type": "School",
            "color": "iit",
            "filterCategory": "School",
            "description": "Official approved school campus",
        }
    )
    uni_approved = client.get("/universities").json()
    dps = next(u for u in uni_approved if u["name"] == "Delhi Public School Indore")
    assert dps["registeredStudentCount"] == 1
    other_schools_after = next(u for u in uni_approved if u["name"] == "Other Schools")
    assert other_schools_after["registeredStudentCount"] == 0

    # Also searchable in Chat directory by campus/city/name
    chat_users = client.get("/chats/users?search=Indore").json()
    assert any(u["email"] == "rohan.school@example.com" for u in chat_users)


def test_working_professional_routes_to_professionals_hub_only(client, fake_db) -> None:
    fake_db["universities"].docs.append(
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore",
            "type": "Private Institute",
            "color": "acropolis",
            "description": "Engineering campus",
        }
    )

    pro_reg = client.post(
        "/auth/register",
        json={
            "username": "amit_dev",
            "email": "amit.dev@company.com",
            "password": "StrongPass123!",
            "full_name": "Amit Sharma",
        },
    )
    assert pro_reg.status_code == 201
    pro_headers = {"Authorization": f"Bearer {pro_reg.json()['access_token']}"}

    saved = client.patch(
        "/auth/me",
        headers=pro_headers,
        json={
            "institutionType": "professional",
            "college": "TCS Indore",
            "city": "Indore",
            "state": "Madhya Pradesh",
            "department": "Software Engineer",
            "year": "2–5 yrs",
            "skills": ["Python", "Cloud"],
        },
    )
    assert saved.status_code == 200
    assert saved.json()["institutionType"] == "professional"
    assert saved.json()["profileCompleted"] is True

    # Must NOT auto-create a campus doc in db["universities"]
    assert all(u["name"] != "TCS Indore" for u in fake_db["universities"].docs)

    universities = client.get("/universities").json()
    pros = next(u for u in universities if u["name"] == "Professionals & Alumni")
    assert pros["isOtherHub"] is True
    assert pros["type"] == "Professionals"
    assert pros["filterCategory"] == "Professionals"
    assert pros["registeredStudentCount"] == 1
    assert pros["campusNames"] == ["TCS Indore"]
    assert pros["yearCounts"]["2–5 yrs"] == 1

    # Must NOT appear in Other Universities or Other Schools
    other_unis = next(u for u in universities if u["name"] == "Other Universities")
    other_schools = next(u for u in universities if u["name"] == "Other Schools")
    assert other_unis["registeredStudentCount"] == 0
    assert other_schools["registeredStudentCount"] == 0

    # Also searchable in Chat directory
    assert any(
        u["email"] == "amit.dev@company.com"
        for u in client.get("/chats/users?search=TCS").json()
    )


def test_two_user_direct_chat_flow(client) -> None:
    user1 = client.post(
        "/auth/register",
        json={
            "username": "aarav_chat",
            "email": "aarav.chat@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Aarav Chat",
        },
    )
    user2 = client.post(
        "/auth/register",
        json={
            "username": "priya_chat",
            "email": "priya.chat@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Priya Chat",
        },
    )
    h1 = {"Authorization": f"Bearer {user1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {user2.json()['access_token']}"}

    found = client.get("/chats/users?search=priya", headers=h1)
    assert found.status_code == 200
    assert len(found.json()) == 1
    assert found.json()[0]["email"] == "priya.chat@campus.edu"

    conv = client.post(
        "/chats",
        headers=h1,
        json={"name": "Priya Chat", "type": "direct", "participantEmail": "priya.chat@campus.edu"},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    msg1 = client.post(f"/chats/{conv_id}/messages", headers=h1, json={"text": "Hi Priya!"})
    assert msg1.status_code == 201
    assert msg1.json()["messages"][0]["sent"] is True

    priya_list = client.get("/chats", headers=h2)
    assert priya_list.status_code == 200
    shared = next(c for c in priya_list.json() if c["id"] == conv_id)
    assert shared["name"] == "Aarav Chat"
    assert shared["messages"][0]["sent"] is False
    assert shared["messages"][0]["sender"] == "Aarav Chat"


def test_private_group_creation_and_add_members(client) -> None:
    u1 = client.post(
        "/auth/register",
        json={"username": "g_user1", "email": "g1@campus.edu", "password": "StrongPass123!", "full_name": "G One"},
    )
    u2 = client.post(
        "/auth/register",
        json={"username": "g_user2", "email": "g2@campus.edu", "password": "StrongPass123!", "full_name": "G Two"},
    )
    u3 = client.post(
        "/auth/register",
        json={"username": "g_user3", "email": "g3@campus.edu", "password": "StrongPass123!", "full_name": "G Three"},
    )
    h1 = {"Authorization": f"Bearer {u1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {u2.json()['access_token']}"}
    h3 = {"Authorization": f"Bearer {u3.json()['access_token']}"}

    grp = client.post(
        "/chats",
        headers=h1,
        json={"name": "Mini Project Squad", "type": "groups", "participantEmails": ["g2@campus.edu"]},
    )
    assert grp.status_code == 201
    grp_id = grp.json()["id"]
    assert grp.json()["status"] == "2 members"

    assert any(c["id"] == grp_id for c in client.get("/chats", headers=h2).json())
    assert not any(c["id"] == grp_id for c in client.get("/chats", headers=h3).json())

    added = client.post(
        f"/chats/{grp_id}/members",
        headers=h1,
        json={"participantEmails": ["g3@campus.edu"]},
    )
    assert added.status_code == 200
    assert added.json()["status"] == "3 members"
    assert any(c["id"] == grp_id for c in client.get("/chats", headers=h3).json())

    # Regular member cannot remove another member
    blocked_rm = client.post(
        f"/chats/{grp_id}/members/remove",
        headers=h2,
        json={"participantEmail": "g3@campus.edu"},
    )
    assert blocked_rm.status_code == 403

    # Group creator (admin) can remove a member
    removed = client.post(
        f"/chats/{grp_id}/members/remove",
        headers=h1,
        json={"participantEmail": "g3@campus.edu"},
    )
    assert removed.status_code == 200
    assert removed.json()["status"] == "2 members"
    assert not any(c["id"] == grp_id for c in client.get("/chats", headers=h3).json())

    # A member can leave the group themselves
    left = client.post(
        f"/chats/{grp_id}/members/remove",
        headers=h2,
        json={"participantEmail": "g2@campus.edu"},
    )
    assert left.status_code == 200
    assert left.json()["status"] == "1 member"
    assert not any(c["id"] == grp_id for c in client.get("/chats", headers=h2).json())


def test_dashboard_matches_communities_chats_files_and_announcements(client, fake_db) -> None:
    headers = _auth_headers(client)
    other = client.post(
        "/auth/register",
        json={
            "username": "other_user",
            "email": "other@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Other User",
        },
    )
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}

    # 2 default-joined (empty memberEmails), 1 user-joined, 1 joined only by other user
    fake_db["communities"].docs.extend(
        [
            {"id": 1, "name": "C1", "category": "Tech", "short": "C1", "description": "d1", "members": 5, "color": "c", "initials": "C1", "status": "Joined", "moderator": "M", "memberEmails": [], "discussions": [], "resources": [{"name": "R1"}], "people": []},
            {"id": 2, "name": "C2", "category": "Tech", "short": "C2", "description": "d2", "members": 5, "color": "c", "initials": "C2", "status": "Joined", "moderator": "M", "memberEmails": [], "discussions": [], "resources": [], "people": []},
            {"id": 3, "name": "C3", "category": "Tech", "short": "C3", "description": "d3", "members": 5, "color": "c", "initials": "C3", "status": "Joined", "moderator": "M", "memberEmails": ["tester@campus.edu"], "discussions": [], "resources": [], "people": []},
            {"id": 4, "name": "C4", "category": "Tech", "short": "C4", "description": "d4", "members": 5, "color": "c", "initials": "C4", "status": "Joined", "moderator": "M", "memberEmails": ["other@campus.edu"], "discussions": [], "resources": [], "people": []},
        ]
    )

    # Private chat between other_user and third user should not count for tester
    private_conv = client.post(
        "/chats",
        headers=other_headers,
        json={"name": "Private", "type": "groups", "participantEmails": ["other@campus.edu"]},
    )
    client.post(f"/chats/{private_conv.json()['id']}/messages", headers=other_headers, json={"text": "Secret"})

    # Visible chat for tester
    tester_conv = client.post(
        "/chats",
        headers=headers,
        json={"name": "Tester Group", "type": "groups", "participantEmails": ["tester@campus.edu"]},
    )
    client.post(f"/chats/{tester_conv.json()['id']}/messages", headers=headers, json={"text": "Hello 1"})
    client.post(f"/chats/{tester_conv.json()['id']}/messages", headers=headers, json={"text": "Hello 2"})

    # Promote tester to admin so they can publish notes & announcements
    fake_db["users"].docs[0]["role"] = "admin"

    # Files, students & announcements
    client.post(
        "/students",
        headers=headers,
        json={"name": "Riya", "college": "Acropolis Institute", "department": "CS", "year": "2nd Year", "skills": ["Python"]},
    )
    assert client.post(
        "/files",
        headers=headers,
        json={"title": "Notes 1", "subject": "CS", "fileType": "PDF", "size": "1 MB", "description": "d"},
    ).status_code == 201
    assert client.post("/announcements", headers=headers, json={"title": "First", "tag": "Notice"}).status_code == 201
    assert client.post("/announcements", headers=headers, json={"title": "Second", "tag": "Notice"}).status_code == 201

    dash = client.get("/dashboard", headers=headers).json()
    comms = client.get("/communities", headers=headers).json()
    chats = client.get("/chats", headers=headers).json()
    files = client.get("/files").json()
    anns = client.get("/announcements").json()

    expected_joined = sum(1 for c in comms if c["status"] == "Joined")
    expected_messages = sum(len(c["messages"]) for c in chats)

    assert expected_joined == 3
    assert dash["stats"]["communities"] == expected_joined
    assert dash["stats"]["totalCommunities"] == len(comms)
    assert dash["stats"]["messages"] == expected_messages == 2
    assert dash["stats"]["sharedFiles"] == len(files) == 1
    assert dash["stats"]["students"] == 1
    assert dash["stats"]["announcements"] == len(anns["announcements"]) == 2
    assert [a["title"] for a in dash["announcements"]] == [a["title"] for a in anns["announcements"]]


def test_scoped_college_and_community_admin_permissions(client) -> None:
    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "pranjal_admin",
            "email": "pranjal@exmaple.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal Owner",
        },
    )
    assert owner_reg.status_code == 201
    assert owner_reg.json()["user"]["role"] == "admin"
    owner_headers = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}

    reg = client.post(
        "/auth/register",
        json={
            "username": "scoped_admin",
            "email": "scoped@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Scoped Admin",
        },
    )
    user_id = reg.json()["user"]["id"]
    scoped_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    student_reg = client.post(
        "/auth/register",
        json={
            "username": "regular_stu",
            "email": "stu@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Regular Student",
        },
    )
    stu_headers = {"Authorization": f"Bearer {student_reg.json()['access_token']}"}

    # Regular member cannot assign scopes
    assert (
        client.patch(
            f"/admin/users/{user_id}/scopes",
            headers=scoped_headers,
            json={"adminColleges": ["Acropolis Institute"], "adminCommunities": []},
        ).status_code
        == 403
    )

    # Super Admin assigns scoped_admin via WhatsApp-style /admins/manage
    add_college = client.post(
        "/admins/manage",
        headers=owner_headers,
        json={
            "targetType": "college",
            "targetName": "Acropolis Institute",
            "userEmail": "scoped@campus.edu",
            "action": "add",
        },
    )
    assert add_college.status_code == 200
    assert add_college.json()["adminColleges"] == ["Acropolis Institute"]

    add_comm = client.post(
        "/admins/manage",
        headers=owner_headers,
        json={
            "targetType": "community",
            "targetName": "Coding & Development",
            "userEmail": "scoped@campus.edu",
            "action": "add",
        },
    )
    assert add_comm.status_code == 200
    assert add_comm.json()["adminCommunities"] == ["Coding & Development"]

    # Super Admin cannot be removed
    assert (
        client.post(
            "/admins/manage",
            headers=owner_headers,
            json={
                "targetType": "community",
                "targetName": "Coding & Development",
                "userEmail": "pranjal@exmaple.com",
                "action": "remove",
            },
        ).status_code
        == 400
    )

    # Can publish directly to assigned college & community
    assert (
        client.post(
            "/announcements",
            headers=scoped_headers,
            json={
                "title": "Acropolis Exam Notice",
                "tag": "Exam",
                "sourceType": "college",
                "sourceName": "Acropolis Institute",
            },
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/files",
            headers=scoped_headers,
            json={
                "title": "Coding Notes",
                "subject": "DSA",
                "sourceType": "community",
                "sourceName": "Coding & Development",
            },
        ).status_code
        == 201
    )

    # Cannot publish to unassigned community
    assert (
        client.post(
            "/files",
            headers=scoped_headers,
            json={
                "title": "Unauthorized Notes",
                "subject": "ML",
                "sourceType": "community",
                "sourceName": "Data Science Hub",
            },
        ).status_code
        == 403
    )

    # Scoped admin can promote another student in their assigned community, blocked in unassigned
    assert (
        client.post(
            "/admins/manage",
            headers=scoped_headers,
            json={
                "targetType": "community",
                "targetName": "Coding & Development",
                "userEmail": "stu@campus.edu",
                "action": "add",
            },
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/admins/manage",
            headers=scoped_headers,
            json={
                "targetType": "community",
                "targetName": "Data Science Hub",
                "userEmail": "stu@campus.edu",
                "action": "add",
            },
        ).status_code
        == 403
    )

    # Remove stu from Coding & Development before testing student request
    assert (
        client.post(
            "/admins/manage",
            headers=scoped_headers,
            json={
                "targetType": "community",
                "targetName": "Coding & Development",
                "userEmail": "stu@campus.edu",
                "action": "remove",
            },
        ).status_code
        == 200
    )

    # Student sends 1 request to Coding & Development and 1 to Data Science Hub
    req_ok = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "announcement",
            "targetType": "community",
            "targetName": "Coding & Development",
            "title": "Hackathon Prep Session",
            "tag": "Event",
        },
    )
    req_other = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "announcement",
            "targetType": "community",
            "targetName": "Data Science Hub",
            "title": "ML Study Group",
            "tag": "Study",
        },
    )
    assert req_ok.status_code == 201
    assert req_other.status_code == 201

    # Scoped admin sees only their target request in /requests
    visible_reqs = client.get("/requests", headers=scoped_headers).json()
    assert [r["targetName"] for r in visible_reqs] == ["Coding & Development"]

    # Scoped admin sees only registered users in their assigned college/community (not unrelated users)
    client.post(
        "/auth/register",
        json={
            "username": "other_college_stu",
            "email": "other@iit.edu",
            "password": "StrongPass123!",
            "full_name": "Other College Student",
        },
    )
    scoped_overview = client.get("/admin/overview", headers=scoped_headers).json()
    assert scoped_overview["visibleScope"] == "scoped"
    scoped_emails = {u["email"] for u in scoped_overview["users"]}
    assert "scoped@campus.edu" in scoped_emails
    assert "other@iit.edu" not in scoped_emails

    # Super Admin sees all registered emails
    owner_overview = client.get("/admin/overview", headers=owner_headers).json()
    assert owner_overview["visibleScope"] == "all"
    assert "other@iit.edu" in {u["email"] for u in owner_overview["users"]}

    # Can approve assigned community request, blocked on unassigned community request
    assert (
        client.post(
            f"/requests/{req_ok.json()['id']}/review",
            headers=scoped_headers,
            json={"action": "approve"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/requests/{req_other.json()['id']}/review",
            headers=scoped_headers,
            json={"action": "approve"},
        ).status_code
        == 403
    )


def test_join_requests_for_community_and_college_approved_by_admin(client, fake_db) -> None:
    fake_db["universities"].docs.append(
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore",
            "type": "Private Institute",
            "color": "acropolis",
            "description": "Engineering campus",
        }
    )
    fake_db["communities"].docs.append(
        {
            "id": 1,
            "name": "Coding & Development",
            "category": "Technology",
            "short": "CD",
            "description": "Developers community",
            "members": 10,
            "color": "cc-purple",
            "initials": "CD",
            "status": "Public",
            "moderator": "Alex",
            "memberEmails": [],
            "discussions": [],
            "resources": [],
            "people": [],
        }
    )

    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "owner_pranjal",
            "email": "pranjal@example.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal",
        },
    )
    owner_headers = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}
    stu_headers = _auth_headers(client)

    comm_join = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "join",
            "targetType": "community",
            "targetName": "Coding & Development",
            "title": "Join request for Coding & Development",
        },
    )
    assert comm_join.status_code == 201

    col_join = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "join",
            "targetType": "college",
            "targetName": "Acropolis Institute",
            "title": "Join request for Acropolis Institute",
        },
    )
    assert col_join.status_code == 201

    # Admin sees both join requests in /requests?request_type=join
    pending_joins = client.get("/requests?request_type=join", headers=owner_headers).json()
    assert len(pending_joins) == 2

    # Admin approves community join -> student becomes Joined
    approve_comm = client.post(
        f"/requests/{comm_join.json()['id']}/review",
        headers=owner_headers,
        json={"action": "approve"},
    )
    assert approve_comm.status_code == 200
    assert approve_comm.json()["published"]["members"] == 11
    comms = client.get("/communities", headers=stu_headers).json()
    assert comms[0]["status"] == "Joined"

    # Admin approves college join -> student becomes Joined in /universities
    approve_col = client.post(
        f"/requests/{col_join.json()['id']}/review",
        headers=owner_headers,
        json={"action": "approve"},
    )
    assert approve_col.status_code == 200
    unis = client.get("/universities", headers=stu_headers).json()
    assert unis[0]["isJoined"] is True
    assert unis[0]["memberCount"] == 1


def test_direct_file_blob_upload_download_and_chat_attachment(client) -> None:
    import base64

    admin_reg = client.post(
        "/auth/register",
        json={
            "username": "file_owner",
            "email": "pranjal@exmaple.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal",
        },
    )
    admin_headers = {"Authorization": f"Bearer {admin_reg.json()['access_token']}"}
    stu_headers = _auth_headers(client)

    raw_pdf = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n%%EOF"
    b64_payload = base64.b64encode(raw_pdf).decode("ascii")

    # 1. Direct upload returns blob metadata and /files/blob/<id> url
    up = client.post(
        "/files/upload",
        headers=admin_headers,
        json={
            "fileName": "DBMS_Notes.pdf",
            "contentType": "application/pdf",
            "dataBase64": f"data:application/pdf;base64,{b64_payload}",
        },
    )
    assert up.status_code == 201
    blob = up.json()
    assert blob["fileType"] == "PDF"
    assert blob["url"].startswith("/files/blob/")

    # 2. Inline preview and attachment download serve the exact uploaded bytes
    inline_res = client.get(blob["url"])
    assert inline_res.status_code == 200
    assert inline_res.content == raw_pdf
    assert "inline;" in inline_res.headers["content-disposition"]

    dl_res = client.get(f"{blob['url']}?download=1")
    assert dl_res.status_code == 200
    assert dl_res.content == raw_pdf
    assert 'attachment; filename="DBMS_Notes.pdf"' == dl_res.headers["content-disposition"]

    # 3. Publish study file linked to the uploaded blob, then delete cleans up blob too
    created_file = client.post(
        "/files",
        headers=admin_headers,
        json={
            "title": "DBMS Notes",
            "subject": "DBMS",
            "fileType": blob["fileType"],
            "size": blob["size"],
            "description": "Uploaded PDF",
            "url": blob["url"],
            "sourceType": "college",
            "sourceName": "Acropolis Institute",
        },
    )
    assert created_file.status_code == 201
    file_id = created_file.json()["id"]

    del_res = client.delete(f"/files/{file_id}", headers=admin_headers)
    assert del_res.status_code == 200
    assert client.get(blob["url"]).status_code == 404

    # 4. Student uploads an image and sends it as a WhatsApp-style chat attachment with no text
    img_bytes = b"\x89PNG\r\n\x1a\nfake-png-content"
    img_up = client.post(
        "/files/upload",
        headers=stu_headers,
        json={
            "fileName": "diagram.png",
            "contentType": "image/png",
            "dataBase64": base64.b64encode(img_bytes).decode("ascii"),
        },
    )
    assert img_up.status_code == 201
    img_blob = img_up.json()
    assert img_blob["fileType"] == "IMAGE"

    conv = client.post(
        "/chats",
        headers=stu_headers,
        json={"name": "Pranjal", "type": "direct", "participantEmail": "pranjal@exmaple.com"},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    sent_msg = client.post(
        f"/chats/{conv_id}/messages",
        headers=stu_headers,
        json={
            "text": "",
            "attachment": {
                "blobId": img_blob["blobId"],
                "fileName": img_blob["fileName"],
                "contentType": img_blob["contentType"],
                "fileType": img_blob["fileType"],
                "size": img_blob["size"],
                "url": img_blob["url"],
            },
        },
    )
    assert sent_msg.status_code == 201
    last_msg = sent_msg.json()["messages"][-1]
    assert last_msg["attachment"]["fileName"] == "diagram.png"
    assert client.get(img_blob["url"]).content == img_bytes


def test_all_notifications_flow_for_admin_assignment_requests_and_announcements(
    client, fake_db
) -> None:
    fake_db["communities"].docs.append(
        {
            "id": 1,
            "name": "Coding & Development",
            "category": "Technology",
            "short": "CD",
            "description": "Code",
            "members": 10,
            "color": "cc-purple",
            "initials": "CD",
            "status": "Public",
            "moderator": "Pranjal",
            "memberEmails": [],
            "discussions": [],
            "resources": [],
            "people": [],
        }
    )

    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "pranjal_notif",
            "email": "pranjal@exmaple.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal",
        },
    )
    nikhil_reg = client.post(
        "/auth/register",
        json={
            "username": "nikhil_notif",
            "email": "nikhil@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Nikhil",
        },
    )
    student_reg = client.post(
        "/auth/register",
        json={
            "username": "riya_notif",
            "email": "riya@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Riya",
        },
    )
    owner_headers = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}
    nikhil_headers = {"Authorization": f"Bearer {nikhil_reg.json()['access_token']}"}
    student_headers = {"Authorization": f"Bearer {student_reg.json()['access_token']}"}

    # 1. Owner makes Nikhil admin of Coding & Development -> Nikhil gets unread admin notification
    make_admin = client.post(
        "/admins/manage",
        headers=owner_headers,
        json={
            "targetType": "community",
            "targetName": "Coding & Development",
            "userEmail": "nikhil@campus.edu",
            "action": "add",
        },
    )
    assert make_admin.status_code == 200

    nikhil_notifs = client.get("/notifications", headers=nikhil_headers).json()
    assert len(nikhil_notifs) == 1
    assert nikhil_notifs[0]["category"] == "admin"
    assert "Coding & Development" in nikhil_notifs[0]["title"]
    assert nikhil_notifs[0]["read"] is False

    summary = client.get("/notifications/summary", headers=nikhil_headers).json()
    assert summary["unreadNotifications"] == 1
    assert summary["totalBadge"] == 1

    # 2. Student submits join request -> Nikhil gets incoming request notification & badge count
    join_req = client.post(
        "/requests",
        headers=student_headers,
        json={
            "requestType": "join",
            "targetType": "community",
            "targetName": "Coding & Development",
            "title": "Join request for Coding & Development",
        },
    )
    assert join_req.status_code == 201
    nikhil_summary_after = client.get("/notifications/summary", headers=nikhil_headers).json()
    assert nikhil_summary_after["pendingActionRequests"] == 1
    assert nikhil_summary_after["totalBadge"] == 2

    # 3. Nikhil approves join request -> Riya gets approval notification
    approve = client.post(
        f"/requests/{join_req.json()['id']}/review",
        headers=nikhil_headers,
        json={"action": "approve"},
    )
    assert approve.status_code == 200

    riya_notifs = client.get("/notifications", headers=student_headers).json()
    assert any(n["category"] == "request" and "Approved" in n["title"] for n in riya_notifs)

    # 4. Nikhil posts announcement in Coding & Development -> joined member Riya gets notified
    ann = client.post(
        "/announcements",
        headers=nikhil_headers,
        json={
            "title": "Coding Meetup Tomorrow",
            "tag": "Event",
            "sourceType": "community",
            "sourceName": "Coding & Development",
        },
    )
    assert ann.status_code == 201
    riya_notifs_after = client.get("/notifications", headers=student_headers).json()
    assert any(n["category"] == "announcement" for n in riya_notifs_after)

    # 5. Mark single and all notifications read clears unread badge
    first_id = nikhil_notifs[0]["id"]
    assert client.post(f"/notifications/{first_id}/read", headers=nikhil_headers).status_code == 200
    assert client.post("/notifications/read-all", headers=nikhil_headers).status_code == 200
    cleared = client.get("/notifications/summary", headers=nikhil_headers).json()
    assert cleared["unreadNotifications"] == 0


def test_create_community_and_university_requests_to_global_admin_and_unique_names(
    client, fake_db
) -> None:
    fake_db["universities"].docs.append(
        {
            "id": 1,
            "name": "Acropolis Institute",
            "short": "AI",
            "location": "Indore, MP",
            "type": "Private Institute",
            "color": "acropolis",
            "filterCategory": "Technology",
            "studentCount": 0,
            "description": "Campus",
            "memberEmails": [],
        }
    )

    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "pranjal_org",
            "email": "pranjal@example.com",
            "password": "StrongPass123!",
            "full_name": "Pranjal",
        },
    )
    stu_reg = client.post(
        "/auth/register",
        json={
            "username": "amit_org",
            "email": "amit@campus.edu",
            "password": "StrongPass123!",
            "full_name": "Amit",
        },
    )
    owner_headers = {"Authorization": f"Bearer {owner_reg.json()['access_token']}"}
    stu_headers = {"Authorization": f"Bearer {stu_reg.json()['access_token']}"}

    # 1. Duplicate name matching existing university (even case-insensitive) is blocked for community request
    dup_req = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "create_community",
            "targetType": "community",
            "targetName": "  acropolis   institute ",
            "title": "Acropolis Institute",
            "category": "Technology",
        },
    )
    assert dup_req.status_code == 409

    # 2. Valid create_community and create_university requests go to Global Admin
    comm_req = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "create_community",
            "targetType": "community",
            "targetName": "Robotics Club",
            "title": "Robotics Club",
            "category": "Technology",
            "short": "RC",
            "description": "Build robots together",
        },
    )
    assert comm_req.status_code == 201

    uni_req = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "create_university",
            "targetType": "college",
            "targetName": "SGSITS Indore",
            "title": "SGSITS Indore",
            "short": "SGSITS",
            "location": "Indore, MP",
            "orgType": "Autonomous College",
            "filterCategory": "Technology",
        },
    )
    assert uni_req.status_code == 201

    # Pending name cannot be requested twice either
    dup_pending = client.post(
        "/requests",
        headers=stu_headers,
        json={
            "requestType": "create_university",
            "targetType": "college",
            "targetName": "robotics club",
            "title": "robotics club",
            "location": "Indore",
        },
    )
    assert dup_pending.status_code == 409

    # Non-global user cannot approve creation requests or create directly
    assert (
        client.post(
            "/communities",
            headers=stu_headers,
            json={"name": "Bypass Club", "category": "Technology"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/requests/{comm_req.json()['id']}/review",
            headers=stu_headers,
            json={"action": "approve"},
        ).status_code
        == 403
    )

    # Global Admin sees notifications and approves both
    owner_notifs = client.get("/notifications", headers=owner_headers).json()
    assert any("Robotics Club" in n["title"] for n in owner_notifs)
    assert any("SGSITS Indore" in n["title"] for n in owner_notifs)

    app_comm = client.post(
        f"/requests/{comm_req.json()['id']}/review",
        headers=owner_headers,
        json={"action": "approve"},
    )
    assert app_comm.status_code == 200
    assert app_comm.json()["published"]["name"] == "Robotics Club"

    app_uni = client.post(
        f"/requests/{uni_req.json()['id']}/review",
        headers=owner_headers,
        json={"action": "approve"},
    )
    assert app_uni.status_code == 200
    assert app_uni.json()["published"]["name"] == "SGSITS Indore"

    # Requester automatically became Joined + Admin of both created orgs and received notifications
    stu_me = client.get("/auth/me", headers=stu_headers).json()
    assert "Robotics Club" in stu_me["adminCommunities"]
    assert "SGSITS Indore" in stu_me["adminColleges"]

    # Direct creation by Global Admin also enforces unique names
    direct_uni = client.post(
        "/universities",
        headers=owner_headers,
        json={"name": "IIT Indore", "location": "Indore, MP", "type": "Institute"},
    )
    assert direct_uni.status_code == 201
    assert (
        client.post(
            "/communities",
            headers=owner_headers,
            json={"name": "iit indore", "category": "Technology"},
        ).status_code
        == 409
    )


def test_super_admin_can_delete_user_account_and_cleanup_links(client, fake_db) -> None:
    # Seed primary Super Admin and a regular student member
    owner_reg = client.post(
        "/auth/register",
        json={
            "username": "owner_del",
            "email": "pranjal@example.com",
            "password": "OwnerPass123!",
            "full_name": "Pranjal",
        },
    ).json()
    owner_headers = {"Authorization": f"Bearer {owner_reg['access_token']}"}
    owner_id = owner_reg["user"]["id"]

    stu_reg = client.post(
        "/auth/register",
        json={
            "username": "temp_student",
            "email": "temp.student@gmail.com",
            "password": "StudentPass123!",
            "full_name": "Temp Student",
        },
    ).json()
    stu_headers = {"Authorization": f"Bearer {stu_reg['access_token']}"}
    stu_id = stu_reg["user"]["id"]

    # Give student a profile, notification, and campus/community memberships
    client.patch(
        "/auth/me",
        headers=stu_headers,
        json={
            "full_name": "Temp Student",
            "college": "Acropolis Institute",
            "department": "CSE",
        },
    )
    fake_db["universities"].docs.append(
        {"id": 901, "name": "Acropolis Institute", "memberEmails": ["temp.student@gmail.com", "keep@example.com"]}
    )
    fake_db["communities"].docs.append(
        {"id": 902, "name": "AI Club", "memberEmails": ["TEMP.STUDENT@GMAIL.COM", "keep@example.com"]}
    )
    fake_db["notifications"].docs.append(
        {"id": 903, "recipientEmail": "temp.student@gmail.com", "title": "Welcome"}
    )

    # Regular member cannot delete accounts
    assert (
        client.delete(f"/admin/users/{stu_id}", headers=stu_headers).status_code == 403
    )

    # Super Admin cannot delete self (primary owner)
    assert (
        client.delete(f"/admin/users/{owner_id}", headers=owner_headers).status_code
        == 400
    )

    # Super Admin deletes the regular student account cleanly
    deleted = client.delete(f"/admin/users/{stu_id}", headers=owner_headers)
    assert deleted.status_code == 200
    assert deleted.json() == {
        "status": "deleted",
        "id": stu_id,
        "email": "temp.student@gmail.com",
    }

    # Deleted user can no longer log in and linked data is cleaned up
    assert (
        client.post(
            "/auth/login",
            json={"email": "temp.student@gmail.com", "password": "StudentPass123!"},
        ).status_code
        == 401
    )
    assert all(s.get("email") != "temp.student@gmail.com" for s in fake_db["students"].docs)
    assert all(
        n.get("recipientEmail") != "temp.student@gmail.com"
        for n in fake_db["notifications"].docs
    )
    uni = next(u for u in fake_db["universities"].docs if u["id"] == 901)
    assert uni["memberEmails"] == ["keep@example.com"]
    comm = next(c for c in fake_db["communities"].docs if c["id"] == 902)
    assert comm["memberEmails"] == ["keep@example.com"]
