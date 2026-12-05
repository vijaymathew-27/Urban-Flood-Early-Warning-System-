from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Optional, Dict, Any


class DataFreshnessStatus(str, Enum):
    LIVE = "LIVE DATA"
    DEMO = "DEMO DATA"
    STALE = "STALE DATA"
    UNAVAILABLE = "DATA UNAVAILABLE"


@dataclass
class WeatherObservation:
    """Standardized normalized weather observation produced by all adapters."""
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    precipitation_mm: float = 0.0
    rain_rate_mm_h: float = 0.0
    wind_speed_kmh: Optional[float] = None
    weather_condition: str = "Unknown"
    weather_code: Optional[int] = None
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    data_source: str = "Live API"
    provider: str = "unknown"
    is_simulated: bool = False
    raw_data: Optional[Dict[str, Any]] = None


@dataclass
class WeatherFetchResult:
    """Result of an attempted weather observation fetch."""
    success: bool
    observation: Optional[WeatherObservation] = None
    status: DataFreshnessStatus = DataFreshnessStatus.UNAVAILABLE
    provider: str = "unknown"
    error_type: Optional[str] = None
    error_message: Optional[str] = None
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
