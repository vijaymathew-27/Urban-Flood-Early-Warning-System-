"""Weather Service entry point and backward-compatible module wrapper.

Exposes the dedicated WeatherService and module-level helper functions.
"""

from typing import List, Optional, Tuple, Dict, Any
from sqlalchemy.orm import Session

from app.models.weather import WeatherReading
from app.models.location import Location
from app.schemas.weather import WeatherReadingCreate, WeatherReadingResponse
from app.services.weather import (
    WeatherService,
    weather_service,
    WeatherObservation,
    WeatherFetchResult,
    DataFreshnessStatus,
    BaseWeatherAdapter,
    OpenMeteoAdapter,
    OpenWeatherMapAdapter,
    get_weather_adapter,
)


def get_latest_weather(db: Session, location_id: Optional[int] = None) -> List[WeatherReadingResponse]:
    return weather_service.get_latest_weather(db, location_id=location_id)


def record_weather_reading(db: Session, reading_in: WeatherReadingCreate) -> WeatherReading:
    return weather_service.record_weather_reading(db, reading_in)


async def sync_external_weather_for_location(
    db: Session, location: Location
) -> Optional[WeatherReading]:
    """Fetches real weather from the configured weather adapter for a given location,
    storing it in the database and triggering risk engine updates.
    Returns None if the external API fails (never fabricates data).
    """
    reading, _ = await weather_service.fetch_and_store_for_location(db, location)
    return reading


def get_weather_status(db: Session, location_id: Optional[int] = None) -> Dict[str, Any]:
    return weather_service.get_weather_status(db, location_id=location_id)


def map_weather_code(code: int) -> str:
    from app.services.weather.adapters.open_meteo import WMO_CODE_MAP
    return WMO_CODE_MAP.get(code, "Cloudy")


async def get_weather_for_coordinates(
    latitude: float, longitude: float, location_name: Optional[str] = None
) -> Dict[str, Any]:
    """Fetch structured weather observation and forecast for given coordinates."""
    return await weather_service.get_weather_for_coordinates(latitude, longitude, location_name)


__all__ = [
    "WeatherService",
    "weather_service",
    "get_latest_weather",
    "record_weather_reading",
    "sync_external_weather_for_location",
    "get_weather_status",
    "get_weather_for_coordinates",
    "map_weather_code",
    "WeatherObservation",
    "WeatherFetchResult",
    "DataFreshnessStatus",
    "BaseWeatherAdapter",
    "OpenMeteoAdapter",
    "OpenWeatherMapAdapter",
    "get_weather_adapter",
]
