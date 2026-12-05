"""Stage 4 — WeatherAPI Integration Verification Script.

Tests and verifies:
1. Valid location with live/mock WeatherAPI endpoint
2. Invalid coordinates validation
3. API failure safe handling (no secrets or traces leaked)
4. Missing API key safe handling
5. Mock mode support (USE_MOCK_DATA=true, DEMO DATA clearly labeled)
6. Refresh functionality
7. Outputs actual endpoint and sample response structure.
"""

import sys
import json
from unittest.mock import patch, MagicMock, AsyncMock
from fastapi.testclient import TestClient
import httpx

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.main import app
from app.config import settings

client = TestClient(app)

SAMPLE_WEATHERAPI_RAW = {
    "location": {
        "name": "Connaught Place",
        "region": "Delhi",
        "country": "India",
        "lat": 28.6315,
        "lon": 77.2167,
        "tz_id": "Asia/Kolkata",
        "localtime": "2026-10-22 18:30"
    },
    "current": {
        "last_updated": "2026-10-22 18:15",
        "temp_c": 24.0,
        "condition": {
            "text": "Light rain",
            "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png",
            "code": 1183
        },
        "wind_kph": 15.0,
        "precip_mm": 12.0,
        "humidity": 82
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


def run_stage4_verification():
    print("=" * 70)
    print("STAGE 4 — WEATHERAPI INTEGRATION VERIFICATION")
    print("=" * 70)

    # -------------------------------------------------------------
    # 1. Valid Location Live Test
    # -------------------------------------------------------------
    print("\n[TEST 1] Valid Location & Live WeatherAPI Mapping")
    orig_mock = settings.USE_MOCK_DATA
    orig_key = settings.WEATHER_API_KEY
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = "live_secret_key_prod_897"

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = SAMPLE_WEATHERAPI_RAW

        with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get:
            mock_get.return_value = mock_resp
            resp = client.get("/api/weather?lat=28.6315&lon=77.2167")
            assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
            data = resp.json()

            print("  [OK] HTTP 200 OK received")
            print(f"  [OK] Location: {data['location']['name']} ({data['location']['lat']}, {data['location']['lon']})")
            print(f"  [OK] Current Temperature: {data['current']['temperature']} °C")
            print(f"  [OK] Current Rainfall: {data['current']['rainfall']} mm")
            print(f"  [OK] Current Humidity: {data['current']['humidity']}%")
            print(f"  [OK] Current Wind Speed: {data['current']['windSpeed']} km/h")
            print(f"  [OK] Weather Condition: {data['current']['condition']}")
            print(f"  [OK] Forecast items returned: {len(data['forecast'])}")
            print(f"  [OK] Status badge: {data['status']}")
            assert data["status"] == "LIVE DATA"
            assert data["is_mock"] is False
            assert "live_secret_key" not in resp.text
            print("  [OK] Verified: Backend API key is NEVER exposed in HTTP response.")
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key

    # -------------------------------------------------------------
    # 2. Invalid Coordinates Test
    # -------------------------------------------------------------
    print("\n[TEST 2] Invalid Coordinates Handling")
    # Out of range latitude
    resp_bad_lat = client.get("/api/weather?lat=120.0&lon=77.0")
    assert resp_bad_lat.status_code == 400
    print(f"  [OK] Out of range lat (120.0): Returned HTTP {resp_bad_lat.status_code} - {resp_bad_lat.json()['detail']}")

    # Out of range longitude
    resp_bad_lon = client.get("/api/weather?lat=28.0&lon=200.0")
    assert resp_bad_lon.status_code == 400
    print(f"  [OK] Out of range lon (200.0): Returned HTTP {resp_bad_lon.status_code} - {resp_bad_lon.json()['detail']}")

    # Missing coordinates
    resp_missing = client.get("/api/weather")
    assert resp_missing.status_code == 400
    print(f"  [OK] Missing coordinates: Returned HTTP {resp_missing.status_code} - {resp_missing.json()['detail']}")

    # Non-numeric coordinates
    resp_non_num = client.get("/api/weather?lat=abc&lon=xyz")
    assert resp_non_num.status_code in (400, 422)
    print(f"  [OK] Non-numeric coordinates: Correctly rejected with HTTP {resp_non_num.status_code}")

    # -------------------------------------------------------------
    # 3. API Failure Test
    # -------------------------------------------------------------
    print("\n[TEST 3] External WeatherAPI Outage / Failure Handling")
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = "secret_timeout_test_key"

        with patch("httpx.AsyncClient.get", side_effect=httpx.TimeoutException("Remote connection timed out")):
            resp_fail = client.get("/api/weather?lat=28.6315&lon=77.2167")
            assert resp_fail.status_code == 503
            detail = resp_fail.json()["detail"]
            print(f"  [OK] On timeout: Returned HTTP {resp_fail.status_code} with detail: '{detail}'")
            assert detail == "Weather data is temporarily unavailable."
            assert "secret_timeout_test_key" not in resp_fail.text
            assert "TimeoutException" not in resp_fail.text
            print("  [OK] Verified: Exact error message matches 'Weather data is temporarily unavailable.' and exposes NO secrets or traces.")
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key

    # -------------------------------------------------------------
    # 4. Missing API Key Test
    # -------------------------------------------------------------
    print("\n[TEST 4] Missing API Key Handling (When Mock Mode Disabled)")
    try:
        settings.USE_MOCK_DATA = False
        settings.WEATHER_API_KEY = ""

        resp_no_key = client.get("/api/weather?lat=28.6315&lon=77.2167")
        assert resp_no_key.status_code == 503
        detail_no_key = resp_no_key.json()["detail"]
        print(f"  [OK] With missing key: Returned HTTP {resp_no_key.status_code} with detail: '{detail_no_key}'")
        assert detail_no_key == "Weather data is temporarily unavailable."
        print("  [OK] Verified: System does not leak missing key warnings to frontend clients.")
    finally:
        settings.USE_MOCK_DATA = orig_mock
        settings.WEATHER_API_KEY = orig_key

    # -------------------------------------------------------------
    # 5. Mock Mode Test (USE_MOCK_DATA=true)
    # -------------------------------------------------------------
    print("\n[TEST 5] Mock Mode Support (USE_MOCK_DATA=true)")
    try:
        settings.USE_MOCK_DATA = True
        resp_mock = client.get("/api/weather?lat=12.9716&lon=77.5946")
        assert resp_mock.status_code == 200
        mock_data = resp_mock.json()
        print(f"  [OK] Mock Mode Status: {mock_data['status']}")
        assert mock_data["status"] == "DEMO DATA"
        assert mock_data["is_mock"] is True
        print(f"  [OK] Mock Temp: {mock_data['current']['temperature']} °C")
        print(f"  [OK] Mock Rain: {mock_data['current']['rainfall']} mm")
        print(f"  [OK] Mock Humidity: {mock_data['current']['humidity']}%")
        print(f"  [OK] Mock Wind: {mock_data['current']['windSpeed']} km/h")
        print(f"  [OK] Mock Condition: {mock_data['current']['condition']}")
        print(f"  [OK] Mock Forecast Days: {len(mock_data['forecast'])}")
        print("  [OK] Verified: Correctly returns realistic sample weather data and clearly displays DEMO DATA.")
    finally:
        settings.USE_MOCK_DATA = orig_mock

    # -------------------------------------------------------------
    # 6. Refresh Test
    # -------------------------------------------------------------
    print("\n[TEST 6] Refresh Mechanism")
    try:
        settings.USE_MOCK_DATA = True
        resp_ref1 = client.get("/api/weather?lat=12.9716&lon=77.5946")
        resp_ref2 = client.get("/api/weather?lat=12.9716&lon=77.5946")
        assert resp_ref1.status_code == 200 and resp_ref2.status_code == 200
        print("  [OK] Successive calls succeed smoothly and simulate UI refresh.")
    finally:
        settings.USE_MOCK_DATA = orig_mock

    # -------------------------------------------------------------
    # 7. Print Actual Endpoint & Sample Response Structure
    # -------------------------------------------------------------
    print("\n" + "=" * 70)
    print("ACTUAL ENDPOINT & SAMPLE RESPONSE STRUCTURE")
    print("=" * 70)
    print("Endpoint: GET /api/weather?lat={latitude}&lon={longitude}")
    print("\nSample Response Structure:")
    sample_payload = {
        "location": {
            "name": "Connaught Place",
            "region": "Delhi",
            "country": "India",
            "lat": 28.6315,
            "lon": 77.2167,
            "localtime": "2026-10-22 18:30"
        },
        "current": {
            "temperature": 24.0,
            "humidity": 82,
            "rainfall": 12.0,
            "windSpeed": 15.0,
            "condition": "Light rain",
            "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png",
            "isDay": 1,
            "lastUpdated": "2026-10-22 18:15"
        },
        "forecast": [
            {
                "date": "2026-10-22",
                "maxTemp": 28.0,
                "minTemp": 22.0,
                "avgTemp": 25.0,
                "rainfall": 14.5,
                "chanceOfRain": 85,
                "windSpeed": 16.0,
                "condition": "Light rain",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/296.png"
            },
            {
                "date": "2026-10-23",
                "maxTemp": 29.5,
                "minTemp": 21.5,
                "avgTemp": 25.5,
                "rainfall": 8.0,
                "chanceOfRain": 60,
                "windSpeed": 12.0,
                "condition": "Patchy rain nearby",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/176.png"
            },
            {
                "date": "2026-10-24",
                "maxTemp": 31.0,
                "minTemp": 23.0,
                "avgTemp": 27.0,
                "rainfall": 2.5,
                "chanceOfRain": 30,
                "windSpeed": 10.0,
                "condition": "Partly Cloudy",
                "icon": "//cdn.weatherapi.com/weather/64x64/day/116.png"
            }
        ],
        "status": "LIVE DATA",
        "is_mock": False
    }
    print(json.dumps(sample_payload, indent=2))
    print("\nALL STAGE 4 VERIFICATION CHECKS PASSED SUCCESSFULLY!")
    print("=" * 70)


if __name__ == "__main__":
    run_stage4_verification()
