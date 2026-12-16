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


def test_ai_endpoint_handles_missing_key_gracefully(client) -> None:
    resp = client.post("/ai/explain", json={"topic": "Binary Search"})
    assert resp.status_code == 200
    body = resp.json()
    assert "ok" in body


def test_files_announcements_admin_and_profile_settings(client) -> None:
    headers = _auth_headers(client)

    created_file = client.post(
        "/files",
        headers=headers,
        json={
            "title": "DBMS Notes",
            "subject": "Computer Science",
            "fileType": "PDF",
            "size": "1.2 MB",
            "description": "Unit 1 to 5 summary",
        },
    )
    assert created_file.status_code == 201
    assert created_file.json()["title"] == "DBMS Notes"

    files_list = client.get("/files?search=DBMS")
    assert files_list.status_code == 200
    assert len(files_list.json()) == 1

    ann = client.post(
        "/announcements",
        headers=headers,
        json={"title": "Semester Exams Next Month", "tag": "Exam"},
    )
    assert ann.status_code == 201

    evt = client.post(
        "/events",
        headers=headers,
        json={"title": "Hackathon Kickoff", "date": "Jan 5, 2027", "location": "Auditorium"},
    )
    assert evt.status_code == 201

    ann_page = client.get("/announcements")
    assert ann_page.status_code == 200
    assert len(ann_page.json()["announcements"]) == 1
    assert len(ann_page.json()["events"]) == 1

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

    overview = client.get("/admin/overview")
    assert overview.status_code == 200
    assert overview.json()["counts"]["users"] == 1
    assert overview.json()["counts"]["files"] == 1
    assert "hashed_password" not in overview.json()["users"][0]

    user_id = overview.json()["users"][0]["id"]
    role_resp = client.patch(
        f"/admin/users/{user_id}/role",
        headers=headers,
        json={"role": "admin"},
    )
    assert role_resp.status_code == 200
    assert role_resp.json()["role"] == "admin"


def test_seed_presentation_demo_data_is_idempotent(client) -> None:
    first = client.post("/admin/seed-demo")
    assert first.status_code == 200
    assert first.json()["status"] == "ok"
    assert first.json()["totals"]["students"] >= 4

    second = client.post("/admin/seed-demo")
    assert second.status_code == 200
    assert second.json()["inserted"]["students"] == 0
