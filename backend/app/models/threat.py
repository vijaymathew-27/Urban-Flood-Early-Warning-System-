from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class ThreatEvent(Base):
    __tablename__ = "threat_events"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    threat_type = Column(String(50), nullable=False)    # WATER_LEVEL_EXCEEDED, RAPID_SURGE_DETECTED, CLOUDBURST_VULNERABILITY, COMPOUND_RISK_SPIKE
    severity = Column(String(20), nullable=False)       # LOW, MODERATE, HIGH, CRITICAL
    trigger_reason = Column(Text, nullable=False)
    initial_risk_score = Column(Float, default=0.0, nullable=False)
    peak_water_level_cm = Column(Float, default=0.0, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    detected_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    resolved_at = Column(DateTime, nullable=True)
    is_simulated = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    location = relationship("Location", back_populates="threats")
    alerts = relationship("Alert", back_populates="threat_event")
