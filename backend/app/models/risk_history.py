from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


def _utcnow():
    return datetime.now(timezone.utc)


class RiskHistoryPoint(Base):
    """Stage 8 — one stored historical estimated-risk assessment.

    Deliberately denormalized (name + coordinates copied from the location row)
    so history stays simple and self-contained; only the listed assessment
    fields are stored — no personal information.
    """

    __tablename__ = "risk_history_points"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    location_name = Column(String(150), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    risk_score = Column(Float, nullable=False)
    risk_level = Column(String(20), nullable=False, index=True)  # LOW, MODERATE, HIGH, VERY HIGH
    rainfall_mm_h = Column(Float, nullable=True)                 # effective rainfall at evaluation time
    created_at = Column(DateTime, default=_utcnow, nullable=False, index=True)

    location = relationship("Location", back_populates="risk_history_points")
