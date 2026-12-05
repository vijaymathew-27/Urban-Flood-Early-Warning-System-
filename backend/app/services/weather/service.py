from typing import List, Optional, Tuple, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.weather import WeatherReading
from app.models.location import Location
from app.schemas.weather import WeatherReadingCreate, WeatherReadingResponse
from app.config import settings
from app.core.logging_config import logger

from app.services.weather.models import (
    WeatherObservation,
    WeatherFetchResult,
    DataFreshnessStatus,
)
from app.services.weather.exceptions import (
    WeatherApiTimeoutError,
    WeatherApiUnavailableError,
    WeatherApiAuthError,
    WeatherApiRateLimitError,
    WeatherApiMalformedResponseError,
    WeatherApiMissingFieldError,
)
from app.services.weather.adapters.base import BaseWeatherAdapter
from app.services.weather.adapters.factory import get_weather_adapter
from app.services.weather.adapters.weather_api import WeatherApiAdapter


class WeatherService:
    """Dedicated Weather Service for the Urban Flood Early Warning System.

    Manages external API communications via adapters, stores observations in the database,
    evaluates data freshness (LIVE vs DEMO vs STALE vs UNAVAILABLE), and bridges weather
    telemetry directly into the Flood Risk Engine.
    """

    def __init__(self, adapter: Optional[BaseWeatherAdapter] = None):
        self._adapter = adapter

    @property
    def adapter(self) -> BaseWeatherAdapter:
        if self._adapter is None:
            self._adapter = get_weather_adapter()
        return self._adapter

    def set_adapter(self, adapter: BaseWeatherAdapter) -> None:
        """Inject an adapter (useful for testing or switching providers)."""
        self._adapter = adapter

    def determine_freshness(self, reading: Optional[WeatherReading]) -> DataFreshnessStatus:
        """Determines whether a reading is LIVE DATA, DEMO DATA, STALE DATA, or DATA UNAVAILABLE.

        - If no reading exists: DATA UNAVAILABLE
        - If is_simulated == True: DEMO DATA
        - If not simulated:
            - If age <= threshold minutes: LIVE DATA
            - If age > threshold minutes: STALE DATA
        """
        if reading is None:
            return DataFreshnessStatus.UNAVAILABLE

        if reading.is_simulated:
            return DataFreshnessStatus.DEMO

        now = datetime.now(timezone.utc)
        ts = reading.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)

        age_seconds = (now - ts).total_seconds()
        age_minutes = age_seconds / 60.0

        if age_minutes <= settings.WEATHER_STALE_THRESHOLD_MINUTES:
            return DataFreshnessStatus.LIVE
        else:
            return DataFreshnessStatus.STALE

    async def fetch_current_observation(self, latitude: float, longitude: float) -> WeatherFetchResult:
        """Safely fetch current observation from the configured adapter without crashing.

        Translates all adapter domain exceptions into a standardized WeatherFetchResult.
        Never fabricates weather values on failure.
        """
        try:
            obs = await self.adapter.fetch_weather(latitude, longitude)
            return WeatherFetchResult(
                success=True,
                observation=obs,
                status=DataFreshnessStatus.LIVE,
                provider=self.adapter.provider_name,
                timestamp=datetime.now(timezone.utc),
            )
        except WeatherApiTimeoutError as exc:
            logger.warning(f"Weather API timeout: {exc.message}")
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="TIMEOUT",
                error_message=exc.message,
            )
        except WeatherApiAuthError as exc:
            logger.error(f"Weather API authentication failed: {exc.message}")
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="AUTHENTICATION_FAILED",
                error_message="Invalid or missing Weather API credentials.",
            )
        except WeatherApiRateLimitError as exc:
            logger.warning(f"Weather API rate limit exceeded: {exc.message}")
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="RATE_LIMIT",
                error_message=exc.message,
            )
        except WeatherApiUnavailableError as exc:
            logger.warning(f"Weather API unavailable: {exc.message}")
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="SERVICE_UNAVAILABLE",
                error_message=exc.message,
            )
        except (WeatherApiMalformedResponseError, WeatherApiMissingFieldError) as exc:
            logger.warning(f"Weather API response error: {exc.message}")
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="MALFORMED_RESPONSE",
                error_message=exc.message,
            )
        except Exception as exc:
            logger.error(f"Unexpected weather fetch error: {exc}", exc_info=True)
            return WeatherFetchResult(
                success=False,
                status=DataFreshnessStatus.UNAVAILABLE,
                provider=self.adapter.provider_name,
                error_type="UNKNOWN_ERROR",
                error_message="An unexpected error occurred while querying the weather API.",
            )

    async def fetch_and_store_for_location(
        self, db: Session, location: Location
    ) -> Tuple[Optional[WeatherReading], WeatherFetchResult]:
        """Fetch live weather from provider for a specific location, persist to database,
        and trigger risk evaluation.

        If the external API is unavailable, no synthetic data is fabricated; an appropriate
        failure result is returned.
        """
        fetch_result = await self.fetch_current_observation(location.latitude, location.longitude)
        if not fetch_result.success or not fetch_result.observation:
            # Do NOT fabricate weather values when the API fails
            logger.info(
                f"Skipping weather storage for {location.name}: API reported {fetch_result.error_type}"
            )
            return None, fetch_result

        obs = fetch_result.observation
        ts = obs.timestamp or datetime.now(timezone.utc)

        reading = WeatherReading(
            location_id=location.id,
            timestamp=ts,
            temperature_c=obs.temperature_c,
            humidity_pct=obs.humidity_pct,
            precipitation_mm=obs.precipitation_mm,
            rain_rate_mm_h=obs.rain_rate_mm_h,
            wind_speed_kmh=obs.wind_speed_kmh,
            weather_condition=obs.weather_condition,
            weather_code=obs.weather_code,
            is_simulated=False,
            data_source=f"Live {self.adapter.provider_name} API",
            created_at=datetime.now(timezone.utc),
        )
        db.add(reading)
        db.commit()
        db.refresh(reading)

        logger.info(
            f"Stored live weather observation for location {location.name} (id={location.id}): "
            f"{reading.temperature_c}°C, {reading.rain_rate_mm_h}mm/h rain, condition={reading.weather_condition}"
        )

        # Connect directly to the Flood Risk Engine
        try:
            from app.services.risk_service import evaluate_location_risk
            from app.services.threat_service import evaluate_automatic_threats_for_location

            evaluate_location_risk(db, location.id)
            evaluate_automatic_threats_for_location(db, location)
        except Exception as e:
            logger.error(f"Failed to update risk assessment after weather ingestion for location {location.id}: {e}")

        return reading, fetch_result

    async def sync_all_configured_locations(self, db: Session) -> Dict[str, Any]:
        """Syncs real-time weather observations for all monitored locations."""
        locations = db.query(Location).all()
        synced_count = 0
        failed_count = 0
        details = []

        for loc in locations:
            reading, result = await self.fetch_and_store_for_location(db, loc)
            if reading:
                synced_count += 1
                details.append({
                    "location_id": loc.id,
                    "location_name": loc.name,
                    "status": "synced",
                    "temperature_c": reading.temperature_c,
                    "rain_rate_mm_h": reading.rain_rate_mm_h,
                    "condition": reading.weather_condition,
                })
            else:
                failed_count += 1
                details.append({
                    "location_id": loc.id,
                    "location_name": loc.name,
                    "status": "failed",
                    "error": result.error_message,
                    "error_type": result.error_type,
                })

        return {
            "synced_count": synced_count,
            "failed_count": failed_count,
            "total_locations": len(locations),
            "provider": self.adapter.provider_name,
            "details": details,
        }

    def get_weather_status(self, db: Session, location_id: Optional[int] = None) -> Dict[str, Any]:
        """Get high-level weather telemetry status for the dashboard or specific station."""
        query = db.query(WeatherReading).join(Location)
        if location_id:
            query = query.filter(WeatherReading.location_id == location_id)

        latest_reading = query.order_by(WeatherReading.timestamp.desc()).first()
        freshness = self.determine_freshness(latest_reading)

        last_updated_iso = None
        human_time = "Never"
        if latest_reading:
            ts = latest_reading.timestamp
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            last_updated_iso = ts.isoformat()
            now = datetime.now(timezone.utc)
            seconds_ago = int((now - ts).total_seconds())
            if seconds_ago < 60:
                human_time = "Just now"
            elif seconds_ago < 3600:
                human_time = f"{seconds_ago // 60}m ago"
            elif seconds_ago < 86400:
                human_time = f"{seconds_ago // 3600}h ago"
            else:
                human_time = f"{seconds_ago // 86400}d ago"

        obs_dict = None
        if latest_reading:
            obs_dict = {
                "id": latest_reading.id,
                "location_id": latest_reading.location_id,
                "location_name": latest_reading.location.name if latest_reading.location else None,
                "temperature_c": latest_reading.temperature_c,
                "humidity_pct": latest_reading.humidity_pct,
                "precipitation_mm": latest_reading.precipitation_mm,
                "rain_rate_mm_h": latest_reading.rain_rate_mm_h,
                "wind_speed_kmh": latest_reading.wind_speed_kmh,
                "weather_condition": latest_reading.weather_condition,
                "weather_code": latest_reading.weather_code,
                "is_simulated": latest_reading.is_simulated,
                "data_source": latest_reading.data_source,
                "timestamp": latest_reading.timestamp.isoformat(),
            }

        return {
            "status": freshness.value,
            "provider": self.adapter.provider_name,
            "last_updated": last_updated_iso,
            "last_updated_human": human_time,
            "is_live": freshness == DataFreshnessStatus.LIVE,
            "is_demo": freshness == DataFreshnessStatus.DEMO,
            "is_stale": freshness == DataFreshnessStatus.STALE,
            "is_available": freshness != DataFreshnessStatus.UNAVAILABLE,
            "observation": obs_dict,
        }

    def get_latest_weather(
        self, db: Session, location_id: Optional[int] = None
    ) -> List[WeatherReadingResponse]:
        """Fetch latest weather observations list."""
        query = db.query(WeatherReading).join(Location)
        if location_id:
            query = query.filter(WeatherReading.location_id == location_id)

        readings = query.order_by(WeatherReading.timestamp.desc()).limit(20).all()
        results = []
        for r in readings:
            results.append(
                WeatherReadingResponse(
                    id=r.id,
                    location_id=r.location_id,
                    timestamp=r.timestamp,
                    temperature_c=r.temperature_c,
                    humidity_pct=r.humidity_pct,
                    precipitation_mm=r.precipitation_mm,
                    rain_rate_mm_h=r.rain_rate_mm_h,
                    wind_speed_kmh=r.wind_speed_kmh,
                    weather_condition=r.weather_condition,
                    weather_code=r.weather_code,
                    is_simulated=r.is_simulated,
                    data_source=r.data_source,
                    created_at=r.created_at,
                    location_name=r.location.name if r.location else None,
                )
            )
        return results

    def record_weather_reading(
        self, db: Session, reading_in: WeatherReadingCreate
    ) -> WeatherReading:
        """Manually or programmatically ingest a weather reading."""
        ts = reading_in.timestamp or datetime.now(timezone.utc)
        reading = WeatherReading(
            location_id=reading_in.location_id,
            timestamp=ts,
            temperature_c=reading_in.temperature_c,
            humidity_pct=reading_in.humidity_pct,
            precipitation_mm=reading_in.precipitation_mm,
            rain_rate_mm_h=reading_in.rain_rate_mm_h,
            wind_speed_kmh=reading_in.wind_speed_kmh,
            weather_condition=reading_in.weather_condition,
            weather_code=reading_in.weather_code,
            is_simulated=reading_in.is_simulated,
            data_source=reading_in.data_source,
            created_at=datetime.now(timezone.utc),
        )
        db.add(reading)
        db.commit()
        db.refresh(reading)

        # Trigger risk assessment
        try:
            from app.services.risk_service import evaluate_location_risk
            from app.services.threat_service import evaluate_automatic_threats_for_location

            evaluate_location_risk(db, reading_in.location_id)
            loc = db.query(Location).filter(Location.id == reading_in.location_id).first()
            if loc:
                evaluate_automatic_threats_for_location(db, loc)
        except Exception as e:
            logger.error(f"Error updating risk for location {reading_in.location_id}: {e}")

        return reading

    async def get_weather_for_coordinates(
        self,
        latitude: float,
        longitude: float,
        location_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """Fetch weather data for given coordinates specifically tailored for Stage 4.

        Supports mock mode (USE_MOCK_DATA=true) and live WeatherAPI requests.
        Ensures strict coordinate validation and error handling without exposing secrets.
        """
        if not (-90.0 <= latitude <= 90.0) or not (-180.0 <= longitude <= 180.0):
            raise ValueError("Coordinates out of range. Latitude must be between -90 and 90, and longitude between -180 and 180.")

        if settings.USE_MOCK_DATA:
            logger.info(f"USE_MOCK_DATA enabled. Returning realistic sample weather data for ({latitude}, {longitude}).")
            return WeatherApiAdapter.generate_mock_data(latitude, longitude, location_name)

        if not settings.WEATHER_API_KEY or not settings.WEATHER_API_KEY.strip():
            logger.warning("WEATHER_API_KEY not configured and USE_MOCK_DATA is false.")
            raise WeatherApiAuthError("Missing WeatherAPI credentials.")

        adapter = WeatherApiAdapter(
            base_url=settings.WEATHERAPI_BASE_URL,
            api_key=settings.WEATHER_API_KEY,
            timeout_seconds=settings.WEATHER_API_TIMEOUT_SECONDS,
        )
        return await adapter.fetch_forecast_payload(latitude, longitude)


# Shared default singleton
weather_service = WeatherService()
