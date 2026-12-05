from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class RainfallReadingBase(BaseModel):
    location_id: int
    sensor_id: str
    rainfall_rate_mm_h: float
    cumulative_1h_mm: float = 0.0
    cumulative_3h_mm: float = 0.0
    cumulative_24h_mm: float = 0.0
    sensor_status: str = "ONLINE"
    is_simulated: bool = False
    data_source: str = "ARG-TELEMETRY"


class RainfallReadingCreate(RainfallReadingBase):
    timestamp: Optional[datetime] = None


class RainfallReadingResponse(RainfallReadingBase):
    id: int
    timestamp: datetime
    created_at: datetime
    location_name: Optional[str] = None

    class Config:
        from_attributes = True
