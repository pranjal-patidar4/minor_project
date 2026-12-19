import pytest
from fastapi.testclient import TestClient

from app.core.database import get_database
from app.core.in_memory_db import InMemoryDatabase
from app.main import app


@pytest.fixture
def fake_db() -> InMemoryDatabase:
    db = InMemoryDatabase()
    db["users"]._unique_fields.update({"email", "username_lower"})
    return db


@pytest.fixture
def client(fake_db: InMemoryDatabase, monkeypatch: pytest.MonkeyPatch):
    from app.core.config import get_settings

    async def _noop() -> None:
        return None

    # Keep existing legacy tests that expect immediate tokens from /auth/register green.
    # Dedicated OTP verification tests override `require_email_verification = True`.
    monkeypatch.setattr(get_settings(), "require_email_verification", False)
    monkeypatch.setattr("app.main.connect_to_mongo", _noop)
    monkeypatch.setattr("app.main.close_mongo_connection", _noop)
    app.dependency_overrides[get_database] = lambda: fake_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
