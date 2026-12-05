from typing import List, Union, Optional
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
import json

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_FILE = BASE_DIR / "urban_flood.db"


class Settings(BaseSettings):
    PROJECT_NAME: str = "Urban Flood Early Warning System"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_STR: str = "/api/v1"

    DATABASE_URL: str = f"sqlite:///{DEFAULT_DB_FILE.as_posix()}"

    HOST: str = "0.0.0.0"
    PORT: int = 8000

    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ]

    WEATHER_API_BASE_URL: str = "https://api.open-meteo.com/v1"
    WEATHER_API_KEY: Optional[str] = None
    WEATHERAPI_BASE_URL: str = "https://api.weatherapi.com/v1"
    WEATHER_PROVIDER: str = "weatherapi"
    WEATHER_API_TIMEOUT_SECONDS: float = 5.0
    WEATHER_STALE_THRESHOLD_MINUTES: int = 30
    DEFAULT_WEATHER_LOCATION_ID: int = 1
    DEMO_MODE: bool = True
    USE_MOCK_DATA: bool = False

    # Stage 7 — Estimated Flood Risk alert thresholds (score 0-100)
    RISK_ALERT_HIGH_THRESHOLD: int = 61
    RISK_ALERT_VERY_HIGH_THRESHOLD: int = 81

    # Stage 7 — Optional Firebase Cloud Messaging (browser push).
    # Core in-app alerts work with or without this. Credentials never leave the backend.
    FCM_ENABLED: bool = False
    FIREBASE_CREDENTIALS_PATH: Optional[str] = None  # path to Firebase service-account JSON (backend only)

    @field_validator("USE_MOCK_DATA", mode="before")
    @classmethod
    def assemble_use_mock_data(cls, v: Union[str, bool, int, None]) -> bool:
        if isinstance(v, str):
            return v.strip().lower() in ("true", "1", "yes", "on")
        return bool(v)

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            try:
                parsed = json.loads(v)
                if isinstance(parsed, list):
                    return parsed
            except Exception:
                return [i.strip() for i in v.split(",") if i.strip()]
        return v

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
