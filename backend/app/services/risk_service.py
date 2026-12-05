import json
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.risk import FloodRiskAssessment
from app.models.location import Location
from app.models.water_level import WaterLevelReading
from app.models.rainfall import RainfallReading
from app.models.weather import WeatherReading
from app.schemas.risk import FloodRiskAssessmentResponse
from app.ml import ml_predictor
from app.risk_engine import (
    EnvironmentalObservation,
    FloodRiskEngine,
    LocationProfile,
    RiskAssessmentResult,
)
from app.services import risk_alert_service, risk_history_service
from app.core.logging_config import logger

# Shared engine instance; thresholds come from risk_config.yaml.
_risk_engine = FloodRiskEngine(ml_predictor=ml_predictor.predict_risk)


def _breakdown(result: RiskAssessmentResult) -> Dict[str, Any]:
    """Flatten a structured engine result into the breakdown dict.

    Legacy keys (…_factor, weights, ml_*) are kept for the What-If calculator
    UI and dashboard; the structured fields carry the engine's explanation,
    contributing factors and data-quality indicator.
    """
    f = result.factors
    breakdown: Dict[str, Any] = {
        # Legacy numeric factor keys consumed by the What-If calculator UI.
        "rainfall_intensity_factor": round(f["rainfall_intensity"].value, 1),
        "rain_accumulation_factor": round(f["rainfall_accumulation"].value, 1),
        "water_level_factor": round(f["water_level"].value, 1),
        "rise_rate_factor": round(f["rise_rate"].value, 1),
        "vulnerability_factor": round(f["vulnerability"].value, 1),
        "weights": {
            "intensity": f["rainfall_intensity"].base_weight,
            "accumulation": f["rainfall_accumulation"].base_weight,
            "water_level": f["water_level"].base_weight,
            "rise_rate": f["rise_rate"].base_weight,
            "vulnerability": f["vulnerability"].base_weight,
        },
        "ml_inference": result.ml_inference,
        "ml_predicted_level": (result.ml_inference or {}).get("predicted_level"),
        "ml_confidence_pct": (result.ml_inference or {}).get("confidence_pct", 0.0),
        # Structured engine result.
        "risk_level": result.risk_level.value,
        "contributing_factors": result.contributing_factors,
        "explanation": result.explanation,
        "recommended_action": result.recommended_action,
        "confidence": round(result.confidence, 3),
        "data_quality": result.data_quality.value,
        "factors_detail": {
            name: {
                "observed": factor.observed,
                "value": round(factor.value, 1),
                "effective_weight": round(factor.effective_weight, 4),
                "contribution": round(factor.contribution, 1),
                "note": factor.note,
            }
            for name, factor in f.items()
        },
        "disclaimer": result.disclaimer,
    }
    return breakdown


def calculate_risk_factors(
    rainfall_rate: float,
    cumulative_3h: float,
    water_level: float,
    danger_water_level: float,
    rate_of_rise: float,
    vulnerability_index: float
):
    """What-If style calculation. Returns the (score, level, breakdown) tuple
    consumed by the /risk/calculate API endpoint; delegates to FloodRiskEngine."""
    result = _risk_engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=rainfall_rate,
            cumulative_3h_mm=cumulative_3h,
            water_level_cm=water_level,
            rate_of_rise_cm_h=rate_of_rise,
        ),
        LocationProfile(
            danger_water_level_cm=danger_water_level,
            vulnerability_index=vulnerability_index,
        ),
    )
    return result.risk_score, result.risk_level.value, _breakdown(result)


