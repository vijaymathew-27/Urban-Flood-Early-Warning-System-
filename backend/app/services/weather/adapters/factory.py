from typing import Optional
from app.config import settings
from app.services.weather.adapters.base import BaseWeatherAdapter
from app.services.weather.adapters.open_meteo import OpenMeteoAdapter
from app.services.weather.adapters.open_weather import OpenWeatherMapAdapter
from app.services.weather.adapters.weather_api import WeatherApiAdapter


def get_weather_adapter(
    provider: Optional[str] = None,
    base_url: Optional[str] = None,
    api_key: Optional[str] = None,
    timeout: Optional[float] = None
) -> BaseWeatherAdapter:
    """Factory function to instantiate the configured weather API adapter."""
    provider_key = (provider or settings.WEATHER_PROVIDER or "weatherapi").strip().lower()
    timeout_sec = timeout if timeout is not None else settings.WEATHER_API_TIMEOUT_SECONDS
    key = api_key if api_key is not None else settings.WEATHER_API_KEY

    if provider_key in ("weatherapi", "weather_api", "weather"):
        url = base_url or settings.WEATHERAPI_BASE_URL or "https://api.weatherapi.com/v1"
        return WeatherApiAdapter(
            base_url=url,
            api_key=key,
            timeout_seconds=timeout_sec
        )
    elif provider_key in ("open_weather", "openweathermap"):
        url = base_url or settings.WEATHER_API_BASE_URL or "https://api.openweathermap.org/data/2.5"
        return OpenWeatherMapAdapter(
            base_url=url,
            api_key=key,
            timeout_seconds=timeout_sec
        )
    else:
        # Default: Open-Meteo
        url = base_url or settings.WEATHER_API_BASE_URL or "https://api.open-meteo.com/v1"
        return OpenMeteoAdapter(
            base_url=url,
            api_key=key,
            timeout_seconds=timeout_sec
        )
