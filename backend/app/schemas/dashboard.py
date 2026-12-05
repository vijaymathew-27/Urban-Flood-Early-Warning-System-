from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from datetime import datetime
from app.schemas.location import LocationResponse
from app.schemas.threat import ThreatEventResponse
from app.schemas.alert import AlertResponse


class TrendPoint(BaseModel):
    timestamp: str
    rainfall_mm_h: float
    water_level_cm: float
    location_name: str


class DashboardSummaryResponse(BaseModel):
    generated_at: datetime
    is_demo_dataset: bool = True
    dataset_notice: str = "DEMO / SIMULATED DATASET: Readings are synthetic representations for academic evaluation."
    overall_city_risk_level: str  # LOW, MODERATE, HIGH, CRITICAL
    overall_city_risk_score: float
    monitored_locations_count: int
    active_threats_count: int
    active_alerts_count: int
    max_current_rainfall_mm_h: float
    highest_water_level_cm: float
    risk_distribution: Dict[str, int]
    data_freshness_status: str = "DEMO DATA"  # LIVE DATA, DEMO DATA, STALE DATA, DATA UNAVAILABLE
    last_updated: Optional[datetime] = None
    last_updated_human: Optional[str] = None
    weather_summary: Optional[Dict[str, Any]] = None
    locations: List[LocationResponse]
    active_threats: List[ThreatEventResponse]
    recent_alerts: List[AlertResponse]
    recent_trends: List[TrendPoint]
