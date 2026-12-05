from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class FloodRiskAssessment(Base):
    __tablename__ = "flood_risk_assessments"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    risk_score = Column(Float, nullable=False)          # 0.0 to 100.0
    risk_level = Column(String(20), nullable=False)     # LOW, MODERATE, HIGH, CRITICAL
    rainfall_factor = Column(Float, default=0.0, nullable=False)
    rain_accum_factor = Column(Float, default=0.0, nullable=False)
    water_level_factor = Column(Float, default=0.0, nullable=False)
    rise_rate_factor = Column(Float, default=0.0, nullable=False)
    vulnerability_factor = Column(Float, default=0.0, nullable=False)
    factors_json = Column(Text, nullable=True)          # JSON string of breakdown weights and contributions
    is_simulated = Column(Boolean, default=False, nullable=False)
    data_source = Column(String(100), default="RISK-ENGINE-EVALUATION", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    location = relationship("Location", back_populates="risk_assessments")
