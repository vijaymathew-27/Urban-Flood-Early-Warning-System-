import pytest
from unittest.mock import patch, MagicMock, AsyncMock
from fastapi.testclient import TestClient
import httpx

from app.main import app
from app.config import settings

client = TestClient(app)

MOCK_WEATHERAPI_RAW_RESPONSE = {
    "location": {
        "name": "Connaught Place",
        "region": "Delhi",
        "country": "India",
        "lat": 28.6315,
        "lon": 77.2167,
        "tz_id": "Asia/Kolkata",
        "localtime_epoch": 1792628000,
        "localtime": "2026-10-22 18:30"
    },
    "current": {
        "last_updated_epoch": 1792627800,
        "last_updated": "2026-10-22 18:15",
        "temp_c": 24.0,
        "temp_f": 75.2,
        "is_day": 1,
        "condition": {
            "text": "Light rain",
            "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png",
            "code": 1183
        },
        "wind_mph": 9.3,
        "wind_kph": 15.0,
        "wind_degree": 90,
        "wind_dir": "E",
        "pressure_mb": 1010.0,
        "precip_mm": 12.0,
        "humidity": 82,
        "cloud": 80,
        "feelslike_c": 25.0
    },
    "forecast": {
        "forecastday": [
            {
                "date": "2026-10-22",
                "day": {
                    "maxtemp_c": 28.0,
                    "mintemp_c": 22.0,
                    "avgtemp_c": 25.0,
                    "maxwind_kph": 16.0,
                    "totalprecip_mm": 14.5,
                    "daily_chance_of_rain": 85,
                    "condition": {
                        "text": "Light rain",
                        "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png"
                    }
                }
            },
            {
                "date": "2026-10-23",
                "day": {
                    "maxtemp_c": 29.5,
                    "mintemp_c": 21.5,
                    "avgtemp_c": 25.5,
                    "maxwind_kph": 12.0,
                    "totalprecip_mm": 8.0,
                    "daily_chance_of_rain": 60,
                    "condition": {
                        "text": "Patchy rain nearby",
                        "icon": "//cdn.weatherapi.com/weather/64x64/day/176.png"
                    }
                }
            }
        ]
    }
}


# =====================================================================
# 1. Valid Location & Live API Test
# =====================================================================

def test_valid_location_live_weatherapi():
    """Verify live WeatherAPI request returns normalized schema with temperature, humidity, rainfall, windSpeed, condition."""
    orig_mock = settings.USE_MOCK_DATA
    orig_key = settings.WEATHER_API_KEY
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = "secret_live_key_xyz123"

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = MOCK_WEATHERAPI_RAW_RESPONSE

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
            mock_get.return_value = mock_resp

            response = client.get("/api/weather?lat=28.6315&lon=77.2167")
            assert response.status_code == 200

            data = response.json()
            assert "location" in data
            assert "current" in data
            assert "forecast" in data

            # Verify current fields
            curr = data["current"]
            assert curr["temperature"] == 24.0
            assert curr["humidity"] == 82
            assert curr["rainfall"] == 12.0
            assert curr["windSpeed"] == 15.0
            assert curr["condition"] == "Light rain"

            # Verify forecast items
            assert isinstance(data["forecast"], list)
            assert len(data["forecast"]) >= 2
            assert data["forecast"][0]["maxTemp"] == 28.0
            assert data["forecast"][0]["minTemp"] == 22.0
            assert data["forecast"][0]["rainfall"] == 14.5
            assert data["forecast"][0]["chanceOfRain"] == 85

            assert data["status"] == "LIVE DATA"
            assert data["is_mock"] is False

            # Verify API key is NOT in response body
            assert "secret_live_key" not in response.text
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key


# =====================================================================
# 2. Mock Mode Test (USE_MOCK_DATA=true)
# =====================================================================

def test_mock_mode_clearly_displays_demo_data():
    """When USE_MOCK_DATA=true, realistic sample weather data is returned with DEMO DATA label."""
    orig_mock = settings.USE_MOCK_DATA
    try:
        settings.USE_MOCK_DATA = True

        response = client.get("/api/weather?lat=12.9716&lon=77.5946")
        assert response.status_code == 200

        data = response.json()
        assert data["is_mock"] is True
        assert data["status"] == "DEMO DATA"

        # Verify current values
        curr = data["current"]
        assert curr["temperature"] == 24.0
        assert curr["humidity"] == 82
        assert curr["rainfall"] == 12.0
        assert curr["windSpeed"] == 15.0
        assert curr["condition"] == "Light rain"

        # Verify forecast list
        assert len(data["forecast"]) >= 3
        for f in data["forecast"]:
            assert "date" in f
            assert "maxTemp" in f
            assert "minTemp" in f
            assert "rainfall" in f
            assert "chanceOfRain" in f
            assert "condition" in f
    finally:
        settings.USE_MOCK_DATA = orig_mock


