from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.services import risk_alert_service, fcm_service

router = APIRouter(tags=["Risk Alerts (Stage 7)"])


class DeviceTokenRegisterRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=300)
    location_id: Optional[int] = None


@router.get("/risk-alerts", response_model=List[Dict[str, Any]])
def get_risk_alerts(
    location_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """Recent estimated-flood-risk alerts (HIGH / VERY HIGH), newest first."""
    return risk_alert_service.get_risk_alerts(db, location_id=location_id, limit=limit)


@router.get("/risk-alerts/status", response_model=Dict[str, Any])
def get_risk_alert_status():
    """Active alert mechanism and thresholds. Core alerting works in-app regardless."""
    return risk_alert_service.get_alert_status()


@router.post("/notifications/register", response_model=Dict[str, Any])
def register_device_token(req: DeviceTokenRegisterRequest, db: Session = Depends(get_db)):
    """Registers a browser push token. Accepted only when Firebase is configured;
    the application remains fully functional with in-app alerts otherwise."""
    accepted = fcm_service.register_device_token(db, req.token, req.location_id)
    return {
        "success": True,
        "fcm_enabled": fcm_service.fcm_configured(),
        "token_registered": accepted,
        "message": (
            "Push token registered."
            if accepted
            else "Firebase not configured — in-app alerts remain active; token not stored."
        ),
    }
