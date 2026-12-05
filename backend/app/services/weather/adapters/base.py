from abc import ABC, abstractmethod
from typing import Optional
from app.services.weather.models import WeatherObservation


class BaseWeatherAdapter(ABC):
    """Abstract base class for all external weather API adapters.

    Decouples the flood warning system from individual vendor endpoints and protocols.
    Implementations must normalize provider responses into WeatherObservation and translate
    network/API errors into domain WeatherApiException classes.
    """

    def __init__(
        self,
        base_url: str,
        api_key: Optional[str] = None,
        timeout_seconds: float = 5.0
    ):
        self.base_url = base_url.rstrip("/") if base_url else ""
        self.api_key = api_key or None
        self.timeout_seconds = timeout_seconds

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Human-readable provider identifier (e.g., 'Open-Meteo', 'OpenWeatherMap')."""
        pass

    @abstractmethod
    async def fetch_weather(self, latitude: float, longitude: float) -> WeatherObservation:
        """Fetch and normalize current weather for coordinates.

        Raises:
            WeatherApiTimeoutError: On request timeout.
            WeatherApiUnavailableError: When provider returns 5xx or connection fails.
            WeatherApiAuthError: On invalid or missing API key (401/403).
            WeatherApiRateLimitError: When rate limit exceeded (429).
            WeatherApiMalformedResponseError: On corrupt/unexpected response format.
            WeatherApiMissingFieldError: When required fields are missing.
        """
        pass
