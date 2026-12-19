from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Campus Hub API"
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

    # Email OTP verification (for new registrations only; existing accounts are unaffected)
    require_email_verification: bool = True
    otp_expire_minutes: int = 10
    otp_resend_cooldown_seconds: int = 30
    otp_max_attempts: int = 5

    # Option 1: Brevo HTTPS API (recommended on Render / cloud free tiers)
    brevo_api_key: str = ""
    brevo_sender_email: str = ""
    brevo_sender_name: str = "Campus Hub"

    # Option 2: Gmail SMTP (works great locally with a 16-char Gmail App Password)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""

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
