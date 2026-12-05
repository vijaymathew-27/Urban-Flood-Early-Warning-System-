import httpx
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, List
from app.core.logging_config import logger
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


class WeatherApiAdapter(BaseWeatherAdapter):
    """Adapter for WeatherAPI (https://www.weatherapi.com).

    Fetches current weather and forecast telemetry, normalizes data,
    handles errors securely, and supports realistic mock generation when USE_MOCK_DATA=true.
    Never exposes API secrets to client consumers.
    """

    def __init__(
        self,
        base_url: str = "https://api.weatherapi.com/v1",
        api_key: Optional[str] = None,
        timeout_seconds: float = 5.0,
    ):
        super().__init__(base_url=base_url, api_key=api_key, timeout_seconds=timeout_seconds)

    @property
    def provider_name(self) -> str:
        return "WeatherAPI"

    async def fetch_weather(self, latitude: float, longitude: float) -> WeatherObservation:
        """Fetches current weather observation from WeatherAPI and normalizes into WeatherObservation."""
        payload = await self.fetch_forecast_payload(latitude, longitude)
        curr = payload.get("current", {})
        ts_str = curr.get("lastUpdated")
        ts = datetime.now(timezone.utc)
        if ts_str:
            try:
                ts = datetime.fromisoformat(ts_str.replace(" ", "T")).replace(tzinfo=timezone.utc)
            except Exception:
                pass

        return WeatherObservation(
            temperature_c=curr.get("temperature"),
            humidity_pct=curr.get("humidity"),
            precipitation_mm=curr.get("rainfall", 0.0),
            rain_rate_mm_h=curr.get("rainfall", 0.0),
            wind_speed_kmh=curr.get("windSpeed"),
            weather_condition=curr.get("condition", "Unknown"),
            timestamp=ts,
            data_source=f"Live {self.provider_name} API",
            provider=self.provider_name,
            is_simulated=payload.get("is_mock", False),
            raw_data=payload,
        )

    async def fetch_forecast_payload(
        self, latitude: float, longitude: float
    ) -> Dict[str, Any]:
        """Fetches and transforms WeatherAPI response into the exact structure required by frontend:
        {
          "location": { ... },
          "current": {
            "temperature": 24,
            "humidity": 82,
            "rainfall": 12,
            "windSpeed": 15,
            "condition": "Light rain"
          },
          "forecast": [ ... ],
          "status": "LIVE DATA",
          "is_mock": false
        }
        """
        if not self.api_key or not self.api_key.strip():
            logger.error("WeatherAPI key is missing or empty on backend.")
            raise WeatherApiAuthError("Missing WeatherAPI key.")

        url = f"{self.base_url}/forecast.json"
        params = {
            "key": self.api_key.strip(),
            "q": f"{latitude},{longitude}",
            "days": 3,
            "aqi": "no",
            "alerts": "no",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.get(url, params=params)
        except httpx.TimeoutException as exc:
            logger.warning(f"WeatherAPI request timed out: {exc}")
            raise WeatherApiTimeoutError(f"WeatherAPI timed out after {self.timeout_seconds}s")
        except httpx.RequestError as exc:
            logger.warning(f"WeatherAPI connection failed: {exc}")
            raise WeatherApiUnavailableError("Failed to connect to WeatherAPI.")

        if response.status_code in (401, 403):
            logger.error(f"WeatherAPI authentication rejected with status {response.status_code}")
            raise WeatherApiAuthError("WeatherAPI authentication failed.")
        elif response.status_code == 429:
            logger.warning("WeatherAPI rate limit exceeded.")
            raise WeatherApiRateLimitError("WeatherAPI rate limit exceeded.")
        elif response.status_code >= 500:
            logger.warning(f"WeatherAPI vendor 5xx server error: {response.status_code}")
            raise WeatherApiUnavailableError(f"WeatherAPI returned 5xx error: {response.status_code}")
        elif response.status_code != 200:
            logger.warning(f"WeatherAPI returned non-200 code: {response.status_code}")
            raise WeatherApiUnavailableError(f"WeatherAPI returned code: {response.status_code}")

        try:
            data = response.json()
        except Exception as exc:
            logger.warning(f"Failed to parse WeatherAPI JSON response: {exc}")
            raise WeatherApiMalformedResponseError("Invalid JSON from WeatherAPI")

        return self.normalize_weatherapi_response(data)

    def normalize_weatherapi_response(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Maps WeatherAPI json to clean frontend contract."""
        loc_raw = raw_data.get("location") or {}
        curr_raw = raw_data.get("current") or {}
        forecast_raw = raw_data.get("forecast", {}).get("forecastday", [])

        location_dto = {
            "name": loc_raw.get("name", "Monitored Zone"),
            "region": loc_raw.get("region", ""),
            "country": loc_raw.get("country", ""),
            "lat": loc_raw.get("lat"),
            "lon": loc_raw.get("lon"),
            "localtime": loc_raw.get("localtime", ""),
        }

        curr_condition = curr_raw.get("condition") or {}
        current_dto = {
            "temperature": round(curr_raw.get("temp_c", 0.0), 1) if curr_raw.get("temp_c") is not None else None,
            "humidity": curr_raw.get("humidity", 0),
            "rainfall": round(curr_raw.get("precip_mm", 0.0), 1),
            "windSpeed": round(curr_raw.get("wind_kph", 0.0), 1),
            "condition": curr_condition.get("text", "Clear"),
            "icon": curr_condition.get("icon"),
            "isDay": curr_raw.get("is_day", 1),
            "lastUpdated": curr_raw.get("last_updated", ""),
        }

        forecast_dto: List[Dict[str, Any]] = []
        for day in forecast_raw:
            d_info = day.get("day") or {}
            d_cond = d_info.get("condition") or {}
            forecast_dto.append({
                "date": day.get("date"),
                "maxTemp": round(d_info.get("maxtemp_c", 0.0), 1),
                "minTemp": round(d_info.get("mintemp_c", 0.0), 1),
                "avgTemp": round(d_info.get("avgtemp_c", 0.0), 1),
                "rainfall": round(d_info.get("totalprecip_mm", 0.0), 1),
                "chanceOfRain": d_info.get("daily_chance_of_rain", 0),
                "windSpeed": round(d_info.get("maxwind_kph", 0.0), 1),
                "condition": d_cond.get("text", "Partly Cloudy"),
                "icon": d_cond.get("icon"),
            })

        return {
            "location": location_dto,
            "current": current_dto,
            "forecast": forecast_dto,
            "status": "LIVE DATA",
            "is_mock": False,
        }

    @staticmethod
    def generate_mock_data(latitude: float, longitude: float, location_name: Optional[str] = None) -> Dict[str, Any]:
        """Generates realistic sample weather data for mock mode (USE_MOCK_DATA=true).

        Clearly distinguishes DEMO DATA.
        """
        now = datetime.now(timezone.utc)
        name = location_name or f"Monitored Station ({latitude:.2f}, {longitude:.2f})"

        # Generate realistic baseline metrics
        current_dto = {
            "temperature": 24.0,
            "humidity": 82,
            "rainfall": 12.0,
            "windSpeed": 15.0,
            "condition": "Light rain",
            "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png",
            "isDay": 1,
            "lastUpdated": now.strftime("%Y-%m-%d %H:%M"),
        }

        forecast_dto = [
            {
                "date": (now).strftime("%Y-%m-%d"),
                "maxTemp": 28.0,
                "minTemp": 22.0,
                "avgTemp": 25.0,
                "rainfall": 14.5,
                "chanceOfRain": 85,
                "windSpeed": 16.0,
                "condition": "Light rain",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png",
            },
            {
                "date": (now + timedelta(days=1)).strftime("%Y-%m-%d"),
                "maxTemp": 29.5,
                "minTemp": 21.5,
                "avgTemp": 25.5,
                "rainfall": 8.0,
                "chanceOfRain": 60,
                "windSpeed": 12.0,
                "condition": "Patchy rain nearby",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/176.png",
            },
            {
                "date": (now + timedelta(days=2)).strftime("%Y-%m-%d"),
                "maxTemp": 31.0,
                "minTemp": 23.0,
                "avgTemp": 27.0,
                "rainfall": 2.5,
                "chanceOfRain": 30,
                "windSpeed": 10.0,
                "condition": "Partly Cloudy",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/116.png",
            },
        ]

        return {
            "location": {
                "name": name,
                "region": "Urban Watershed",
                "country": "India",
                "lat": latitude,
                "lon": longitude,
                "localtime": now.strftime("%Y-%m-%d %H:%M"),
            },
            "current": current_dto,
            "forecast": forecast_dto,
            "status": "DEMO DATA",
            "is_mock": True,
        }
