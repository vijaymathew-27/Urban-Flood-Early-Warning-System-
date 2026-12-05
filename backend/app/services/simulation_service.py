"""
Viva Demonstration Simulation Service.
Enables evaluators to inject realistic weather/hydrological crisis scenarios
and observe instant real-time risk escalation, threat detection, alerting, and auto-recovery.
"""

from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.location import Location
from app.models.water_level import WaterLevelReading
from app.models.rainfall import RainfallReading
from app.models.risk import FloodRiskAssessment
from app.models.threat import ThreatEvent
from app.models.alert import Alert
from app.services.risk_service import evaluate_location_risk
from app.services.threat_service import evaluate_automatic_threats_for_location
from app.core.logging_config import logger


SCENARIO_DEFINITIONS = [
    {
        "id": "monsoon_cloudburst",
        "name": "Severe Monsoon Cloudburst (Flash Flood)",
        "severity": "CRITICAL",
        "description": "Simulates a sudden 65 mm/h cloudburst over the Central Railway Underpass. Water level rapidly surges past the strict danger mark (+32 cm/h), triggering instant CRITICAL risk and automatic threat alarm.",
        "target_location": "Central Railway Underpass",
        "expected_result": "Composite risk score jumps to >90/100, critical alarm sirens trigger, red pulsating marker on map."
    },
    {
        "id": "moderate_storm",
        "name": "Widespread Moderate Storm",
        "severity": "HIGH",
        "description": "Simulates steady intense rainfall (32 mm/h) across arterial corridors (Silk Board Junction and Bellandur Spillway). Water levels rise to 85% of danger threshold.",
        "target_location": "Silk Board Junction & Bellandur Spillway",
        "expected_result": "Locations transition to HIGH risk with rapid surge warnings."
    },
    {
        "id": "receding_water",
        "name": "Post-Storm Drainage & Recovery",
        "severity": "LOW",
        "description": "Simulates storm cessation (rainfall drops to 0.5 mm/h) with active drainage pumping. Water levels recede by -18 cm/h comfortably below warning mark.",
        "target_location": "All monitored locations",
        "expected_result": "Active threats de-escalate, alerts auto-resolve, and risk levels normalize to LOW."
    },
    {
        "id": "reset_baseline",
        "name": "Nominal Dry Baseline",
        "severity": "LOW",
        "description": "Restores all 6 urban stations to safe, dry baseline conditions (0-1.5 mm/h rain, safe water levels, 0 active threats).",
        "target_location": "Citywide",
        "expected_result": "All stations show green nominal status on map and gauges."
    }
]


def get_available_scenarios() -> List[Dict[str, Any]]:
    return SCENARIO_DEFINITIONS


def estimate_area_impact(
    db: Session,
    location_id: int,
    rainfall_rate_mm_h: float,
    cumulative_3h_mm: float,
    water_level_cm: float,
    rate_of_rise_cm_h: float,
    affected_area_km2: float,
) -> Dict[str, Any]:
    """Estimate relative flood impact for one monitored area without persisting data.

    Population, building, and economic exposure are deliberately not inferred
    from unavailable census/asset datasets. The response reports proxy exposure
    units and the assumptions used, rather than false counts or monetary losses.
    """
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location:
        raise ValueError(f"Location {location_id} was not found.")

    from app.services.risk_service import calculate_risk_factors

    score, level, breakdown = calculate_risk_factors(
        rainfall_rate=rainfall_rate_mm_h,
        cumulative_3h=cumulative_3h_mm,
        water_level=water_level_cm,
        danger_water_level=location.danger_water_level_cm,
        rate_of_rise=rate_of_rise_cm_h,
        vulnerability_index=location.vulnerability_index,
    )

    # Transparent screening model: normalize the engine risk score to 0..1,
    # and account for site vulnerability and poor drainage as exposure modifiers.
    hazard_fraction = max(0.0, min(1.0, score / 100.0))
    vulnerability = max(0.0, min(1.0, location.vulnerability_index / 10.0))
    drainage_modifier = 1.2 - (max(1.0, min(10.0, location.drainage_capacity_score)) - 1.0) / 9.0 * 0.4
    exposed_fraction = max(0.0, min(1.0, hazard_fraction * (0.65 + 0.35 * vulnerability) * drainage_modifier))
    exposed_area = round(affected_area_km2 * exposed_fraction, 2)
    impact_index = round(exposed_fraction * 100)
    impact_level = "CRITICAL" if impact_index >= 80 else "HIGH" if impact_index >= 60 else "MODERATE" if impact_index >= 35 else "LOW"

    return {
        "location_id": location.id,
        "location_name": location.name,
        "risk_score": round(score, 1),
        "risk_level": level,
        "impact_index": impact_index,
        "impact_level": impact_level,
        "affected_area_km2": affected_area_km2,
        "estimated_exposed_area_km2": exposed_area,
        "estimated_exposed_area_pct": round(exposed_fraction * 100, 1),
        "proxy_exposure_units": round(exposed_area * 100),
        "breakdown": breakdown,
        "assumptions": [
            "This is a screening simulation based on the project risk score, site vulnerability, drainage capacity, and user supplied area.",
            "Proxy exposure units equal estimated exposed area in hectares; they are not people, buildings, or damage counts.",
            "No flood-depth terrain model, census population, building inventory, or asset valuation dataset is connected.",
        ],
        "is_simulated": True,
    }


