from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class AlertBase(BaseModel):
    threat_event_id: Optional[int] = None
    location_id: int
    severity: str  # LOW, MODERATE, HIGH, CRITICAL
    headline: str
    message: str
    recommended_action: Optional[str] = None
    status: str = "ACTIVE"  # ACTIVE, ACKNOWLEDGED, RESOLVED
    is_simulated: bool = False


class AlertCreate(AlertBase):
    pass


class AlertAcknowledgeRequest(BaseModel):
    operator_name: str
    notes: Optional[str] = None


class AlertResolveRequest(BaseModel):
    operator_name: str
    resolution_notes: str


class AlertResponse(AlertBase):
    id: int
    created_at: datetime
    acknowledged_at: Optional[datetime] = None
    acknowledged_by: Optional[str] = None
    resolved_at: Optional[datetime] = None
    resolution_notes: Optional[str] = None
    location_name: Optional[str] = None
    zone_code: Optional[str] = None

    class Config:
        from_attributes = True
