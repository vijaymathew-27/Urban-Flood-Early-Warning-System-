from typing import List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.alert import Alert
from app.models.threat import ThreatEvent
from app.models.location import Location
from app.schemas.alert import AlertResponse, AlertAcknowledgeRequest, AlertResolveRequest
from app.core.logging_config import logger
from app.risk_engine import AlertDecisionService, LocationProfile

# Shared decision service; templates come from risk_config.yaml.
_alert_decisions = AlertDecisionService()


def get_alerts(
    db: Session,
    status: Optional[str] = None,
    severity: Optional[str] = None,
    location_id: Optional[int] = None,
    limit: int = 50
) -> List[AlertResponse]:
    query = db.query(Alert).join(Location)
    if status:
        query = query.filter(Alert.status == status.upper())
    if severity:
        query = query.filter(Alert.severity == severity.upper())
    if location_id:
        query = query.filter(Alert.location_id == location_id)

    alerts = query.order_by(Alert.created_at.desc()).limit(limit).all()
    results = []
    for a in alerts:
        resp = AlertResponse(
            id=a.id,
            threat_event_id=a.threat_event_id,
            location_id=a.location_id,
            severity=a.severity,
            headline=a.headline,
            message=a.message,
            recommended_action=a.recommended_action,
            status=a.status,
            created_at=a.created_at,
            acknowledged_at=a.acknowledged_at,
            acknowledged_by=a.acknowledged_by,
            resolved_at=a.resolved_at,
            resolution_notes=a.resolution_notes,
            is_simulated=a.is_simulated,
            location_name=a.location.name if a.location else None,
            zone_code=a.location.zone_code if a.location else None,
        )
        results.append(resp)
    return results


def create_alert_from_threat(db: Session, threat: ThreatEvent, location: Location) -> Alert:
    decision = _alert_decisions.decide(
        severity=threat.severity,
        threat_type=threat.threat_type,
        trigger_reason=threat.trigger_reason,
        location=LocationProfile(location_id=location.id, name=location.name),
    )

    alert = Alert(
        threat_event_id=threat.id,
        location_id=location.id,
        severity=decision.severity.value,
        headline=decision.headline,
        message=decision.message,
        recommended_action=decision.recommended_action,
        status="ACTIVE",
        is_simulated=True,
        created_at=datetime.now(timezone.utc)
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)
    logger.info(f"Dispatched new {threat.severity} alert ID #{alert.id} for {location.name}")
    return alert


def acknowledge_alert(db: Session, alert_id: int, req: AlertAcknowledgeRequest) -> Optional[Alert]:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        return None
    alert.status = "ACKNOWLEDGED"
    alert.acknowledged_at = datetime.now(timezone.utc)
    alert.acknowledged_by = req.operator_name
    db.commit()
    db.refresh(alert)
    return alert


def resolve_alert(db: Session, alert_id: int, req: AlertResolveRequest) -> Optional[Alert]:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        return None
    alert.status = "RESOLVED"
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_notes = req.resolution_notes
    db.commit()
    db.refresh(alert)
    return alert


def auto_resolve_alerts_for_threat(db: Session, threat_id: int):
    alerts = db.query(Alert).filter(Alert.threat_event_id == threat_id, Alert.status != "RESOLVED").all()
    for a in alerts:
        a.status = "RESOLVED"
        a.resolved_at = datetime.now(timezone.utc)
        a.resolution_notes = "Automatically resolved: Sensor telemetry confirmed water level receded below recovery margin."
    db.commit()
