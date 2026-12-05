from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class WeatherReading(Base):
    __tablename__ = "weather_readings"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    temperature_c = Column(Float, nullable=True)
    humidity_pct = Column(Float, nullable=True)
    precipitation_mm = Column(Float, default=0.0, nullable=False)
    rain_rate_mm_h = Column(Float, default=0.0, nullable=False)
    wind_speed_kmh = Column(Float, nullable=True)
    weather_condition = Column(String(100), default="Clear", nullable=False)
    weather_code = Column(Integer, nullable=True)
    is_simulated = Column(Boolean, default=False, nullable=False)
    data_source = Column(String(100), default="Open-Meteo", nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)

    location = relationship("Location", back_populates="weather_readings")
