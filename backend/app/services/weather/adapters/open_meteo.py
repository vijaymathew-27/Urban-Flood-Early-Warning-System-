import json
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


WMO_CODE_MAP = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    56: "Light Freezing Drizzle",
    57: "Dense Freezing Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    66: "Light Freezing Rain",
    67: "Heavy Freezing Rain",
    71: "Slight Snow",
    73: "Moderate Snow",
    75: "Heavy Snow",
    77: "Snow Grains",
    80: "Slight Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    85: "Slight Snow Showers",
    86: "Heavy Snow Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Slight Hail",
    99: "Thunderstorm with Heavy Hail",
}


class OpenMeteoAdapter(BaseWeatherAdapter):
    """Adapter for Open-Meteo Forecast API."""

    @property
    def provider_name(self) -> str:
        return "Open-Meteo"

    def _map_condition(self, code: Optional[int]) -> str:
        if code is None:
            return "Unknown"
        return WMO_CODE_MAP.get(code, f"Weather Code {code}")

    async def fetch_weather(self, latitude: float, longitude: float) -> WeatherObservation:
        url = f"{self.base_url}/forecast"
        params: Dict[str, Any] = {
            "latitude": latitude,
            "longitude": longitude,
            "current": "temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m",
            "timezone": "auto"
        }
        if self.api_key:
            params["apikey"] = self.api_key

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.get(url, params=params)
        except httpx.TimeoutException as exc:
            logger.warning(f"Open-Meteo request timed out after {self.timeout_seconds}s: {exc}")
            raise WeatherApiTimeoutError(
                f"Open-Meteo request timed out after {self.timeout_seconds}s",
                provider=self.provider_name
            ) from exc
        except (httpx.ConnectError, httpx.NetworkError) as exc:
            logger.warning(f"Open-Meteo network connection error: {exc}")
            raise WeatherApiUnavailableError(
                f"Open-Meteo service unreachable: {exc}",
                provider=self.provider_name
            ) from exc
        except Exception as exc:
            logger.warning(f"Unexpected transport error connecting to Open-Meteo: {exc}")
            raise WeatherApiUnavailableError(
                f"Transport error connecting to Open-Meteo: {exc}",
                provider=self.provider_name
            ) from exc

        # Check HTTP Status Codes
        if resp.status_code in (401, 403):
            raise WeatherApiAuthError(
                f"Open-Meteo authentication failed (HTTP {resp.status_code})",
                provider=self.provider_name,
                status_code=resp.status_code
            )
        if resp.status_code == 429:
            raise WeatherApiRateLimitError(
                "Open-Meteo API rate limit exceeded (HTTP 429)",
                provider=self.provider_name,
                status_code=429
            )
        if resp.status_code >= 500:
            raise WeatherApiUnavailableError(
                f"Open-Meteo service error (HTTP {resp.status_code})",
                provider=self.provider_name,
                status_code=resp.status_code
            )
        if resp.status_code != 200:
            raise WeatherApiUnavailableError(
                f"Open-Meteo unexpected HTTP status {resp.status_code}: {resp.text[:200]}",
                provider=self.provider_name,
                status_code=resp.status_code
            )

        # Parse JSON
        try:
            data = resp.json()
        except Exception as exc:
            raise WeatherApiMalformedResponseError(
                f"Open-Meteo response is not valid JSON: {exc}",
                provider=self.provider_name
            ) from exc

        if not isinstance(data, dict):
            raise WeatherApiMalformedResponseError(
                f"Open-Meteo response must be a JSON object, got {type(data).__name__}",
                provider=self.provider_name
            )

        if data.get("error"):
            reason = data.get("reason", "Unknown Open-Meteo error")
            raise WeatherApiUnavailableError(
                f"Open-Meteo error response: {reason}",
                provider=self.provider_name
            )

        current = data.get("current")
        if current is None or not isinstance(current, dict):
            raise WeatherApiMissingFieldError(
                "Open-Meteo payload missing 'current' observation dictionary",
                provider=self.provider_name
            )

        # Extract fields safely with defaults
        temp = current.get("temperature_2m")
        humidity = current.get("relative_humidity_2m")
        precip = float(current.get("precipitation") or 0.0)
        rain = float(current.get("rain") or 0.0)
        weather_code = current.get("weather_code")
        wind_speed = current.get("wind_speed_10m")

        # Rain rate: use rain if specified, otherwise precipitation
        rain_rate = rain if rain > 0 else precip

        return WeatherObservation(
            temperature_c=float(temp) if temp is not None else None,
            humidity_pct=float(humidity) if humidity is not None else None,
            precipitation_mm=precip,
            rain_rate_mm_h=rain_rate,
            wind_speed_kmh=float(wind_speed) if wind_speed is not None else None,
            weather_condition=self._map_condition(weather_code),
            weather_code=weather_code,
            timestamp=datetime.now(timezone.utc),
            data_source="Live Open-Meteo API",
            provider=self.provider_name,
            is_simulated=False,
            raw_data=current
        )
