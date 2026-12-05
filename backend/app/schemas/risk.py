from pydantic import BaseModel, Field
from typing import Optional, Dict, Any
from datetime import datetime


class RiskCalculationInput(BaseModel):
    rainfall_rate_mm_h: float = Field(..., ge=0.0)
    cumulative_3h_mm: float = Field(0.0, ge=0.0)
    water_level_cm: float = Field(..., ge=0.0)
    danger_water_level_cm: float = Field(100.0, gt=0.0)
    rate_of_rise_cm_h: float = 0.0
    vulnerability_index: float = Field(5.0, ge=1.0, le=10.0)


class FloodRiskAssessmentResponse(BaseModel):
    id: Optional[int] = None
    location_id: int
    location_name: Optional[str] = None
    timestamp: datetime
    risk_score: float
    risk_level: str  # LOW, MODERATE, HIGH, CRITICAL
    rainfall_factor: float
    rain_accum_factor: float
    water_level_factor: float
    rise_rate_factor: float
    vulnerability_factor: float
    factors_json: Optional[str] = None
    breakdown: Optional[Dict[str, Any]] = None
    is_simulated: bool = False
    data_source: str = "RISK-ENGINE-EVALUATION"

    class Config:
        from_attributes = True
