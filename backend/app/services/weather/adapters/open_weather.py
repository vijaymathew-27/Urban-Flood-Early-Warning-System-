from datetime import datetime, timezone
from typing import Optional, Dict, Any
import httpx

from app.services.weather.adapters.base import BaseWeatherAdapter
from app.services.weather.models import WeatherObservation
from app.services.weather.exceptions import (
    WeatherApiTimeoutError,
    WeatherApiUnavailableError,
    WeatherApiAuthError,
    WeatherApiRateLimitError,
    WeatherApiMalformedResponseError,
    WeatherApiMissingFieldError,
)
from app.core.logging_config import logger


class OpenWeatherMapAdapter(BaseWeatherAdapter):
    """Adapter for OpenWeatherMap Current Weather API 2.5."""

    @property
    def provider_name(self) -> str:
        return "OpenWeatherMap"

    async def fetch_weather(self, latitude: float, longitude: float) -> WeatherObservation:
        if not self.api_key:
            raise WeatherApiAuthError(
                "OpenWeatherMap API key (WEATHER_API_KEY) is missing or not configured.",
                provider=self.provider_name
            )

        # Standard current weather endpoint
        base = self.base_url or "https://api.openweathermap.org/data/2.5"
        url = f"{base}/weather" if not base.endswith("/weather") else base

        params: Dict[str, Any] = {
            "lat": latitude,
            "lon": longitude,
            "appid": self.api_key,
            "units": "metric"
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.get(url, params=params)
        except httpx.TimeoutException as exc:
            logger.warning(f"OpenWeatherMap request timed out after {self.timeout_seconds}s: {exc}")
            raise WeatherApiTimeoutError(
                f"OpenWeatherMap request timed out after {self.timeout_seconds}s",
                provider=self.provider_name
            ) from exc
        except (httpx.ConnectError, httpx.NetworkError) as exc:
            logger.warning(f"OpenWeatherMap network connection error: {exc}")
            raise WeatherApiUnavailableError(
                f"OpenWeatherMap service unreachable: {exc}",
                provider=self.provider_name
            ) from exc
        except Exception as exc:
            logger.warning(f"Unexpected transport error connecting to OpenWeatherMap: {exc}")
            raise WeatherApiUnavailableError(
                f"Transport error connecting to OpenWeatherMap: {exc}",
                provider=self.provider_name
            ) from exc

        # HTTP error status mapping
        if resp.status_code in (401, 403):
            raise WeatherApiAuthError(
                f"OpenWeatherMap API key is invalid or unauthorized (HTTP {resp.status_code})",
                provider=self.provider_name,
                status_code=resp.status_code
            )
        if resp.status_code == 429:
            raise WeatherApiRateLimitError(
                "OpenWeatherMap API quota exceeded (HTTP 429)",
                provider=self.provider_name,
                status_code=429
            )
        if resp.status_code >= 500:
            raise WeatherApiUnavailableError(
                f"OpenWeatherMap service error (HTTP {resp.status_code})",
                provider=self.provider_name,
                status_code=resp.status_code
            )
        if resp.status_code != 200:
            raise WeatherApiUnavailableError(
                f"OpenWeatherMap unexpected status {resp.status_code}: {resp.text[:200]}",
                provider=self.provider_name,
                status_code=resp.status_code
            )

        # JSON parsing
        try:
            data = resp.json()
        except Exception as exc:
            raise WeatherApiMalformedResponseError(
                f"OpenWeatherMap returned non-JSON response: {exc}",
                provider=self.provider_name
            ) from exc

        if not isinstance(data, dict):
            raise WeatherApiMalformedResponseError(
                f"OpenWeatherMap response must be a JSON object, got {type(data).__name__}",
                provider=self.provider_name
            )

        main = data.get("main")
        if main is None or not isinstance(main, dict):
            raise WeatherApiMissingFieldError(
                "OpenWeatherMap payload missing 'main' metrics object",
                provider=self.provider_name
            )

        # Condition & code
        weather_list = data.get("weather") or []
        weather_first = weather_list[0] if (isinstance(weather_list, list) and len(weather_list) > 0) else {}
        condition = weather_first.get("main") or weather_first.get("description") or "Unknown"
        weather_code = weather_first.get("id")

        temp = main.get("temp")
        humidity = main.get("humidity")

        # Rain rate from rain object (e.g. {"1h": 4.5})
        rain_obj = data.get("rain") or {}
        rain_1h = float(rain_obj.get("1h") or 0.0) if isinstance(rain_obj, dict) else 0.0

        # Wind speed in m/s converted to km/h
        wind_obj = data.get("wind") or {}
        wind_speed_ms = wind_obj.get("speed") if isinstance(wind_obj, dict) else None
        wind_speed_kmh = round(float(wind_speed_ms) * 3.6, 1) if wind_speed_ms is not None else None

        return WeatherObservation(
            temperature_c=float(temp) if temp is not None else None,
            humidity_pct=float(humidity) if humidity is not None else None,
            precipitation_mm=rain_1h,
            rain_rate_mm_h=rain_1h,
            wind_speed_kmh=wind_speed_kmh,
            weather_condition=condition.title(),
            weather_code=weather_code,
            timestamp=datetime.now(timezone.utc),
            data_source="Live OpenWeatherMap API",
            provider=self.provider_name,
            is_simulated=False,
            raw_data=data
        )
