import logging

from fastapi import HTTPException, status
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.in_memory_db import InMemoryDatabase

logger = logging.getLogger(__name__)


class MongoDBState:
    client: AsyncMongoClient | None = None
    database: AsyncDatabase | InMemoryDatabase | None = None
    connection_error: str | None = None


_mongo = MongoDBState()


async def _ensure_indexes(database: AsyncDatabase | InMemoryDatabase) -> None:
    users = database["users"]
    await users.create_index("email", unique=True)
    await users.create_index("username_lower", unique=True)


async def connect_to_mongo() -> None:
    """Initialize the database client (or in-memory store) and ensure indexes exist."""
    settings = get_settings()
    _mongo.connection_error = None

    if settings.use_in_memory_db:
        _mongo.client = None
        _mongo.database = InMemoryDatabase()
        await _ensure_indexes(_mongo.database)
        logger.warning(
            "Using in-memory database (USE_IN_MEMORY_DB=true). Data will reset on restart."
        )
        return

    client = AsyncMongoClient(
        settings.mongodb_uri,
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
    )
    try:
        await client.admin.command("ping")
        database = client[settings.mongodb_db_name]
        await _ensure_indexes(database)
        _mongo.client = client
        _mongo.database = database
    except PyMongoError as exc:
        await client.close()
        _mongo.client = None
        _mongo.database = None
        _mongo.connection_error = str(exc)
        logger.error(
            "Could not connect to MongoDB (%s). API docs are available, "
            "but database endpoints will return 503 until MongoDB is reachable "
            "or USE_IN_MEMORY_DB=true is set in .env.",
            exc,
        )


async def close_mongo_connection() -> None:
    """Close the MongoDB client connection on application shutdown."""
    if _mongo.client is not None:
        await _mongo.client.close()
        _mongo.client = None
    _mongo.database = None
    _mongo.connection_error = None


def get_database() -> AsyncDatabase | InMemoryDatabase:
    """FastAPI dependency that returns the active database handle."""
    if _mongo.database is None:
        detail = "Database connection is not available."
        if _mongo.connection_error:
            detail = (
                "MongoDB is not reachable. Start MongoDB, update MONGODB_URI in .env, "
                "or set USE_IN_MEMORY_DB=true for local testing."
            )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=detail,
        )
    return _mongo.database
