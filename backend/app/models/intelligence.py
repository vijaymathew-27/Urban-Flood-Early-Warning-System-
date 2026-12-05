from sqlalchemy import Column, Integer, Float, String, Boolean, DateTime, Text, ForeignKey, JSON
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.core.database import Base

class UserMonitoredLocation(Base):
    __tablename__ = "user_monitored_locations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    name = Column(String(120), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    elevation_m = Column(Float, nullable=True, default=900.0)
    risk_score = Column(Float, nullable=True, default=15.0)
    risk_level = Column(String(30), nullable=True, default="LOW")
    is_favorite = Column(Boolean, default=False)
    notes = Column(String(255), nullable=True)
    address = Column(String(255), nullable=True)
    accuracy_m = Column(Float, nullable=True)
    is_gps_origin = Column(Boolean, default=False)
    assessment_data = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

class CommunityFloodReport(Base):
    __tablename__ = "community_flood_reports"

    id = Column(Integer, primary_key=True, index=True)
    location_name = Column(String(150), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    severity = Column(String(30), nullable=False, default="MODERATE") # LOW, MODERATE, HIGH, CRITICAL
    water_depth_cm = Column(Float, nullable=True, default=15.0)
    road_blocked = Column(Boolean, default=False)
    description = Column(Text, nullable=False)
    photo_url = Column(String(300), nullable=True)
    status = Column(String(30), default="PENDING") # PENDING, UNDER_REVIEW, VERIFIED, REJECTED, RESOLVED
    reporter_name = Column(String(100), default="Anonymous Citizen")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    verified_at = Column(DateTime, nullable=True)
    moderator_notes = Column(Text, nullable=True)

class SatelliteScene(Base):
    __tablename__ = "satellite_scenes"

    id = Column(Integer, primary_key=True, index=True)
    mission = Column(String(50), nullable=False) # Sentinel-1 SAR, Sentinel-2 Optical, NASA Landsat
    sensor_type = Column(String(30), default="C-Band SAR")
    region_name = Column(String(100), nullable=False)
    acquisition_date = Column(DateTime, nullable=False)
    flood_extent_sqkm = Column(Float, default=12.4)
    confidence_pct = Column(Float, default=91.5)
    pre_event_url = Column(String(300), nullable=True)
    post_event_url = Column(String(300), nullable=True)
    water_mask_geojson = Column(JSON, nullable=True)
    provider_info = Column(String(150), default="Copernicus Open Access Hub / ESA")
    is_cloud_compromised = Column(Boolean, default=False)

class AuditActivityLog(Base):
    __tablename__ = "audit_activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    action_type = Column(String(50), nullable=False)
    actor = Column(String(100), default="System")
    details = Column(Text, nullable=False)
    ip_address = Column(String(50), default="127.0.0.1")
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
