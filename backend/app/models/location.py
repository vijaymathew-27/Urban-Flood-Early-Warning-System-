from sqlalchemy import Column, Integer, String, Float, Text, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base


class Location(Base):
    __tablename__ = "locations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    zone_code = Column(String(50), unique=True, index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation_m = Column(Float, nullable=False)
    drainage_capacity_score = Column(Float, default=5.0, nullable=False)  # 1.0 (poor) to 10.0 (optimal)
    vulnerability_index = Column(Float, default=5.0, nullable=False)      # 1.0 (least prone) to 10.0 (critical hotspot)
    warning_water_level_cm = Column(Float, default=60.0, nullable=False)
    danger_water_level_cm = Column(Float, default=100.0, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    weather_readings = relationship("WeatherReading", back_populates="location", cascade="all, delete-orphan")
    rainfall_readings = relationship("RainfallReading", back_populates="location", cascade="all, delete-orphan")
    water_level_readings = relationship("WaterLevelReading", back_populates="location", cascade="all, delete-orphan")
    risk_assessments = relationship("FloodRiskAssessment", back_populates="location", cascade="all, delete-orphan")
    threats = relationship("ThreatEvent", back_populates="location", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="location", cascade="all, delete-orphan")
    risk_alert_events = relationship("RiskAlertEvent", back_populates="location", cascade="all, delete-orphan")
    risk_alert_state = relationship("RiskAlertState", back_populates="location", uselist=False, cascade="all, delete-orphan")
    risk_history_points = relationship("RiskHistoryPoint", back_populates="location", cascade="all, delete-orphan")
