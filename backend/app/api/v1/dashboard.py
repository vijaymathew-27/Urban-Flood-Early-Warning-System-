from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.dashboard import DashboardSummaryResponse
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard Summary"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(db: Session = Depends(get_db)):
    """
    Unified disaster-management dashboard summary.
    Returns:
    - Overall city risk level & score
    - Current rainfall and water level peaks
    - Risk category distribution
    - Monitored locations with status
    - Active detected threats
    - Recent early warning alerts
    - Real-time trend chart data points
    """
    return dashboard_service.get_dashboard_summary(db)
