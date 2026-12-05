from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.alert import AlertResponse, AlertAcknowledgeRequest, AlertResolveRequest
from app.services import alert_service

router = APIRouter(prefix="/alerts", tags=["Alert Management"])


@router.get("", response_model=List[AlertResponse])
def get_alerts(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    location_id: Optional[int] = None,
    limit: int = 50,
    db: Session = Depends(get_db)
):
    """Query early warning alerts, filterable by status (ACTIVE, ACKNOWLEDGED, RESOLVED) and severity."""
    return alert_service.get_alerts(db, status=status, severity=severity, location_id=location_id, limit=limit)


@router.post("/{alert_id}/acknowledge", response_model=AlertResponse)
def acknowledge_alert(
    alert_id: int,
    req: AlertAcknowledgeRequest,
    db: Session = Depends(get_db)
):
    """Operator acknowledges an alert and notes initial response actions."""
    alert = alert_service.acknowledge_alert(db, alert_id, req)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert


@router.post("/{alert_id}/resolve", response_model=AlertResponse)
def resolve_alert(
    alert_id: int,
    req: AlertResolveRequest,
    db: Session = Depends(get_db)
):
    """Operator marks an incident alert as resolved once floodwaters recede."""
    alert = alert_service.resolve_alert(db, alert_id, req)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    return alert
