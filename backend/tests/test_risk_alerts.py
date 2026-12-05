"""Stage 7 — Estimated Flood Risk alert tests.

Covers the alert threshold state machine:
  LOW / MODERATE          -> no alert
  HIGH                    -> warning alert (once)
  VERY HIGH               -> critical alert (once)
  same-level refresh      -> suppressed (duplicate prevention)
  HIGH <-> VERY HIGH      -> new alert on each crossing
  drop below threshold    -> state reset; re-entry alerts again
Thresholds are configurable. FCM is optional and unconfigured by default.
"""

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base
import app.models  # noqa: F401 — register all models on Base.metadata
from app.models.location import Location
from app.models.risk_alert import RiskAlertEvent, RiskAlertState
from app.config import settings
from app.services import risk_alert_service, fcm_service


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(Location(
        id=1,
        name="Test Underpass Basin",
        zone_code="ZN-TST-99",
        latitude=12.97,
        longitude=77.59,
        elevation_m=890.0,
    ))
    session.commit()
    yield session
    session.close()


def evaluate(db, score, factors=("Heavy rainfall",)):
    return risk_alert_service.evaluate_risk_alert(
        db,
        location_id=1,
        location_name="Test Underpass Basin",
        risk_score=score,
        contributing_factors=list(factors),
    )


def event_count(db):
    return db.query(RiskAlertEvent).count()


# ---------- Threshold classification ----------

@pytest.mark.parametrize("score,expected", [
    (0, None), (30, None), (45, None), (60, None),
    (61, "HIGH"), (70, "HIGH"), (80, "HIGH"),
    (81, "VERY HIGH"), (95, "VERY HIGH"), (100, "VERY HIGH"),
])
def test_alert_level_for_score_defaults(score, expected):
    assert risk_alert_service.alert_level_for_score(score) == expected


def test_thresholds_are_configurable(monkeypatch):
    monkeypatch.setattr(settings, "RISK_ALERT_HIGH_THRESHOLD", 50)
    monkeypatch.setattr(settings, "RISK_ALERT_VERY_HIGH_THRESHOLD", 75)
    assert risk_alert_service.alert_level_for_score(49) is None
    assert risk_alert_service.alert_level_for_score(55) == "HIGH"
    assert risk_alert_service.alert_level_for_score(80) == "VERY HIGH"


# ---------- No alerts below threshold ----------

def test_low_risk_no_alert(db_session):
    assert evaluate(db_session, 20) is None
    assert event_count(db_session) == 0
    state = db_session.query(RiskAlertState).filter_by(location_id=1).first()
    assert state is not None and state.last_alert_level is None


def test_moderate_risk_no_alert(db_session):
    assert evaluate(db_session, 45) is None
    assert event_count(db_session) == 0


# ---------- Alerts at/above threshold ----------

def test_high_risk_raises_warning_alert(db_session):
    event = evaluate(db_session, 65, factors=["Heavy rainfall", "High forecast precipitation"])
    assert event is not None
    assert event.severity == "HIGH"
    assert event.headline == "\u26a0 HIGH FLOOD RISK — Test Underpass Basin"
    assert "65/100" in event.message
    assert event.risk_score == 65
    assert "Heavy rainfall" in event.contributing_factors_json
    state = db_session.query(RiskAlertState).filter_by(location_id=1).first()
    assert state.last_alert_level == "HIGH"


def test_very_high_risk_raises_critical_alert(db_session):
    event = evaluate(db_session, 90, factors=["Extreme rainfall intensity"])
    assert event is not None
    assert event.severity == "VERY HIGH"
    assert event.headline == "\U0001f6a8 VERY HIGH FLOOD RISK — Test Underpass Basin"
    assert event.risk_score == 90


# ---------- Duplicate prevention ----------

def test_same_level_refresh_does_not_duplicate(db_session):
    assert evaluate(db_session, 65) is not None
    assert evaluate(db_session, 68) is None   # still HIGH
    assert evaluate(db_session, 79) is None   # still HIGH, near boundary
    assert event_count(db_session) == 1


def test_escalation_high_to_very_high_alerts_again(db_session):
    assert evaluate(db_session, 65).severity == "HIGH"
    event = evaluate(db_session, 88)
    assert event is not None and event.severity == "VERY HIGH"
    assert event_count(db_session) == 2


def test_deescalation_very_high_to_high_alerts_again(db_session):
    assert evaluate(db_session, 90).severity == "VERY HIGH"
    event = evaluate(db_session, 70)
    assert event is not None and event.severity == "HIGH"
    assert event_count(db_session) == 2


def test_drop_below_threshold_resets_state_and_reentry_alerts(db_session):
    assert evaluate(db_session, 65).severity == "HIGH"
    assert evaluate(db_session, 40) is None   # MODERATE — no alert
    assert event_count(db_session) == 1
    state = db_session.query(RiskAlertState).filter_by(location_id=1).first()
    assert state.last_alert_level is None
    # Re-entry into HIGH must alert again (new severity crossing).
    assert evaluate(db_session, 72).severity == "HIGH"
    assert event_count(db_session) == 2


# ---------- Alert payload completeness ----------

def test_alert_includes_location_score_factors_timestamp(db_session):
    event = evaluate(db_session, 83, factors=["Extreme rainfall intensity", "High atmospheric humidity"])
    payload = risk_alert_service.get_risk_alerts(db_session)[0]
    assert payload["location_name"] == "Test Underpass Basin"
    assert payload["risk_score"] == 83
    assert payload["severity"] == "VERY HIGH"
    assert "Extreme rainfall intensity" in payload["contributing_factors"]
    assert "High atmospheric humidity" in payload["contributing_factors"]
    assert payload["created_at"] is not None
    assert payload["headline"].startswith("\U0001f6a8")


# ---------- FCM optional behaviour ----------

def test_fcm_not_configured_by_default(db_session, monkeypatch):
    monkeypatch.setattr(fcm_service, "_firebase_tried", False)
    monkeypatch.setattr(settings, "FCM_ENABLED", False)
    assert fcm_service.fcm_configured() is False

    event = evaluate(db_session, 90)
    assert event.fcm_sent is False

    status = risk_alert_service.get_alert_status()
    assert status["fcm_enabled"] is False
    assert status["alert_channel"] == "in_app"
    assert status["high_threshold"] == settings.RISK_ALERT_HIGH_THRESHOLD
    assert status["very_high_threshold"] == settings.RISK_ALERT_VERY_HIGH_THRESHOLD


def test_token_registration_rejected_when_fcm_unconfigured(db_session, monkeypatch):
    monkeypatch.setattr(settings, "FCM_ENABLED", False)
    accepted = fcm_service.register_device_token(db_session, "dummy-fcm-token-123", None)
    assert accepted is False
    assert db_session.query(fcm_service.FCMDeviceToken).count() == 0
