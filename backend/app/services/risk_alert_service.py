"""Stage 7 — Estimated Flood Risk alerting.

Raises an in-app alert (and optional FCM push) whenever a location's
estimated flood risk crosses into HIGH or VERY HIGH, and — crucially —
NOT again on every refresh while it remains at the same severity.

Duplicate prevention: the latest alerted severity per location is persisted
in ``risk_alert_states``. An alert fires only when the current severity
differs from the stored one (escalation, de-escalation, or re-entry after
dropping below the threshold).
"""

import json
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.config import settings
from app.models.risk_alert import RiskAlertEvent, RiskAlertState
from app.core.logging_config import logger
from app.services import fcm_service

HEADLINES = {
    "HIGH": "\u26a0 HIGH FLOOD RISK",        # ⚠ HIGH FLOOD RISK
    "VERY HIGH": "\U0001f6a8 VERY HIGH FLOOD RISK",  # 🚨 VERY HIGH FLOOD RISK
}

LEVEL_ORDER = {"LOW": 0, "MODERATE": 1, "HIGH": 2, "VERY HIGH": 3}


def alert_level_for_score(score: float) -> Optional[str]:
    """Maps an estimated risk score to an alertable severity, honoring configured thresholds."""
    if score >= settings.RISK_ALERT_VERY_HIGH_THRESHOLD:
        return "VERY HIGH"
    if score >= settings.RISK_ALERT_HIGH_THRESHOLD:
        return "HIGH"
    return None


def _headline(level: str, location_name: str) -> str:
    return f"{HEADLINES[level]} — {location_name}"


def _build_message(level: str, location_name: str, score: float, factors: List[str]) -> str:
    factor_text = ", ".join(factors) if factors else "No dominant factor recorded"
    return (
        f"Estimated flood risk at {location_name} has risen to {level} "
        f"(score {round(score)}/100). Main contributing factors: {factor_text}."
    )


def evaluate_risk_alert(
    db: Session,
    location_id: int,
    location_name: str,
    risk_score: float,
    contributing_factors: Optional[List[str]] = None,
) -> Optional[RiskAlertEvent]:
    """Evaluates one risk reading and dispatches an alert on severity crossing.

    Returns the new RiskAlertEvent, or None when no alert should fire
    (below threshold, or unchanged severity since the last alert).
    """
    level = alert_level_for_score(risk_score)
    factors = contributing_factors or []

    state = db.query(RiskAlertState).filter(RiskAlertState.location_id == location_id).first()
    if state is None:
        state = RiskAlertState(location_id=location_id)
        db.add(state)

    if level is None:
        # Below alert threshold: reset stored state so a later re-entry alerts again.
        if state.last_alert_level is not None:
            logger.info(f"{location_name}: risk fell below alert threshold — alert state cleared.")
        state.last_alert_level = None
        state.last_risk_score = risk_score
        state.updated_at = datetime.now(timezone.utc)
        db.commit()
        return None

    if state.last_alert_level == level:
        # Same severity as the last alert — suppress duplicate on every refresh.
        state.last_risk_score = risk_score
        state.updated_at = datetime.now(timezone.utc)
        db.commit()
        return None

    event = RiskAlertEvent(
        location_id=location_id,
        severity=level,
        risk_score=risk_score,
        headline=_headline(level, location_name),
        message=_build_message(level, location_name, risk_score, factors),
        contributing_factors_json=json.dumps(factors),
        created_at=datetime.now(timezone.utc),
    )
    db.add(event)

    state.last_alert_level = level
    state.last_risk_score = risk_score
    state.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(event)

    sent = fcm_service.dispatch_push_to_all(db, event.headline, event.message)
    event.fcm_sent = sent > 0
    db.commit()

    logger.info(
        f"RISK ALERT dispatched: {event.headline} (score {risk_score}, "
        f"factors: {', '.join(factors) or 'n/a'})"
    )
    return event


def get_risk_alerts(db: Session, location_id: Optional[int] = None, limit: int = 50) -> List[Dict[str, Any]]:
    query = db.query(RiskAlertEvent)
    if location_id:
        query = query.filter(RiskAlertEvent.location_id == location_id)
    events = query.order_by(RiskAlertEvent.created_at.desc()).limit(limit).all()
    return [_serialize(e) for e in events]


def get_alert_status() -> Dict[str, Any]:
    """Reports active alert mechanism + thresholds for frontend/disclosure."""
    return {
        "high_threshold": settings.RISK_ALERT_HIGH_THRESHOLD,
        "very_high_threshold": settings.RISK_ALERT_VERY_HIGH_THRESHOLD,
        "fcm_enabled": fcm_service.fcm_configured(),
        "alert_channel": "firebase_push" if fcm_service.fcm_configured() else "in_app",
    }


def _serialize(e: RiskAlertEvent) -> Dict[str, Any]:
    factors: List[str] = []
    if e.contributing_factors_json:
        try:
            parsed = json.loads(e.contributing_factors_json)
            if isinstance(parsed, list):
                factors = parsed
        except Exception:
            factors = []
    # SQLite round-trips DateTime without tzinfo; re-attach UTC so clients
    # parse the same instant regardless of their local timezone.
    created = e.created_at
    if created is not None and created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return {
        "id": e.id,
        "location_id": e.location_id,
        "location_name": e.location.name if e.location else None,
        "severity": e.severity,
        "risk_score": e.risk_score,
        "headline": e.headline,
        "message": e.message,
        "contributing_factors": factors,
        "fcm_sent": e.fcm_sent,
        "created_at": created.isoformat() if created else None,
    }
