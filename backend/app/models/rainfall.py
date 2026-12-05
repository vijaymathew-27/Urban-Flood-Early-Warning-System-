from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class RainfallReading(Base):
    __tablename__ = "rainfall_readings"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    sensor_id = Column(String(50), nullable=False)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    rainfall_rate_mm_h = Column(Float, default=0.0, nullable=False)
    cumulative_1h_mm = Column(Float, default=0.0, nullable=False)
    cumulative_3h_mm = Column(Float, default=0.0, nullable=False)
    cumulative_24h_mm = Column(Float, default=0.0, nullable=False)
    sensor_status = Column(String(20), default="ONLINE", nullable=False)  # ONLINE, DEGRADED, OFFLINE
    is_simulated = Column(Boolean, default=False, nullable=False)
    data_source = Column(String(100), default="ARG-TELEMETRY", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    location = relationship("Location", back_populates="rainfall_readings")
