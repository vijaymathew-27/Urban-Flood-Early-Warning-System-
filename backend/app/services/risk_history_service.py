"""Stage 8 — Historical risk assessment storage and retrieval.

Local persistence: SQLite table ``risk_history_points`` (simple, matches the
project's existing stack). Firestore would only be used if Firebase were
configured — it is not, so local storage is the active mechanism.
Every automated risk evaluation appends one row.
"""

from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.risk_history import RiskHistoryPoint
from app.models.location import Location
from app.core.logging_config import logger

DEFAULT_HISTORY_LIMIT = 500
MAX_HISTORY_LIMIT = 2000


def record_history_point(
    db: Session,
    location: Location,
    risk_score: float,
    risk_level: str,
    rainfall_mm_h: Optional[float],
) -> RiskHistoryPoint:
    """Stores one risk assessment snapshot for history."""
    point = RiskHistoryPoint(
        location_id=location.id,
        location_name=location.name,
        latitude=location.latitude,
        longitude=location.longitude,
        risk_score=risk_score,
        risk_level=risk_level,
        rainfall_mm_h=rainfall_mm_h,
        created_at=datetime.now(timezone.utc),
    )
    db.add(point)
    db.commit()
    db.refresh(point)
    return point


def get_history(
    db: Session,
    location_id: Optional[int] = None,
    hours: Optional[int] = None,
    limit: int = DEFAULT_HISTORY_LIMIT,
) -> List[Dict[str, Any]]:
    """Returns stored assessments, newest first, optionally filtered by
    location and by how many hours back to look (None = all time)."""
    limit = max(1, min(int(limit or DEFAULT_HISTORY_LIMIT), MAX_HISTORY_LIMIT))

    query = db.query(RiskHistoryPoint)
    if location_id:
        query = query.filter(RiskHistoryPoint.location_id == location_id)
    if hours is not None and hours > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        query = query.filter(RiskHistoryPoint.created_at >= cutoff)

    points = query.order_by(RiskHistoryPoint.created_at.desc()).limit(limit).all()
    return [_serialize(p) for p in points]


def _serialize(p: RiskHistoryPoint) -> Dict[str, Any]:
    created = p.created_at
    if created is not None and created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "id": p.id,
        "location_id": p.location_id,
        "location_name": p.location_name,
        "latitude": p.latitude,
        "longitude": p.longitude,
        "risk_score": p.risk_score,
        "risk_level": p.risk_level,
        "rainfall_mm_h": p.rainfall_mm_h,
        "timestamp": created.isoformat() if created else None,
    }