# =====================================================================
# 3. Invalid Coordinates Test
# =====================================================================

@pytest.mark.parametrize("lat,lon", [
    (95.0, 77.0),      # lat > 90
    (-95.0, 77.0),     # lat < -90
    (28.0, 185.0),     # lon > 180
    (28.0, -185.0),    # lon < -180
])
def test_invalid_coordinates_range(lat, lon):
    """Coordinates out of physical range must return 400 Bad Request."""
    response = client.get(f"/api/weather?lat={lat}&lon={lon}")
    assert response.status_code == 400
    assert "Invalid coordinates" in response.json().get("detail", "")


def test_missing_coordinates():
    """Missing latitude and longitude query params must return 400 Bad Request."""
    response = client.get("/api/weather")
    assert response.status_code == 400


def test_invalid_non_numeric_coordinates():
    """Non-numeric coordinates must be rejected."""
    response = client.get("/api/weather?lat=abc&lon=xyz")
    assert response.status_code in (400, 422)


# =====================================================================
# 4. API Failure Test
# =====================================================================

def test_api_failure_hides_vendor_errors():
    """If WeatherAPI fails, return 'Weather data is temporarily unavailable.' and never expose secrets."""
    orig_mock = settings.USE_MOCK_DATA
    orig_key = settings.WEATHER_API_KEY
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = "secret_fail_key_456"

        with patch("httpx.AsyncClient.get", side_effect=httpx.TimeoutException("Internal gateway timeout")):
            response = client.get("/api/weather?lat=28.6315&lon=77.2167")
            assert response.status_code == 503
            data = response.json()
            assert data["detail"] == "Weather data is temporarily unavailable."
            # Crucial: no secrets or internal stack trace exposed
            assert "secret_fail_key" not in response.text
            assert "TimeoutException" not in response.text
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key


def test_api_500_response_handling():
    """When vendor returns 500 error, system returns standardized unavailable message."""
    orig_mock = settings.USE_MOCK_DATA
    orig_key = settings.WEATHER_API_KEY
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = "valid_key"

        mock_resp = MagicMock()
        mock_resp.status_code = 502
        mock_resp.text = "Vendor Bad Gateway"

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
            mock_get.return_value = mock_resp
            response = client.get("/api/weather?lat=28.6315&lon=77.2167")
            assert response.status_code == 503
            assert response.json()["detail"] == "Weather data is temporarily unavailable."
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key


# =====================================================================
# 5. Missing API Key Test
# =====================================================================

def test_missing_api_key_when_mock_disabled():
    """When mock mode is off and API key is missing, return safe error without leaking details."""
    orig_mock = settings.USE_MOCK_DATA
    orig_key = settings.WEATHER_API_KEY
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = ""

        response = client.get("/api/weather?lat=28.6315&lon=77.2167")
        assert response.status_code == 503
        data = response.json()
        assert data["detail"] == "Weather data is temporarily unavailable."
        assert "WEATHER_API_KEY" not in response.text
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key


# =====================================================================
# 6. Refresh Test
# =====================================================================

def test_refresh_weather_endpoint():
    """Successive calls simulate the dashboard refresh action."""
    orig_mock = settings.USE_MOCK_DATA
    try:
        settings.USE_MOCK_DATA = True

        # Call 1
        resp1 = client.get("/api/weather?lat=12.9716&lon=77.5946")
        assert resp1.status_code == 200

        # Call 2 (Refresh action)
        resp2 = client.get("/api/weather?lat=12.9716&lon=77.5946")
        assert resp2.status_code == 200
        assert resp2.json()["status"] == "DEMO DATA"
        assert resp2.json()["current"]["temperature"] == 24.0
    finally:
        settings.USE_MOCK_DATA = orig_mock


# =====================================================================
# 7. Fallback via location_id
# =====================================================================

def test_location_id_query_param():
    """Supports querying by location_id directly."""
    orig_mock = settings.USE_MOCK_DATA
    try:
        settings.USE_MOCK_DATA = True
        response = client.get("/api/weather?location_id=1")
        assert response.status_code == 200
        data = response.json()
        assert data["location"]["lat"] is not None
        assert data["location"]["lon"] is not None
    finally:
        settings.USE_MOCK_DATA = orig_mock
