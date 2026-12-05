from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class WeatherReadingBase(BaseModel):
    location_id: int
    temperature_c: Optional[float] = None
    humidity_pct: Optional[float] = None
    precipitation_mm: float = 0.0
    rain_rate_mm_h: float = 0.0
    wind_speed_kmh: Optional[float] = None
    weather_condition: str = "Clear"
    weather_code: Optional[int] = None
    is_simulated: bool = False
    data_source: str = "Open-Meteo"


class WeatherReadingCreate(WeatherReadingBase):
    timestamp: Optional[datetime] = None


class WeatherReadingResponse(WeatherReadingBase):
    id: int
    timestamp: datetime
    created_at: datetime
    location_name: Optional[str] = None

    class Config:
        from_attributes = True
