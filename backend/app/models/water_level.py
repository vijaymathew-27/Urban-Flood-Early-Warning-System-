from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class WaterLevelReading(Base):
    __tablename__ = "water_level_readings"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    sensor_id = Column(String(50), nullable=False)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    water_level_cm = Column(Float, nullable=False)
    rate_of_rise_cm_h = Column(Float, default=0.0, nullable=False)
    battery_pct = Column(Integer, default=100, nullable=False)
    sensor_status = Column(String(20), default="ONLINE", nullable=False)  # ONLINE, DEGRADED, OFFLINE
    is_simulated = Column(Boolean, default=False, nullable=False)
    data_source = Column(String(100), default="ULTRASONIC-LEVEL-SENSOR", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    location = relationship("Location", back_populates="water_level_readings")
