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
    async def _noop() -> None:
        return None

    monkeypatch.setattr("app.main.connect_to_mongo", _noop)
    monkeypatch.setattr("app.main.close_mongo_connection", _noop)
    app.dependency_overrides[get_database] = lambda: fake_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
