from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class WaterLevelReadingBase(BaseModel):
    location_id: int
    sensor_id: str
    water_level_cm: float
    rate_of_rise_cm_h: float = 0.0
    battery_pct: int = 100
    sensor_status: str = "ONLINE"
    is_simulated: bool = False
    data_source: str = "ULTRASONIC-LEVEL-SENSOR"


class WaterLevelReadingCreate(WaterLevelReadingBase):
    timestamp: Optional[datetime] = None


class WaterLevelReadingResponse(WaterLevelReadingBase):
    id: int
    timestamp: datetime
    created_at: datetime
    location_name: Optional[str] = None
    warning_water_level_cm: Optional[float] = None
    danger_water_level_cm: Optional[float] = None

    class Config:
        from_attributes = True
