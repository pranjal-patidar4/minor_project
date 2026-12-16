from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Community Platform API"
    app_version: str = "0.1.0"
    debug: bool = True

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "commu_platform"
    use_in_memory_db: bool = False

    # MongoDB connection pool and timeout defaults calibrated for a traditional
    # long-running FastAPI server talking to a MongoDB Atlas M0 3-node replica set.
    mongo_max_pool_size: int = 20
    mongo_min_pool_size: int = 2
    mongo_max_idle_time_ms: int = 300_000
    mongo_connect_timeout_ms: int = 10_000
    mongo_socket_timeout_ms: int = 30_000
    mongo_server_selection_timeout_ms: int = 5_000
    mongo_wait_queue_timeout_ms: int = 5_000

    jwt_secret_key: str = "change-this-to-a-long-random-secret-key-in-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    cors_origins: str = (
        "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173,"
        "https://pranjal-patidar4.github.io"
    )

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]
        return origins or ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
