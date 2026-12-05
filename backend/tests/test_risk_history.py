"""Stage 8 — Historical risk assessment storage tests.

Local SQLite persistence (Firebase/Firestore is not configured). Covers:
  - each stored assessment keeps location, coordinates, score, level, rainfall, timestamp
  - history query returns newest first
  - filtering by location and by time period
  - empty history returns an empty list
"""

import pytest
from datetime import datetime, timezone, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base
import app.models  # noqa: F401 — register all models on Base.metadata
from app.models.location import Location
from app.models.risk_history import RiskHistoryPoint
from app.services import risk_history_service


@pytest.fixture()
def db_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add_all([
        Location(id=1, name="Central Railway Underpass", zone_code="ZN-CTR-01", latitude=12.9716, longitude=77.5946, elevation_m=890.5),
        Location(id=2, name="South Lake Spillway Basin", zone_code="ZN-STH-02", latitude=12.9352, longitude=77.6245, elevation_m=875.0),
    ])
    session.commit()
    yield session
    session.close()


def loc(session, location_id):
    return session.query(Location).filter_by(id=location_id).first()


def test_recorded_assessment_stores_all_required_fields(db_session):
    when = datetime.now(timezone.utc)
    point = risk_history_service.record_history_point(
        db_session, location=loc(db_session, 1), risk_score=72.0, risk_level="HIGH", rainfall_mm_h=42.0
    )
    assert point.location_name == "Central Railway Underpass"
    assert point.latitude == 12.9716
    assert point.longitude == 77.5946
    assert point.risk_score == 72.0
    assert point.risk_level == "HIGH"
    assert point.rainfall_mm_h == 42.0
    assert point.created_at is not None
    # Serialized form carries the same fields with an explicit UTC timestamp.
    payload = risk_history_service.get_history(db_session)[0]
    assert payload["location_name"] == "Central Railway Underpass"
    assert payload["latitude"] == 12.9716
    assert payload["longitude"] == 77.5946
    assert payload["risk_score"] == 72.0
    assert payload["risk_level"] == "HIGH"
    assert payload["rainfall_mm_h"] == 42.0
    assert payload["timestamp"].endswith("+00:00")
    assert abs((datetime.fromisoformat(payload["timestamp"]) - when).total_seconds()) < 10


def test_new_assessments_are_appended(db_session):
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=32, risk_level="MODERATE", rainfall_mm_h=12)
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=48, risk_level="MODERATE", rainfall_mm_h=28)
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=72, risk_level="HIGH", rainfall_mm_h=42)
    rows = risk_history_service.get_history(db_session)
    assert len(rows) == 3
    # Newest first: the HIGH reading leads.
    assert rows[0]["risk_score"] == 72
    assert rows[0]["risk_level"] == "HIGH"
    assert rows[-1]["risk_score"] == 32


def test_filter_by_location(db_session):
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=72, risk_level="HIGH", rainfall_mm_h=42)
    risk_history_service.record_history_point(db_session, location=loc(db_session, 2), risk_score=18, risk_level="LOW", rainfall_mm_h=5)
    loc1_rows = risk_history_service.get_history(db_session, location_id=1)
    assert len(loc1_rows) == 1
    assert loc1_rows[0]["location_name"] == "Central Railway Underpass"
    assert len(risk_history_service.get_history(db_session, location_id=2)) == 1
    assert len(risk_history_service.get_history(db_session)) == 2


def test_filter_by_time_period(db_session):
    old = risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=30, risk_level="LOW", rainfall_mm_h=3)
    old.created_at = datetime.now(timezone.utc) - timedelta(hours=30)
    db_session.commit()
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=65, risk_level="HIGH", rainfall_mm_h=40)

    last_24h = risk_history_service.get_history(db_session, hours=24)
    assert len(last_24h) == 1
    assert last_24h[0]["risk_score"] == 65

    all_time = risk_history_service.get_history(db_session)
    assert len(all_time) == 2


def test_empty_history_returns_empty_list(db_session):
    assert risk_history_service.get_history(db_session) == []
    # A filter matching nothing also yields an empty list, for the UI empty state.
    risk_history_service.record_history_point(db_session, location=loc(db_session, 1), risk_score=10, risk_level="LOW", rainfall_mm_h=1)
    assert risk_history_service.get_history(db_session, location_id=2, hours=1) == []


def test_rainfall_may_be_absent(db_session):
    point = risk_history_service.record_history_point(
        db_session, location=loc(db_session, 1), risk_score=9, risk_level="LOW", rainfall_mm_h=None
    )
    assert point.rainfall_mm_h is None
