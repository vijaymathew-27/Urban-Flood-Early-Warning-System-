from typing import List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.threat import ThreatEvent
from app.models.location import Location
from app.models.water_level import WaterLevelReading
from app.models.rainfall import RainfallReading
from app.models.weather import WeatherReading
from app.models.risk import FloodRiskAssessment
from app.schemas.threat import ThreatEventResponse
from app.core.logging_config import logger
from app.risk_engine import EnvironmentalObservation, LocationProfile, ThreatDetector

# Shared detector instance; thresholds come from risk_config.yaml.
_threat_detector = ThreatDetector()


def get_threats(
    db: Session,
    active_only: bool = True,
    location_id: Optional[int] = None
) -> List[ThreatEventResponse]:
    query = db.query(ThreatEvent).join(Location)
    if active_only:
        query = query.filter(ThreatEvent.is_active == True)
    if location_id:
        query = query.filter(ThreatEvent.location_id == location_id)

    threats = query.order_by(ThreatEvent.detected_at.desc()).all()
    results = []
    for t in threats:
        resp = ThreatEventResponse(
            id=t.id,
            location_id=t.location_id,
            threat_type=t.threat_type,
            severity=t.severity,
            trigger_reason=t.trigger_reason,
            initial_risk_score=t.initial_risk_score,
            peak_water_level_cm=t.peak_water_level_cm,
            is_active=t.is_active,
            is_simulated=t.is_simulated,
            detected_at=t.detected_at,
            resolved_at=t.resolved_at,
            created_at=t.created_at,
            location_name=t.location.name if t.location else None,
            zone_code=t.location.zone_code if t.location else None,
        )
        results.append(resp)
    return results


def evaluate_automatic_threats_for_location(db: Session, location: Location) -> Optional[ThreatEvent]:
    """Evaluates compound threshold rules and flags threat events automatically."""
    latest_wl = (
        db.query(WaterLevelReading)
        .filter(WaterLevelReading.location_id == location.id)
        .order_by(WaterLevelReading.timestamp.desc())
        .first()
    )
    latest_rf = (
        db.query(RainfallReading)
        .filter(RainfallReading.location_id == location.id)
        .order_by(RainfallReading.timestamp.desc())
        .first()
    )
    latest_weather = (
        db.query(WeatherReading)
        .filter(WeatherReading.location_id == location.id)
        .order_by(WeatherReading.timestamp.desc())
        .first()
    )
    latest_risk = (
        db.query(FloodRiskAssessment)
        .filter(FloodRiskAssessment.location_id == location.id)
        .order_by(FloodRiskAssessment.timestamp.desc())
        .first()
    )

    if not latest_wl and not latest_rf and not latest_weather:
        return None

    # Compute effective rainfall rate incorporating live weather API
    effective_rain = latest_rf.rainfall_rate_mm_h if latest_rf else None
    if latest_weather and (latest_weather.rain_rate_mm_h or latest_weather.precipitation_mm):
        w_rain = latest_weather.rain_rate_mm_h if latest_weather.rain_rate_mm_h > 0 else latest_weather.precipitation_mm
        if effective_rain is not None:
            effective_rain = max(effective_rain, w_rain)
        else:
            effective_rain = w_rain

    risk_score = latest_risk.risk_score if latest_risk else None

    detection = _threat_detector.evaluate(
        EnvironmentalObservation(
            rainfall_rate_mm_h=effective_rain,
            water_level_cm=latest_wl.water_level_cm if latest_wl else None,
            rate_of_rise_cm_h=latest_wl.rate_of_rise_cm_h if latest_wl else None,
            weather_condition=latest_weather.weather_condition if latest_weather else None,
        ),
        LocationProfile(
            location_id=location.id,
            name=location.name,
            vulnerability_index=location.vulnerability_index,
            warning_water_level_cm=location.warning_water_level_cm,
            danger_water_level_cm=location.danger_water_level_cm,
        ),
        risk_score=risk_score,
    )

    water_level = latest_wl.water_level_cm if latest_wl else None

    threat_triggered = detection.triggered
    threat_type = detection.threat_type
    severity = detection.severity.value
    trigger_reason = detection.trigger_reason

    # Check for existing active threat for this location
    active_threat = (
        db.query(ThreatEvent)
        .filter(ThreatEvent.location_id == location.id, ThreatEvent.is_active == True)
        .first()
    )

    if threat_triggered:
        if not active_threat:
            logger.info(f"Triggering new {severity} threat for {location.name}: {trigger_reason}")
            new_threat = ThreatEvent(
                location_id=location.id,
                threat_type=threat_type,
                severity=severity,
                trigger_reason=trigger_reason,
                initial_risk_score=risk_score if risk_score is not None else 0.0,
                peak_water_level_cm=water_level if water_level is not None else 0.0,
                is_active=True,
                is_simulated=True,
                detected_at=datetime.now(timezone.utc)
            )
            db.add(new_threat)
            db.commit()
            db.refresh(new_threat)

            # Automatically dispatch alert
            from app.services.alert_service import create_alert_from_threat
            create_alert_from_threat(db, new_threat, location)
            return new_threat
        else:
            # Update peak water level if higher
            if water_level is not None and water_level > (active_threat.peak_water_level_cm or 0.0):
                active_threat.peak_water_level_cm = water_level
                db.commit()
            return active_threat
    else:
        # De-escalate: water level receded below the recovery margin and is no
        # longer rising (condition evaluated by ThreatDetector).
        if active_threat and detection.deescalate:
            logger.info(f"De-escalating threat for {location.name}. Water level safely receded.")
            active_threat.is_active = False
            active_threat.resolved_at = datetime.now(timezone.utc)
            db.commit()

            from app.services.alert_service import auto_resolve_alerts_for_threat
            auto_resolve_alerts_for_threat(db, active_threat.id)

    return None
