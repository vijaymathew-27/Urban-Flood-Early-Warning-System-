"""Domain exceptions for external weather API integrations.

These exceptions cleanly map provider-specific network and protocol errors into
predictable domain error types, allowing callers to handle outages without crashing.
"""


class WeatherApiException(Exception):
    """Base exception for weather API integration errors."""

    def __init__(self, message: str, provider: str = "unknown", status_code: int = None, details: dict = None):
        super().__init__(message)
        self.message = message
        self.provider = provider
        self.status_code = status_code
        self.details = details or {}


class WeatherApiTimeoutError(WeatherApiException):
    """Raised when an external weather API request times out."""


class WeatherApiUnavailableError(WeatherApiException):
    """Raised when an external weather API is unreachable or returns 5xx."""


class WeatherApiAuthError(WeatherApiException):
    """Raised when the weather API rejects the API key (401 / 403)."""


class WeatherApiRateLimitError(WeatherApiException):
    """Raised when the external provider rate limit is exceeded (429)."""


class WeatherApiMalformedResponseError(WeatherApiException):
    """Raised when the response is not valid JSON or violates expected schema structure."""


class WeatherApiMissingFieldError(WeatherApiException):
    """Raised when critical required observation fields are absent from the provider payload."""
