from sqlalchemy import Column, Integer, String, Float, Text, DateTime, ForeignKey, Boolean, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


def _utcnow():
    return datetime.now(timezone.utc)


class RiskAlertEvent(Base):
    """Stage 7 — a dispatched estimated-flood-risk alert (HIGH / VERY HIGH)."""

    __tablename__ = "risk_alert_events"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    severity = Column(String(20), nullable=False, index=True)  # HIGH, VERY HIGH
    risk_score = Column(Float, nullable=False)
    headline = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    contributing_factors_json = Column(Text, nullable=True)
    fcm_sent = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=_utcnow, nullable=False, index=True)

    location = relationship("Location", back_populates="risk_alert_events")


class RiskAlertState(Base):
    """Stage 7 — last alerted severity per location, for duplicate prevention.

    Alert fires only when the estimated risk level crosses into a new
    severity level relative to this stored state.
    """

    __tablename__ = "risk_alert_states"

    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), primary_key=True)
    last_alert_level = Column(String(20), nullable=True)  # HIGH, VERY HIGH, or None when below threshold
    last_risk_score = Column(Float, nullable=True)
    updated_at = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)

    location = relationship("Location", back_populates="risk_alert_state")


class FCMDeviceToken(Base):
    """Stage 7 — browser push tokens for optional Firebase Cloud Messaging."""

    __tablename__ = "fcm_device_tokens"
    __table_args__ = (UniqueConstraint("token", name="uq_fcm_token"),)

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String(300), nullable=False)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=_utcnow, nullable=False)