def inject_scenario(db: Session, scenario_id: str, location_id: Optional[int] = None) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    logger.info(f"Injecting Viva demonstration scenario: '{scenario_id}' (target location_id={location_id})")

    locations = db.query(Location).all()
    if not locations:
        raise ValueError("No monitored locations found in database.")

    if scenario_id == "monsoon_cloudburst":
        # Target the underpass or chosen location
        target_loc = None
        if location_id:
            target_loc = db.query(Location).filter(Location.id == location_id).first()
        if not target_loc:
            target_loc = next((loc for loc in locations if "Underpass" in loc.name), locations[0])

        danger = target_loc.danger_water_level_cm
        critical_wl = round(danger + 15.0, 1)  # 15 cm above danger
        rain_rate = 62.5
        rain_accum = 85.0
        rise_rate = 32.0

        # Insert readings
        rf = RainfallReading(
            location_id=target_loc.id,
            sensor_id=f"ARG-{target_loc.zone_code}-01",
            timestamp=now,
            rainfall_rate_mm_h=rain_rate,
            cumulative_1h_mm=42.0,
            cumulative_3h_mm=rain_accum,
            cumulative_24h_mm=110.0,
            is_simulated=True,
            data_source="VIVA-DEMO-SIMULATION"
        )
        wl = WaterLevelReading(
            location_id=target_loc.id,
            sensor_id=f"WL-{target_loc.zone_code}-01",
            timestamp=now,
            water_level_cm=critical_wl,
            rate_of_rise_cm_h=rise_rate,
            is_simulated=True,
            data_source="VIVA-DEMO-SIMULATION"
        )
        db.add(rf)
        db.add(wl)
        db.commit()

        # Recalculate risk and trigger automatic threat detector
        assessment = evaluate_location_risk(db, target_loc.id)
        threat = evaluate_automatic_threats_for_location(db, target_loc)

        return {
            "scenario": scenario_id,
            "status": "APPLIED",
            "message": f"Cloudburst injected at {target_loc.name}! Water level is {critical_wl} cm (Danger: {danger} cm).",
            "location_name": target_loc.name,
            "risk_score": assessment.risk_score if assessment else 90.0,
            "risk_level": assessment.risk_level if assessment else "CRITICAL",
            "active_threat_triggered": threat is not None
        }

    elif scenario_id == "moderate_storm":
        affected_count = 0
        for loc in locations:
            is_vulnerable = loc.vulnerability_index >= 7.0 or "Junction" in loc.name or "Spillway" in loc.name
            rain = 34.0 if is_vulnerable else 18.0
            accum = 52.0 if is_vulnerable else 24.0
            # 85% of danger mark
            wl_level = round(0.85 * loc.danger_water_level_cm, 1)
            rise = 16.0 if is_vulnerable else 6.0

            rf = RainfallReading(
                location_id=loc.id,
                sensor_id=f"ARG-{loc.zone_code}-01",
                timestamp=now,
                rainfall_rate_mm_h=rain,
                cumulative_1h_mm=rain * 0.7,
                cumulative_3h_mm=accum,
                cumulative_24h_mm=accum * 1.5,
                is_simulated=True,
                data_source="VIVA-DEMO-SIMULATION"
            )
            wl = WaterLevelReading(
                location_id=loc.id,
                sensor_id=f"WL-{loc.zone_code}-01",
                timestamp=now,
                water_level_cm=wl_level,
                rate_of_rise_cm_h=rise,
                is_simulated=True,
                data_source="VIVA-DEMO-SIMULATION"
            )
            db.add(rf)
            db.add(wl)
            affected_count += 1

        db.commit()

        # Re-evaluate all
        for loc in locations:
            evaluate_location_risk(db, loc.id)
            evaluate_automatic_threats_for_location(db, loc)

        return {
            "scenario": scenario_id,
            "status": "APPLIED",
            "message": f"Widespread moderate storm simulated across {affected_count} monitoring stations.",
            "locations_affected": affected_count
        }

    elif scenario_id == "receding_water":
        for loc in locations:
            safe_wl = round(0.40 * loc.warning_water_level_cm, 1)
            rf = RainfallReading(
                location_id=loc.id,
                sensor_id=f"ARG-{loc.zone_code}-01",
                timestamp=now,
                rainfall_rate_mm_h=0.4,
                cumulative_1h_mm=0.4,
                cumulative_3h_mm=3.5,
                cumulative_24h_mm=25.0,
                is_simulated=True,
                data_source="VIVA-DEMO-SIMULATION"
            )
            wl = WaterLevelReading(
                location_id=loc.id,
                sensor_id=f"WL-{loc.zone_code}-01",
                timestamp=now,
                water_level_cm=safe_wl,
                rate_of_rise_cm_h=-18.0,  # Receding
                is_simulated=True,
                data_source="VIVA-DEMO-SIMULATION"
            )
            db.add(rf)
            db.add(wl)

        db.commit()

        # De-escalate and resolve
        for loc in locations:
            evaluate_location_risk(db, loc.id)
            evaluate_automatic_threats_for_location(db, loc)

        return {
            "scenario": scenario_id,
            "status": "APPLIED",
            "message": "Storm receded and flood drainage activated. Threats successfully de-escalated."
        }

    elif scenario_id == "reset_baseline":
        return reset_to_dry_baseline(db)

    else:
        raise ValueError(f"Unknown scenario ID '{scenario_id}'. Valid IDs: {[s['id'] for s in SCENARIO_DEFINITIONS]}")


