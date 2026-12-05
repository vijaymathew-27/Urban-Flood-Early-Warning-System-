import pytest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch, MagicMock, AsyncMock
import httpx
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import SessionLocal, init_db
from app.models.location import Location
from app.models.weather import WeatherReading
from app.models.risk import FloodRiskAssessment
from app.services.weather import (
    WeatherService,
    weather_service,
    OpenMeteoAdapter,
    OpenWeatherMapAdapter,
    get_weather_adapter,
    DataFreshnessStatus,
    WeatherObservation,
    WeatherApiTimeoutError,
    WeatherApiUnavailableError,
    WeatherApiAuthError,
    WeatherApiRateLimitError,
    WeatherApiMalformedResponseError,
    WeatherApiMissingFieldError,
)

init_db()
client = TestClient(app)


# =====================================================================
# 1. Open-Meteo Adapter Tests (Mocked API Responses & Error Handling)
# =====================================================================

@pytest.mark.anyio
async def test_open_meteo_successful_response():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1", timeout_seconds=4.0)

    mock_json = {
        "latitude": 12.97,
        "longitude": 77.59,
        "current": {
            "time": "2026-10-06T18:00",
            "temperature_2m": 23.4,
            "relative_humidity_2m": 88.0,
            "precipitation": 14.5,
            "rain": 14.5,
            "weather_code": 65,  # Heavy Rain
            "wind_speed_10m": 22.0
        }
    }
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_json

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_response
        obs = await adapter.fetch_weather(12.9716, 77.5946)

        assert obs.temperature_c == 23.4
        assert obs.humidity_pct == 88.0
        assert obs.rain_rate_mm_h == 14.5
        assert obs.precipitation_mm == 14.5
        assert obs.wind_speed_kmh == 22.0
        assert obs.weather_condition == "Heavy Rain"
        assert obs.weather_code == 65
        assert obs.is_simulated is False
        assert "Open-Meteo" in obs.data_source


@pytest.mark.anyio
async def test_open_meteo_timeout_handling():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1", timeout_seconds=1.0)
    with patch("httpx.AsyncClient.get", side_effect=httpx.TimeoutException("Connection timed out")):
        with pytest.raises(WeatherApiTimeoutError) as exc_info:
            await adapter.fetch_weather(12.9716, 77.5946)
        assert "timed out" in str(exc_info.value).lower()


@pytest.mark.anyio
async def test_open_meteo_unavailable_5xx_handling():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1")
    mock_resp = MagicMock()
    mock_resp.status_code = 503
    mock_resp.text = "Service Unavailable"
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiUnavailableError) as exc_info:
            await adapter.fetch_weather(12.9716, 77.5946)
        assert "503" in str(exc_info.value)


@pytest.mark.anyio
async def test_open_meteo_rate_limit_429():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1")
    mock_resp = MagicMock()
    mock_resp.status_code = 429
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiRateLimitError):
            await adapter.fetch_weather(12.9716, 77.5946)


@pytest.mark.anyio
async def test_open_meteo_auth_error_401():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1", api_key="invalid-key")
    mock_resp = MagicMock()
    mock_resp.status_code = 401
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiAuthError):
            await adapter.fetch_weather(12.9716, 77.5946)


@pytest.mark.anyio
async def test_open_meteo_malformed_json():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.side_effect = ValueError("Corrupt JSON payload")
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiMalformedResponseError):
            await adapter.fetch_weather(12.9716, 77.5946)


@pytest.mark.anyio
async def test_open_meteo_missing_current_field():
    adapter = OpenMeteoAdapter(base_url="https://api.open-meteo.com/v1")
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"latitude": 12.97}  # Missing 'current'
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiMissingFieldError):
            await adapter.fetch_weather(12.9716, 77.5946)


# =====================================================================
# 2. OpenWeatherMap Adapter Tests (Mocked API Responses & Error Handling)
# =====================================================================

@pytest.mark.anyio
async def test_open_weather_successful_response():
    adapter = OpenWeatherMapAdapter(
        base_url="https://api.openweathermap.org/data/2.5",
        api_key="valid-test-key",
        timeout_seconds=5.0
    )

    mock_json = {
        "coord": {"lon": 77.59, "lat": 12.97},
        "weather": [{"id": 501, "main": "Rain", "description": "moderate rain"}],
        "main": {"temp": 25.0, "humidity": 85.0},
        "wind": {"speed": 5.0},  # 5 m/s = 18 km/h
        "rain": {"1h": 8.5}
    }
    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_json

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_response
        obs = await adapter.fetch_weather(12.9716, 77.5946)

        assert obs.temperature_c == 25.0
        assert obs.humidity_pct == 85.0
        assert obs.rain_rate_mm_h == 8.5
        assert obs.wind_speed_kmh == 18.0
        assert obs.weather_condition == "Rain"
        assert obs.weather_code == 501
        assert obs.is_simulated is False


@pytest.mark.anyio
async def test_open_weather_missing_api_key():
    adapter = OpenWeatherMapAdapter(
        base_url="https://api.openweathermap.org/data/2.5",
        api_key=None
    )
    with pytest.raises(WeatherApiAuthError) as exc_info:
        await adapter.fetch_weather(12.9716, 77.5946)
    assert "missing" in str(exc_info.value).lower()


@pytest.mark.anyio
async def test_open_weather_invalid_key_401():
    adapter = OpenWeatherMapAdapter(
        base_url="https://api.openweathermap.org/data/2.5",
        api_key="invalid-api-key"
    )
    mock_resp = MagicMock()
    mock_resp.status_code = 401
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
        mock_get.return_value = mock_resp
        with pytest.raises(WeatherApiAuthError):
            await adapter.fetch_weather(12.9716, 77.5946)


