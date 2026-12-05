from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.threat import ThreatEventResponse
from app.services import threat_service, location_service

router = APIRouter(prefix="/threats", tags=["Automatic Threat Detector"])


@router.get("", response_model=List[ThreatEventResponse])
def get_threats(
    active_only: bool = True,
    location_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """Query currently detected flood threats or historical threat log."""
    return threat_service.get_threats(db, active_only=active_only, location_id=location_id)


@router.post("/evaluate/{location_id}")
def force_threat_evaluation(location_id: int, db: Session = Depends(get_db)):
    """Run automatic threat detector rules on a specific location."""
    loc = location_service.get_location_by_id(db, location_id)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    
    threat = threat_service.evaluate_automatic_threats_for_location(db, loc)
    if threat:
        return {
            "status": "threat_flagged",
            "threat_id": threat.id,
            "threat_type": threat.threat_type,
            "severity": threat.severity,
            "reason": threat.trigger_reason
        }
    return {
        "status": "nominal",
        "message": f"No active threat conditions detected for {loc.name}."
    }
