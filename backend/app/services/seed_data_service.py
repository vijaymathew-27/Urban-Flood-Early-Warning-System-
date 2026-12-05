import json
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.location import Location
from app.models.weather import WeatherReading
from app.models.rainfall import RainfallReading
from app.models.water_level import WaterLevelReading
from app.models.risk import FloodRiskAssessment
from app.models.threat import ThreatEvent
from app.models.alert import Alert
from app.models.system_event import SystemEvent
from app.models.user import User
from app.core.logging_config import logger

DEMO_TAG = "DEMO / SIMULATED DATASET"


def seed_initial_demo_data(db: Session):
    """Populates initial demo locations and simulated sensor feeds if database is empty."""
    existing_count = db.query(Location).count()
    if existing_count > 0:
        logger.info(f"Database already contains {existing_count} locations. Skipping seed.")
        return

    logger.info("Seeding initial demonstration locations and simulated telemetry...")

    # Seed Admin / Operator User
    admin_user = User(
        username="operator",
        email="operator@urbanflood.local",
        hashed_password="demo_hashed_password",
        full_name="Emergency Response Duty Officer",
        role="OPERATOR"
    )
    db.add(admin_user)

    # 6 Urban Monitoring Locations
    locations_data = [
        {
            "name": "Central Railway Underpass",
            "zone_code": "ZN-CTR-01",
            "latitude": 12.9716,
            "longitude": 77.5946,
            "elevation_m": 890.5,
            "drainage_capacity_score": 3.0,
            "vulnerability_index": 9.0,
            "warning_water_level_cm": 70.0,
            "danger_water_level_cm": 110.0,
            "description": "Deep vehicular subway prone to rapid flash pooling during high precipitation."
        },
        {
            "name": "South Lake Spillway Basin",
            "zone_code": "ZN-STH-02",
            "latitude": 12.9352,
            "longitude": 77.6245,
            "elevation_m": 875.0,
            "drainage_capacity_score": 4.5,
            "vulnerability_index": 7.5,
            "warning_water_level_cm": 140.0,
            "danger_water_level_cm": 200.0,
            "description": "Downstream lake discharge outlet adjacent to dense residential zone."
        },
        {
            "name": "Tech Corridor Arterial Drain",
            "zone_code": "ZN-EST-03",
            "latitude": 12.9850,
            "longitude": 77.7260,
            "elevation_m": 910.0,
            "drainage_capacity_score": 6.0,
            "vulnerability_index": 6.0,
            "warning_water_level_cm": 90.0,
            "danger_water_level_cm": 150.0,
            "description": "Commercial IT corridor channel with heavy runoff from impermeable surfaces."
        },
        {
            "name": "Old City Market Culvert",
            "zone_code": "ZN-WST-04",
            "latitude": 12.9660,
            "longitude": 77.5700,
            "elevation_m": 885.0,
            "drainage_capacity_score": 3.5,
            "vulnerability_index": 8.5,
            "warning_water_level_cm": 60.0,
            "danger_water_level_cm": 95.0,
            "description": "Heritage masonry stormwater channel susceptible to urban silt obstruction."
        },
        {
            "name": "Northern Ring Road Junction",
            "zone_code": "ZN-NTH-05",
            "latitude": 13.0358,
            "longitude": 77.5970,
            "elevation_m": 930.0,
            "drainage_capacity_score": 7.0,
            "vulnerability_index": 4.0,
            "warning_water_level_cm": 50.0,
            "danger_water_level_cm": 85.0,
            "description": "Grade separator with lateral natural slope drainage; lower flood susceptibility."
        },
        {
            "name": "Riverfront Lowland Settlement",
            "zone_code": "ZN-RIV-06",
            "latitude": 12.9100,
            "longitude": 77.5600,
            "elevation_m": 860.0,
            "drainage_capacity_score": 2.5,
            "vulnerability_index": 9.5,
            "warning_water_level_cm": 180.0,
            "danger_water_level_cm": 260.0,
            "description": "Low-lying floodplain settlement vulnerable to compound river swelling."
        }
    ]

    db_locations = []
    for loc_data in locations_data:
        loc = Location(**loc_data)
        db.add(loc)
        db_locations.append(loc)

    db.flush()  # assign IDs

    now = datetime.now(timezone.utc)

    # Simulated Sensor Values (Underpass has elevated risk to demonstrate threat detection)
    sensor_profiles = [
        # Underpass: HIGH RISK (elevated water, moderate rain, active advisory)
        {
            "loc_idx": 0,
            "temp": 23.5, "humidity": 94.0, "precip": 18.0, "rain_rate": 32.0, "cond": "Thunderstorm",
            "water_level": 88.5, "rise_rate": 18.2, "risk_score": 74.5, "risk_level": "HIGH",
            "has_threat": True, "threat_type": "RAPID_SURGE_DETECTED", "threat_sev": "HIGH",
            "threat_msg": "Rapid water level rise (+18.2 cm/h) at Central Underpass approaching danger mark."
        },
        # South Lake: MODERATE RISK
        {
            "loc_idx": 1,
            "temp": 24.1, "humidity": 88.0, "precip": 8.0, "rain_rate": 14.0, "cond": "Moderate Rain",
            "water_level": 148.0, "rise_rate": 6.5, "risk_score": 52.0, "risk_level": "MODERATE",
            "has_threat": False
        },
        # Tech Corridor: LOW RISK
        {
            "loc_idx": 2,
            "temp": 25.0, "humidity": 82.0, "precip": 4.0, "rain_rate": 6.5, "cond": "Light Rain",
            "water_level": 62.0, "rise_rate": 2.0, "risk_score": 28.5, "risk_level": "LOW",
            "has_threat": False
        },
        # Old City Culvert: MODERATE RISK
        {
            "loc_idx": 3,
            "temp": 24.5, "humidity": 89.0, "precip": 10.0, "rain_rate": 18.0, "cond": "Moderate Rain",
            "water_level": 58.0, "rise_rate": 8.0, "risk_score": 54.0, "risk_level": "MODERATE",
            "has_threat": False
        },
        # Northern Ring Road: LOW RISK
        {
            "loc_idx": 4,
            "temp": 25.4, "humidity": 78.0, "precip": 1.0, "rain_rate": 2.0, "cond": "Partly Cloudy",
            "water_level": 25.0, "rise_rate": 0.5, "risk_score": 15.0, "risk_level": "LOW",
            "has_threat": False
        },
        # Riverfront Lowland: HIGH RISK (elevated water level)
        {
            "loc_idx": 5,
            "temp": 23.8, "humidity": 92.0, "precip": 15.0, "rain_rate": 24.0, "cond": "Heavy Rain",
            "water_level": 215.0, "rise_rate": 12.0, "risk_score": 71.0, "risk_level": "HIGH",
            "has_threat": True, "threat_type": "WATER_LEVEL_WARNING_EXCEEDED", "threat_sev": "HIGH",
            "threat_msg": "Water level reached 215cm (warning mark 180cm) in low-lying floodplain."
        },
    ]

    for p in sensor_profiles:
        loc = db_locations[p["loc_idx"]]

        # Generate 6 hours of simulated timeseries for trend charts
        for hours_ago in range(6, -1, -1):
            t_stamp = now - timedelta(hours=hours_ago)
            # Interpolate a gentle rise to current value
            ratio = (6 - hours_ago) / 6.0
            historical_water = round(p["water_level"] * (0.6 + 0.4 * ratio), 1)
            historical_rain = round(p["rain_rate"] * (0.4 + 0.6 * ratio), 1)

            w_reading = WeatherReading(
                location_id=loc.id,
                timestamp=t_stamp,
                temperature_c=p["temp"],
                humidity_pct=p["humidity"],
                precipitation_mm=round(historical_rain * 0.5, 1),
                rain_rate_mm_h=historical_rain,
                wind_speed_kmh=14.5,
                weather_condition=p["cond"],
                is_simulated=True,
                data_source=DEMO_TAG
            )
            db.add(w_reading)

            r_reading = RainfallReading(
                location_id=loc.id,
                sensor_id=f"ARG-{loc.zone_code}",
                timestamp=t_stamp,
                rainfall_rate_mm_h=historical_rain,
                cumulative_1h_mm=round(historical_rain * 0.8, 1),
                cumulative_3h_mm=round(historical_rain * 2.1, 1),
                cumulative_24h_mm=round(historical_rain * 4.5, 1),
                sensor_status="ONLINE",
                is_simulated=True,
                data_source=DEMO_TAG
            )
            db.add(r_reading)

            wl_reading = WaterLevelReading(
                location_id=loc.id,
                sensor_id=f"WLS-{loc.zone_code}",
                timestamp=t_stamp,
                water_level_cm=historical_water,
                rate_of_rise_cm_h=p["rise_rate"],
                battery_pct=96,
                sensor_status="ONLINE",
                is_simulated=True,
                data_source=DEMO_TAG
            )
            db.add(wl_reading)

        # Risk assessment for current state
        breakdown_dict = {
            "rainfall_intensity_factor": round(min(100.0, (p["rain_rate"] / 50.0) * 100), 1),
            "water_level_factor": round(min(100.0, (p["water_level"] / loc.danger_water_level_cm) * 100), 1),
            "rise_rate_factor": round(min(100.0, (max(0.0, p["rise_rate"]) / 30.0) * 100), 1),
            "vulnerability_factor": loc.vulnerability_index * 10.0,
        }

        risk_record = FloodRiskAssessment(
            location_id=loc.id,
            timestamp=now,
            risk_score=p["risk_score"],
            risk_level=p["risk_level"],
            rainfall_factor=breakdown_dict["rainfall_intensity_factor"],
            rain_accum_factor=round(min(100.0, (p["rain_rate"] * 1.5)), 1),
            water_level_factor=breakdown_dict["water_level_factor"],
            rise_rate_factor=breakdown_dict["rise_rate_factor"],
            vulnerability_factor=breakdown_dict["vulnerability_factor"],
            factors_json=json.dumps(breakdown_dict),
            is_simulated=True,
            data_source=DEMO_TAG
        )
        db.add(risk_record)

        # Threat and Alert if triggered
        if p.get("has_threat"):
            threat = ThreatEvent(
                location_id=loc.id,
                threat_type=p["threat_type"],
                severity=p["threat_sev"],
                trigger_reason=p["threat_msg"],
                initial_risk_score=p["risk_score"],
                peak_water_level_cm=p["water_level"],
                is_active=True,
                detected_at=now - timedelta(minutes=15),
                is_simulated=True
            )
            db.add(threat)
            db.flush()

            alert = Alert(
                threat_event_id=threat.id,
                location_id=loc.id,
                severity=p["threat_sev"],
                headline=f"THREAT ADVISORY: {loc.name}",
                message=p["threat_msg"],
                recommended_action="Deploy traffic diversion barricades and activate auxiliary drainage pumps.",
                status="ACTIVE",
                created_at=now - timedelta(minutes=15),
                is_simulated=True
            )
            db.add(alert)

    # Initial system event
    sys_event = SystemEvent(
        event_type="SYSTEM_INITIALIZATION",
        severity="INFO",
        source_module="INGESTION",
        message="Urban Flood Early Warning System initialized with demonstration dataset."
    )
    db.add(sys_event)

    db.commit()
    logger.info("Demo dataset seeding completed successfully.")