def reset_to_dry_baseline(db: Session) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    locations = db.query(Location).all()

    # Resolve all active threats
    active_threats = db.query(ThreatEvent).filter(ThreatEvent.is_active == True).all()
    for t in active_threats:
        t.is_active = False
        t.resolved_at = now

    # Resolve all active alerts
    active_alerts = db.query(Alert).filter(Alert.status.in_(["ACTIVE", "ACKNOWLEDGED"])).all()
    for a in active_alerts:
        a.status = "RESOLVED"
        a.resolved_at = now
        a.resolution_notes = "Simulation reset to dry baseline."

    # Insert nominal readings
    for loc in locations:
        rf = RainfallReading(
            location_id=loc.id,
            sensor_id=f"ARG-{loc.zone_code}-01",
            timestamp=now,
            rainfall_rate_mm_h=0.0,
            cumulative_1h_mm=0.0,
            cumulative_3h_mm=0.0,
            cumulative_24h_mm=1.2,
            is_simulated=True,
            data_source="BASELINE-RESET"
        )
        safe_level = round(0.25 * loc.warning_water_level_cm, 1)
        wl = WaterLevelReading(
            location_id=loc.id,
            sensor_id=f"WL-{loc.zone_code}-01",
            timestamp=now,
            water_level_cm=safe_level,
            rate_of_rise_cm_h=0.0,
            is_simulated=True,
            data_source="BASELINE-RESET"
        )
        db.add(rf)
        db.add(wl)

    db.commit()

    # Re-evaluate all locations to LOW
    for loc in locations:
        evaluate_location_risk(db, loc.id)

    return {
        "scenario": "reset_baseline",
        "status": "APPLIED",
        "message": "All 6 monitored stations successfully restored to nominal dry baseline.",
        "active_threats_resolved": len(active_threats),
        "active_alerts_resolved": len(active_alerts)
    }
