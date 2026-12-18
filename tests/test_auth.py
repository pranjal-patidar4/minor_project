from datetime import timedelta

from app.core.security import create_access_token


def _register_user(
    client,
    *,
    username: str = "alex_dev",
    email: str = "alex@example.com",
    password: str = "StrongPass123!",
    full_name: str | None = "Alex Rivera",
):
    payload = {
        "username": username,
        "email": email,
        "password": password,
        "full_name": full_name,
    }
    return client.post("/auth/register", json=payload)


def test_health_check(client) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_register_success(client) -> None:
    response = _register_user(client, email="Alex@Example.com")
    assert response.status_code == 201

    data = response.json()
    assert data["token_type"] == "bearer"
    assert isinstance(data["access_token"], str) and len(data["access_token"]) > 0
    assert data["expires_in"] > 0

    user = data["user"]
    assert user["username"] == "alex_dev"
    assert user["email"] == "alex@example.com"
    assert user["full_name"] == "Alex Rivera"
    assert user["role"] == "member"
    assert user["is_active"] is True
    assert "id" in user
    assert "hashed_password" not in user


def test_register_duplicate_email_returns_409(client) -> None:
    first = _register_user(client, username="user_one", email="dup@example.com")
    assert first.status_code == 201

    second = _register_user(client, username="user_two", email="DUP@example.com")
    assert second.status_code == 409
    assert "email" in second.json()["detail"].lower()


def test_register_duplicate_username_case_insensitive_returns_409(client) -> None:
    first = _register_user(client, username="AlexDev", email="one@example.com")
    assert first.status_code == 201

    second = _register_user(client, username="alexdev", email="two@example.com")
    assert second.status_code == 409
    assert "username" in second.json()["detail"].lower()


def test_register_invalid_username_or_short_password(client) -> None:
    bad_username = _register_user(client, username="bad name!")
    assert bad_username.status_code == 422

    short_pw = _register_user(client, password="123")
    assert short_pw.status_code == 422


def test_login_success(client) -> None:
    reg = _register_user(client)
    assert reg.status_code == 201

    login = client.post(
        "/auth/login",
        json={"email": "ALEX@example.com", "password": "StrongPass123!"},
    )
    assert login.status_code == 200
    data = login.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "alex@example.com"


def test_login_invalid_credentials_returns_401(client) -> None:
    _register_user(client)

    wrong_pw = client.post(
        "/auth/login",
        json={"email": "alex@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401

    unknown_email = client.post(
        "/auth/login",
        json={"email": "missing@example.com", "password": "StrongPass123!"},
    )
    assert unknown_email.status_code == 401


def test_me_returns_current_user(client) -> None:
    reg = _register_user(client)
    token = reg.json()["access_token"]
    registered_user = reg.json()["user"]

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json() == registered_user


def test_me_requires_valid_bearer_token(client) -> None:
    missing = client.get("/auth/me")
    assert missing.status_code == 401

    invalid = client.get("/auth/me", headers={"Authorization": "Bearer not-a-jwt"})
    assert invalid.status_code == 401

    expired_token = create_access_token(
        subject="507f1f77bcf86cd799439011",
        role="member",
        expires_delta=timedelta(seconds=-10),
    )
    expired = client.get(
        "/auth/me", headers={"Authorization": f"Bearer {expired_token}"}
    )
    assert expired.status_code == 401


def test_inactive_user_cannot_login_or_use_me(client, fake_db) -> None:
    reg = _register_user(client)
    token = reg.json()["access_token"]
    fake_db["users"].docs[0]["is_active"] = False

    login = client.post(
        "/auth/login",
        json={"email": "alex@example.com", "password": "StrongPass123!"},
    )
    assert login.status_code == 403

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 403


def test_openapi_schema_exposes_auth_endpoints(client) -> None:
    schema_resp = client.get("/openapi.json")
    assert schema_resp.status_code == 200
    paths = schema_resp.json()["paths"]
    assert "/auth/register" in paths
    assert "/auth/login" in paths
    assert "/auth/me" in paths

    docs_resp = client.get("/docs")
    assert docs_resp.status_code == 200


def test_seed_demo_enables_demo_student_login(client) -> None:
    seed_resp = client.post("/admin/seed-demo")
    assert seed_resp.status_code == 200

    login = client.post(
        "/auth/login",
        json={"email": "aarav@campus.edu", "password": "Student@123"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == "aarav@campus.edu"

