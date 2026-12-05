from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class LocationBase(BaseModel):
    name: str = Field(..., max_length=150)
    zone_code: str = Field(..., max_length=50)
    latitude: float
    longitude: float
    elevation_m: float
    drainage_capacity_score: float = Field(5.0, ge=1.0, le=10.0)
    vulnerability_index: float = Field(5.0, ge=1.0, le=10.0)
    warning_water_level_cm: float = 60.0
    danger_water_level_cm: float = 100.0
    description: Optional[str] = None


class LocationCreate(LocationBase):
    pass


class LocationUpdate(BaseModel):
    name: Optional[str] = None
    elevation_m: Optional[float] = None
    drainage_capacity_score: Optional[float] = None
    vulnerability_index: Optional[float] = None
    warning_water_level_cm: Optional[float] = None
    danger_water_level_cm: Optional[float] = None
    description: Optional[str] = None


class LocationResponse(LocationBase):
    id: int
    created_at: datetime
    updated_at: datetime

    # Summary fields populated in lists
    current_water_level_cm: Optional[float] = None
    current_rainfall_rate_mm_h: Optional[float] = None
    current_temperature_c: Optional[float] = None
    current_weather_condition: Optional[str] = None
    weather_status: Optional[str] = None
    weather_last_updated: Optional[datetime] = None
    current_risk_level: Optional[str] = None
    current_risk_score: Optional[float] = None
    has_active_threat: bool = False

    class Config:
        from_attributes = True
