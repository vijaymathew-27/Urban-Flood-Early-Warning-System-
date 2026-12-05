from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.rainfall import RainfallReadingCreate, RainfallReadingResponse
from app.services import rainfall_service, location_service, risk_service, threat_service

router = APIRouter(prefix="/rainfall", tags=["Rainfall Monitoring"])


@router.get("", response_model=List[RainfallReadingResponse])
def get_rainfall(
    location_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """Query recent rainfall intensity and cumulative observations."""
    return rainfall_service.get_rainfall_readings(db, location_id=location_id, limit=limit)


@router.post("", response_model=RainfallReadingResponse, status_code=status.HTTP_201_CREATED)
def record_rainfall(
    reading_in: RainfallReadingCreate,
    db: Session = Depends(get_db)
):
    """Ingest automatic rain gauge telemetry and trigger automatic risk evaluation."""
    loc = location_service.get_location_by_id(db, reading_in.location_id)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    
    reading = rainfall_service.record_rainfall_reading(db, reading_in)
    
    # Automatically recalculate risk and evaluate threat
    risk_service.evaluate_location_risk(db, loc.id)
    threat_service.evaluate_automatic_threats_for_location(db, loc)

    return reading