def evaluate_location_risk(db: Session, location_id: int) -> Optional[FloodRiskAssessment]:
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location:
        return None

    latest_wl = (
        db.query(WaterLevelReading)
        .filter(WaterLevelReading.location_id == location_id)
        .order_by(WaterLevelReading.timestamp.desc())
        .first()
    )
    latest_rf = (
        db.query(RainfallReading)
        .filter(RainfallReading.location_id == location_id)
        .order_by(RainfallReading.timestamp.desc())
        .first()
    )
    latest_weather = (
        db.query(WeatherReading)
        .filter(WeatherReading.location_id == location_id)
        .order_by(WeatherReading.timestamp.desc())
        .first()
    )

    # Determine effective rainfall rate from sensors and external weather API
    effective_rainfall_rate: Optional[float] = None
    if latest_weather and (latest_weather.rain_rate_mm_h is not None or latest_weather.precipitation_mm is not None):
        weather_rain = latest_weather.rain_rate_mm_h if latest_weather.rain_rate_mm_h > 0 else latest_weather.precipitation_mm
        if latest_rf and latest_rf.rainfall_rate_mm_h is not None:
            # If weather reading is live (real API), prioritize it, or use the higher intensity
            if not latest_weather.is_simulated or latest_weather.timestamp >= latest_rf.timestamp:
                effective_rainfall_rate = max(weather_rain, latest_rf.rainfall_rate_mm_h) if weather_rain > 0 else latest_rf.rainfall_rate_mm_h
            else:
                effective_rainfall_rate = latest_rf.rainfall_rate_mm_h
        else:
            effective_rainfall_rate = weather_rain
    elif latest_rf:
        effective_rainfall_rate = latest_rf.rainfall_rate_mm_h

    # Calculate 3-hour precipitation accumulation incorporating weather readings
    effective_cumulative_3h: Optional[float] = latest_rf.cumulative_3h_mm if latest_rf else None
    if latest_weather:
        now_ts = latest_weather.timestamp
        if now_ts.tzinfo is None:
            now_ts = now_ts.replace(tzinfo=timezone.utc)
        cutoff = now_ts - timedelta(hours=3)
        recent_weather = (
            db.query(WeatherReading)
            .filter(WeatherReading.location_id == location_id, WeatherReading.timestamp >= cutoff)
            .all()
        )
        if recent_weather:
            weather_accum = sum(r.precipitation_mm or 0.0 for r in recent_weather)
            if weather_accum > 0:
                effective_cumulative_3h = max(effective_cumulative_3h or 0.0, weather_accum)

    result = _risk_engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=effective_rainfall_rate,
            cumulative_3h_mm=effective_cumulative_3h,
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
            drainage_capacity_score=location.drainage_capacity_score,
        ),
    )

    breakdown = _breakdown(result)
    if latest_weather:
        breakdown["weather_observation"] = {
            "condition": latest_weather.weather_condition,
            "temperature_c": latest_weather.temperature_c,
            "humidity_pct": latest_weather.humidity_pct,
            "precipitation_mm": latest_weather.precipitation_mm,
            "rain_rate_mm_h": latest_weather.rain_rate_mm_h,
            "wind_speed_kmh": latest_weather.wind_speed_kmh,
            "data_source": latest_weather.data_source,
            "is_simulated": latest_weather.is_simulated,
            "timestamp": latest_weather.timestamp.isoformat() if latest_weather.timestamp else None,
        }

    is_simulated = latest_weather.is_simulated if latest_weather else True
    data_source = (
        f"RISK-ENGINE ({latest_weather.data_source})"
        if (latest_weather and not latest_weather.is_simulated)
        else "AUTOMATED-RISK-ENGINE"
    )

    assessment = FloodRiskAssessment(
        location_id=location.id,
        timestamp=result.timestamp,
        risk_score=result.risk_score,
        risk_level=result.risk_level.value,
        rainfall_factor=breakdown["rainfall_intensity_factor"],
        rain_accum_factor=breakdown["rain_accumulation_factor"],
        water_level_factor=breakdown["water_level_factor"],
        rise_rate_factor=breakdown["rise_rate_factor"],
        vulnerability_factor=breakdown["vulnerability_factor"],
        factors_json=json.dumps(breakdown),
        is_simulated=is_simulated,
        data_source=data_source
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    # Stage 8 — persist this assessment to risk history. Failures must never
    # break the risk pipeline itself.
    try:
        risk_history_service.record_history_point(
            db,
            location=location,
            risk_score=result.risk_score,
            risk_level=result.risk_level.value,
            rainfall_mm_h=effective_rainfall_rate,
        )
    except Exception as history_err:
        logger.error(f"Risk history recording failed for {location.name}: {history_err}")

    # Stage 7 — dispatch estimated-risk alerts (HIGH / VERY HIGH) on severity crossings.
    # Failures here must never break the risk pipeline itself.
    try:
        risk_alert_service.evaluate_risk_alert(
            db,
            location_id=location.id,
            location_name=location.name,
            risk_score=result.risk_score,
            contributing_factors=result.contributing_factors,
        )
    except Exception as alert_err:
        logger.error(f"Risk alert evaluation failed for {location.name}: {alert_err}")

    return assessment


def get_latest_risk_assessments(db: Session, location_id: Optional[int] = None) -> List[FloodRiskAssessmentResponse]:
    locations = db.query(Location).all() if not location_id else db.query(Location).filter(Location.id == location_id).all()
    results = []
    for loc in locations:
        latest = (
            db.query(FloodRiskAssessment)
            .filter(FloodRiskAssessment.location_id == loc.id)
            .order_by(FloodRiskAssessment.timestamp.desc())
            .first()
        )
        if latest:
            breakdown_dict = {}
            if latest.factors_json:
                try:
                    breakdown_dict = json.loads(latest.factors_json)
                except Exception:
                    pass

            resp = FloodRiskAssessmentResponse(
                id=latest.id,
                location_id=latest.location_id,
                location_name=loc.name,
                timestamp=latest.timestamp,
                risk_score=latest.risk_score,
                risk_level=latest.risk_level,
                rainfall_factor=latest.rainfall_factor,
                rain_accum_factor=latest.rain_accum_factor,
                water_level_factor=latest.water_level_factor,
                rise_rate_factor=latest.rise_rate_factor,
                vulnerability_factor=latest.vulnerability_factor,
                factors_json=latest.factors_json,
                breakdown=breakdown_dict,
                is_simulated=latest.is_simulated,
                data_source=latest.data_source
            )
            results.append(resp)
    return results