# =====================================================================
# 3. WeatherService & Database Storage & Risk Engine Integration
# =====================================================================

@pytest.mark.anyio
async def test_fetch_and_store_persists_to_database_and_updates_risk():
    service = WeatherService()
    mock_adapter = MagicMock()
    mock_adapter.provider_name = "MockWeatherProvider"

    mock_obs = WeatherObservation(
        temperature_c=27.5,
        humidity_pct=92.0,
        precipitation_mm=25.0,
        rain_rate_mm_h=25.0,
        wind_speed_kmh=15.0,
        weather_condition="Heavy Rain",
        weather_code=65,
        timestamp=datetime.now(timezone.utc),
        data_source="Live Mock Provider",
        provider="MockWeatherProvider",
        is_simulated=False
    )
    mock_adapter.fetch_weather = AsyncMock(return_value=mock_obs)
    service.set_adapter(mock_adapter)

    with SessionLocal() as db:
        location = db.query(Location).filter(Location.id == 1).first()
        assert location is not None

        reading, result = await service.fetch_and_store_for_location(db, location)

        # 1. Verify storage in database
        assert reading is not None
        assert result.success is True
        assert reading.id is not None
        assert reading.temperature_c == 27.5
        assert reading.rain_rate_mm_h == 25.0
        assert reading.is_simulated is False
        assert reading.timestamp is not None
        assert reading.created_at is not None

        # 2. Verify Risk Engine receives the weather data!
        latest_risk = (
            db.query(FloodRiskAssessment)
            .filter(FloodRiskAssessment.location_id == location.id)
            .order_by(FloodRiskAssessment.timestamp.desc())
            .first()
        )
        assert latest_risk is not None
        # Risk assessment is based on live weather data
        assert latest_risk.is_simulated is False
        assert "Live Mock Provider" in latest_risk.data_source or "MockWeatherProvider" in latest_risk.data_source
        assert latest_risk.rainfall_factor > 0


@pytest.mark.anyio
async def test_api_failure_does_not_fabricate_weather_values():
    service = WeatherService()
    mock_adapter = MagicMock()
    mock_adapter.provider_name = "FailingProvider"
    mock_adapter.fetch_weather = AsyncMock(side_effect=WeatherApiUnavailableError("Down for maintenance"))
    service.set_adapter(mock_adapter)

    with SessionLocal() as db:
        location = db.query(Location).filter(Location.id == 1).first()
        initial_count = db.query(WeatherReading).filter(WeatherReading.location_id == 1).count()

        reading, result = await service.fetch_and_store_for_location(db, location)

        # Crucial requirement: Do NOT fabricate weather values when the API fails
        assert reading is None
        assert result.success is False
        assert result.status == DataFreshnessStatus.UNAVAILABLE
        assert result.error_type == "SERVICE_UNAVAILABLE"

        # Verify no fake readings were added to the database
        final_count = db.query(WeatherReading).filter(WeatherReading.location_id == 1).count()
        assert final_count == initial_count


# =====================================================================
# 4. Data Freshness Status Tests (LIVE, DEMO, STALE, UNAVAILABLE)
# =====================================================================

def test_data_freshness_classification():
    service = WeatherService()
    now = datetime.now(timezone.utc)

    # 1. None -> DATA UNAVAILABLE
    assert service.determine_freshness(None) == DataFreshnessStatus.UNAVAILABLE

    # 2. Simulated -> DEMO DATA
    demo_reading = WeatherReading(
        location_id=1,
        timestamp=now,
        is_simulated=True,
        weather_condition="Clear"
    )
    assert service.determine_freshness(demo_reading) == DataFreshnessStatus.DEMO

    # 3. Live within 30 min -> LIVE DATA
    recent_reading = WeatherReading(
        location_id=1,
        timestamp=now - timedelta(minutes=5),
        is_simulated=False,
        weather_condition="Rain"
    )
    assert service.determine_freshness(recent_reading) == DataFreshnessStatus.LIVE

    # 4. Live older than 30 min -> STALE DATA
    stale_reading = WeatherReading(
        location_id=1,
        timestamp=now - timedelta(minutes=45),
        is_simulated=False,
        weather_condition="Rain"
    )
    assert service.determine_freshness(stale_reading) == DataFreshnessStatus.STALE


# =====================================================================
# 5. Dashboard Endpoint Safety & Credential Protection
# =====================================================================

def test_dashboard_summary_never_crashes_when_weather_unavailable():
    with patch("app.services.weather.weather_service.get_weather_status", side_effect=Exception("External service failure")):
        response = client.get("/api/v1/dashboard/summary")
        # Dashboard MUST succeed (status 200) even when weather fails
        assert response.status_code == 200
        data = response.json()
        assert "weather_summary" in data
        assert data["weather_summary"]["status"] == "DATA UNAVAILABLE"


def test_api_credentials_never_exposed_in_responses():
    # Test /weather/status
    resp = client.get("/api/v1/weather/status")
    assert resp.status_code == 200
    text = resp.text
    assert "api_key" not in text.lower()
    assert "WEATHER_API_KEY" not in text

    # Test /dashboard/summary
    dash_resp = client.get("/api/v1/dashboard/summary")
    assert dash_resp.status_code == 200
    dash_text = dash_resp.text
    assert "api_key" not in dash_text.lower()
    assert "WEATHER_API_KEY" not in dash_text
