from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.risk import RiskCalculationInput, FloodRiskAssessmentResponse
from app.services import risk_service, location_service

router = APIRouter(prefix="/risk", tags=["Flood Risk Engine"])


@router.get("", response_model=List[FloodRiskAssessmentResponse])
def get_risk_assessments(
    location_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """Get current flood risk assessments with factor contribution breakdowns."""
    return risk_service.get_latest_risk_assessments(db, location_id=location_id)


@router.get("/model-info")
def get_ml_model_info():
    """Returns Machine Learning model metadata, training accuracy, and feature importances."""
    from app.ml import ml_predictor
    return {
        "success": True,
        "data": ml_predictor.get_metadata()
    }


@router.post("/estimate")
def estimate_flood_risk(payload: dict):
    """Stage 5: Dedicated rule-based Estimated Flood Risk calculation service (riskEngine)."""
    from app.services.risk_engine import riskEngine
    curr_rf = float(payload.get("current_rainfall") or payload.get("rainfall") or 0.0)
    fc_rf = float(payload.get("forecast_rainfall") or payload.get("forecast") or 0.0)
    hum = float(payload.get("humidity") or 50.0)
    cond = str(payload.get("weather_condition") or payload.get("condition") or "Clear")
    return riskEngine.calculate_estimated_flood_risk(curr_rf, fc_rf, hum, cond)


@router.get("/estimate")
def estimate_flood_risk_get(
    rainfall: float = 0.0,
    forecast: float = 0.0,
    humidity: float = 50.0,
    condition: str = "Clear"
):
    """Stage 5: Dedicated rule-based Estimated Flood Risk calculation service (riskEngine)."""
    from app.services.risk_engine import riskEngine
    return riskEngine.calculate_estimated_flood_risk(rainfall, forecast, humidity, condition)



@router.post("/calculate")
def calculate_what_if_risk(input_data: RiskCalculationInput):
    """
    On-demand What-If scenario calculator.
    Allows testing hypothetical rainfall, water levels, and surge rates without saving to DB.
    """
    score, level, breakdown = risk_service.calculate_risk_factors(
        rainfall_rate=input_data.rainfall_rate_mm_h,
        cumulative_3h=input_data.cumulative_3h_mm,
        water_level=input_data.water_level_cm,
        danger_water_level=input_data.danger_water_level_cm,
        rate_of_rise=input_data.rate_of_rise_cm_h,
        vulnerability_index=input_data.vulnerability_index
    )
    return {
        "calculated_risk_score": score,
        "risk_level": level,
        "breakdown": breakdown
    }


@router.post("/evaluate/{location_id}", response_model=FloodRiskAssessmentResponse)
def force_evaluate_location(location_id: int, db: Session = Depends(get_db)):
    """Force run risk assessment algorithm for a specific location."""
    assessment = risk_service.evaluate_location_risk(db, location_id)
    if not assessment:
        raise HTTPException(status_code=404, detail="Location not found")
    
    loc = location_service.get_location_by_id(db, location_id)
    return FloodRiskAssessmentResponse(
        id=assessment.id,
        location_id=assessment.location_id,
        location_name=loc.name if loc else None,
        timestamp=assessment.timestamp,
        risk_score=assessment.risk_score,
        risk_level=assessment.risk_level,
        rainfall_factor=assessment.rainfall_factor,
        rain_accum_factor=assessment.rain_accum_factor,
        water_level_factor=assessment.water_level_factor,
        rise_rate_factor=assessment.rise_rate_factor,
        vulnerability_factor=assessment.vulnerability_factor,
        factors_json=assessment.factors_json,
        is_simulated=assessment.is_simulated,
        data_source=assessment.data_source
    )
