from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class ThreatEventBase(BaseModel):
    location_id: int
    threat_type: str
    severity: str  # LOW, MODERATE, HIGH, CRITICAL
    trigger_reason: str
    initial_risk_score: float
    peak_water_level_cm: float
    is_active: bool = True
    is_simulated: bool = False


class ThreatEventCreate(ThreatEventBase):
    detected_at: Optional[datetime] = None


class ThreatEventResponse(ThreatEventBase):
    id: int
    detected_at: datetime
    resolved_at: Optional[datetime] = None
    created_at: datetime
    location_name: Optional[str] = None
    zone_code: Optional[str] = None

    class Config:
        from_attributes = True
