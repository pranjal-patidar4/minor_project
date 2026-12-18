import asyncio
import logging
from typing import Any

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
_connect_lock = asyncio.Lock()


async def _ensure_indexes(database: AsyncDatabase | InMemoryDatabase) -> None:
    users = database["users"]
    await asyncio.gather(
        users.create_index("email", unique=True),
        users.create_index("username_lower", unique=True),
        # Speed up lookups for seeded community platform collections
        database["communities"].create_index("id", unique=True),
        database["students"].create_index("id", unique=True),
        database["universities"].create_index("id", unique=True),
        database["conversations"].create_index("id", unique=True),
        database["files"].create_index("id", unique=True),
        database["upload_requests"].create_index("id", unique=True),
    )


async def connect_to_mongo() -> None:
    """Initialize a singleton MongoDB client (or in-memory store) and ensure indexes exist."""
    async with _connect_lock:
        if _mongo.database is not None:
            return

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

        # Assumption: Traditional long-running FastAPI process (single/few instances)
        # serving moderate OLTP student-community traffic against a MongoDB Atlas M0
        # 3-member replica set (~500 connection limit shared across the cluster).
        client = AsyncMongoClient(
            settings.mongodb_uri,
            # Cap at 20 per app instance so 1-2 instances stay well under M0 connection/RAM limits
            # (total potential = instances * (maxPoolSize + 2 monitoring) * 3 replica members).
            maxPoolSize=settings.mongo_max_pool_size,
            # Keep 2 pre-warmed connections to avoid 50-500ms TLS+SCRAM cold-start latency
            # without idling excessive memory on M0.
            minPoolSize=settings.mongo_min_pool_size,
            # Prune burst connections idle for >5 minutes while keeping steady pools warm.
            maxIdleTimeMS=settings.mongo_max_idle_time_ms,
            # 10s allows internet + TLS handshake to Atlas AP_SOUTH_1 without hanging indefinitely.
            connectTimeoutMS=settings.mongo_connect_timeout_ms,
            # 30s bounds short OLTP queries so stalled sockets don't tie up pool slots.
            socketTimeoutMS=settings.mongo_socket_timeout_ms,
            # Fail fast in 5s if Atlas primary is unreachable or IP allowlist blocks access.
            serverSelectionTimeoutMS=settings.mongo_server_selection_timeout_ms,
            # Fail fast in 5s if all pool slots are busy instead of queueing indefinitely.
            waitQueueTimeoutMS=settings.mongo_wait_queue_timeout_ms,
            retryWrites=True,
            retryReads=True,
        )
        try:
            await client.admin.command("ping")
            database = client[settings.mongodb_db_name]
            await _ensure_indexes(database)
            _mongo.client = client
            _mongo.database = database
            logger.info(
                "Connected to MongoDB database '%s' (maxPoolSize=%s, minPoolSize=%s).",
                settings.mongodb_db_name,
                settings.mongo_max_pool_size,
                settings.mongo_min_pool_size,
            )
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


async def get_database() -> AsyncDatabase | InMemoryDatabase:
    """FastAPI dependency that returns the active database handle, reconnecting if needed."""
    if _mongo.database is None:
        await connect_to_mongo()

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


async def get_mongo_health() -> dict[str, Any]:
    """Return live MongoDB connectivity and pool configuration metadata."""
    settings = get_settings()
    if settings.use_in_memory_db:
        return {
            "status": "ok",
            "mode": "in_memory",
            "database": settings.mongodb_db_name,
        }

    if _mongo.client is None or _mongo.database is None:
        return {
            "status": "disconnected",
            "mode": "mongodb",
            "database": settings.mongodb_db_name,
            "error": _mongo.connection_error or "Not initialized",
        }

    try:
        await _mongo.client.admin.command("ping")
        return {
            "status": "ok",
            "mode": "mongodb",
            "database": settings.mongodb_db_name,
            "pool": {
                "maxPoolSize": settings.mongo_max_pool_size,
                "minPoolSize": settings.mongo_min_pool_size,
                "maxIdleTimeMS": settings.mongo_max_idle_time_ms,
                "connectTimeoutMS": settings.mongo_connect_timeout_ms,
                "socketTimeoutMS": settings.mongo_socket_timeout_ms,
                "serverSelectionTimeoutMS": settings.mongo_server_selection_timeout_ms,
                "waitQueueTimeoutMS": settings.mongo_wait_queue_timeout_ms,
            },
        }
    except PyMongoError as exc:
        return {
            "status": "error",
            "mode": "mongodb",
            "database": settings.mongodb_db_name,
            "error": str(exc),
        }
