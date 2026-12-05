from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.services import risk_history_service

router = APIRouter(tags=["Risk History (Stage 8)"])


@router.get("/risk-history", response_model=List[Dict[str, Any]])
def get_risk_history(
    location_id: Optional[int] = Query(None, description="Filter by monitored location"),
    hours: Optional[int] = Query(None, description="Only return points from the last N hours (omit for all time)"),
    limit: int = Query(500, description="Maximum rows to return"),
    db: Session = Depends(get_db)
):
    """Historical estimated-risk assessments: time, location, coordinates,
    rainfall, risk score and risk level per evaluation."""
    return risk_history_service.get_history(db, location_id=location_id, hours=hours, limit=limit)
