from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.water_level import WaterLevelReadingCreate, WaterLevelReadingResponse
from app.services import water_level_service, location_service, risk_service, threat_service

router = APIRouter(prefix="/water-levels", tags=["Water-Level Monitoring"])


@router.get("", response_model=List[WaterLevelReadingResponse])
def get_water_levels(
    location_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """Query recent water-level sensor telemetry."""
    return water_level_service.get_water_level_readings(db, location_id=location_id, limit=limit)


@router.post("", response_model=WaterLevelReadingResponse, status_code=status.HTTP_201_CREATED)
def record_water_level(
    reading_in: WaterLevelReadingCreate,
    db: Session = Depends(get_db)
):
    """Ingest ultrasonic/pressure sensor telemetry and trigger automatic threat detector."""
    loc = location_service.get_location_by_id(db, reading_in.location_id)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    
    reading = water_level_service.record_water_level_reading(db, reading_in)
    
    # Recalculate risk score and evaluate threats
    risk_service.evaluate_location_risk(db, loc.id)
    threat_service.evaluate_automatic_threats_for_location(db, loc)

    return reading
