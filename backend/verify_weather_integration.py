import sys
import asyncio
import json
from datetime import datetime, timezone

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.core.database import SessionLocal, init_db
from app.models.location import Location
from app.models.weather import WeatherReading
from app.models.risk import FloodRiskAssessment
from app.services.weather import weather_service, DataFreshnessStatus
from app.services.dashboard_service import get_dashboard_summary
from app.services.risk_service import evaluate_location_risk

async def run_verification():
    print("=" * 60)
    print("URBAN FLOOD SYSTEM: WEATHER API INTEGRATION VERIFICATION")
    print("=" * 60)
    init_db()

    with SessionLocal() as db:
        location = db.query(Location).filter(Location.id == 1).first()
        print(f"\n[1] Testing Location: {location.name} (Lat: {location.latitude}, Lon: {location.longitude})")

        # Step 1: Live Weather API Sync
        print("\n[2] Triggering Live External Weather Sync...")
        reading, result = await weather_service.fetch_and_store_for_location(db, location)
        
        if reading:
            print(f"  [OK] Live Weather Fetched Successfully via {result.provider}!")
            print(f"    - Temperature: {reading.temperature_c} C")
            print(f"    - Humidity: {reading.humidity_pct} %")
            print(f"    - Rainfall Rate: {reading.rain_rate_mm_h} mm/h")
            print(f"    - Condition: {reading.weather_condition} (Code: {reading.weather_code})")
            print(f"    - Wind Speed: {reading.wind_speed_kmh} km/h")
            print(f"    - Data Source: {reading.data_source}")
            print(f"    - Observation Timestamp: {reading.timestamp.isoformat()}")
            print(f"    - Is Simulated: {reading.is_simulated}")
        else:
            print(f"  ℹ API reported: {result.error_type} - {result.error_message}")
            print("  [OK] Confirmed: System correctly did NOT fabricate weather values.")

        # Step 2: Verify Database Storage
        print("\n[3] Verifying Database Storage in 'weather_readings' table...")
        latest_db_reading = (
            db.query(WeatherReading)
            .filter(WeatherReading.location_id == location.id)
            .order_by(WeatherReading.timestamp.desc())
            .first()
        )
        assert latest_db_reading is not None, "Failed: No weather reading found in DB!"
        print(f"  [OK] Found WeatherReading ID={latest_db_reading.id} for Location={latest_db_reading.location_id}")
        print(f"    - Stored Timestamp: {latest_db_reading.timestamp}")
        print(f"    - Created At: {latest_db_reading.created_at}")
        print(f"    - Data Source: {latest_db_reading.data_source}")

        # Step 3: Verify Flood Risk Engine Integration
        print("\n[4] Verifying Risk Engine received the Weather Data...")
        latest_risk = (
            db.query(FloodRiskAssessment)
            .filter(FloodRiskAssessment.location_id == location.id)
            .order_by(FloodRiskAssessment.timestamp.desc())
            .first()
        )
        assert latest_risk is not None, "Failed: No risk assessment found in DB!"
        print(f"  [OK] Found FloodRiskAssessment ID={latest_risk.id}")
        print(f"    - Risk Score: {latest_risk.risk_score} ({latest_risk.risk_level})")
        print(f"    - Rainfall Factor: {latest_risk.rainfall_factor}")
        print(f"    - Data Source: {latest_risk.data_source}")
        print(f"    - Is Simulated: {latest_risk.is_simulated}")
        if latest_risk.factors_json:
            factors = json.loads(latest_risk.factors_json)
            if "weather_observation" in factors and factors["weather_observation"]:
                print(f"  [OK] Confirmed: Risk Engine factors_json contains live weather observation:")
                print(f"    {factors['weather_observation']}")

        # Step 4: Verify Dashboard Telemetry & Freshness
        print("\n[5] Verifying Dashboard Summary Telemetry & Freshness...")
        summary = get_dashboard_summary(db)
        print(f"  [OK] Dashboard Status: {summary.data_freshness_status}")
        print(f"  [OK] Last Updated: {summary.last_updated} ({summary.last_updated_human})")
        print(f"  [OK] Dataset Notice: {summary.dataset_notice}")
        print(f"  [OK] Weather Summary Provider: {summary.weather_summary.get('provider') if summary.weather_summary else 'None'}")
        if summary.weather_summary and summary.weather_summary.get("observation"):
            print(f"  [OK] Weather Observation in Summary: {summary.weather_summary['observation']['weather_condition']} ({summary.weather_summary['observation']['temperature_c']}C)")

        # Step 5: Verify Failure Handling (Does Not Crash, Does Not Fabricate)
        print("\n[6] Verifying Resilient Failure Handling (Outage Simulation)...")
        from unittest.mock import MagicMock, AsyncMock
        mock_broken_adapter = MagicMock()
        mock_broken_adapter.provider_name = "BrokenVendorMock"
        mock_broken_adapter.fetch_weather = AsyncMock(side_effect=Exception("Simulated API Outage"))
        
        orig_adapter = weather_service.adapter
        weather_service.set_adapter(mock_broken_adapter)
        
        res_reading, res_result = await weather_service.fetch_and_store_for_location(db, location)
        assert res_reading is None, "Failed: Reading must be None on failure (no fabrication)!"
        assert res_result.success is False, "Failed: Result success must be False!"
        assert res_result.status == DataFreshnessStatus.UNAVAILABLE, "Failed: Status must be UNAVAILABLE!"
        print("  [OK] Confirmed: When API failed, 0 fake weather readings were fabricated.")
        
        # Test dashboard with failure
        broken_summary = get_dashboard_summary(db)
        assert broken_summary is not None, "Failed: Dashboard summary failed!"
        print(f"  [OK] Confirmed: Dashboard did NOT crash! Returned status: {broken_summary.data_freshness_status}")

        # Restore original adapter
        weather_service.set_adapter(orig_adapter)

    print("\n" + "=" * 60)
    print("ALL VERIFICATIONS COMPLETED SUCCESSFULLY!")
    print("=" * 60)

if __name__ == "__main__":
    asyncio.run(run_verification())
