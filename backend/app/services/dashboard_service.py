from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.location import Location
from app.models.water_level import WaterLevelReading
from app.models.rainfall import RainfallReading
from app.models.threat import ThreatEvent
from app.models.alert import Alert
from app.schemas.dashboard import DashboardSummaryResponse, TrendPoint
from app.services.location_service import get_all_locations_with_status
from app.services.threat_service import get_threats
from app.services.alert_service import get_alerts
from app.config import settings


def get_dashboard_summary(db: Session) -> DashboardSummaryResponse:
    locations = get_all_locations_with_status(db)
    active_threats = get_threats(db, active_only=True)
    recent_alerts = get_alerts(db, limit=10)

    # Risk distribution
    distribution = {"LOW": 0, "MODERATE": 0, "HIGH": 0, "CRITICAL": 0}
    scores = []
    max_rainfall = 0.0
    highest_wl = 0.0

    for loc in locations:
        lvl = loc.current_risk_level or "LOW"
        distribution[lvl] = distribution.get(lvl, 0) + 1
        if loc.current_risk_score is not None:
            scores.append(loc.current_risk_score)
        if loc.current_rainfall_rate_mm_h and loc.current_rainfall_rate_mm_h > max_rainfall:
            max_rainfall = loc.current_rainfall_rate_mm_h
        if loc.current_water_level_cm and loc.current_water_level_cm > highest_wl:
            highest_wl = loc.current_water_level_cm

    # Overall city risk level
    if distribution["CRITICAL"] > 0:
        overall_level = "CRITICAL"
    elif distribution["HIGH"] > 0:
        overall_level = "HIGH"
    elif distribution["MODERATE"] > 0:
        overall_level = "MODERATE"
    else:
        overall_level = "LOW"

    avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0

    # Trend points for the primary monitored location (e.g., Central Railway Underpass)
    trends = []
    target_loc = db.query(Location).filter(Location.id == 1).first() or (locations[0] if locations else None)
    if target_loc:
        readings_wl = (
            db.query(WaterLevelReading)
            .filter(WaterLevelReading.location_id == target_loc.id)
            .order_by(WaterLevelReading.timestamp.asc())
            .limit(10)
            .all()
        )
        for r_wl in readings_wl:
            matching_rf = (
                db.query(RainfallReading)
                .filter(RainfallReading.location_id == target_loc.id, RainfallReading.timestamp == r_wl.timestamp)
                .first()
            )
            rf_val = matching_rf.rainfall_rate_mm_h if matching_rf else 0.0
            trends.append(TrendPoint(
                timestamp=r_wl.timestamp.strftime("%H:%M"),
                rainfall_mm_h=rf_val,
                water_level_cm=r_wl.water_level_cm,
                location_name=target_loc.name
            ))

    # Fetch weather telemetry and freshness status safely (never crash dashboard)
    weather_summary = None
    freshness_status = "DEMO DATA"
    last_updated_dt = None
    last_updated_human = None

    try:
        from app.services.weather import weather_service
        weather_summary = weather_service.get_weather_status(db)
        freshness_status = weather_summary.get("status", "DEMO DATA")
        last_updated_iso = weather_summary.get("last_updated")
        if last_updated_iso:
            try:
                last_updated_dt = datetime.fromisoformat(last_updated_iso)
            except Exception:
                last_updated_dt = None
        last_updated_human = weather_summary.get("last_updated_human")
    except Exception as w_err:
        freshness_status = "DATA UNAVAILABLE"
        weather_summary = {
            "status": "DATA UNAVAILABLE",
            "provider": "unknown",
            "last_updated": None,
            "last_updated_human": "Unavailable",
            "is_live": False,
            "is_demo": False,
            "is_stale": False,
            "is_available": False,
            "observation": None,
            "error_message": f"Weather telemetry error: {w_err}",
        }

    is_demo = settings.DEMO_MODE
    if freshness_status == "LIVE DATA":
        notice = "LIVE TELEMETRY (DEMO / SIMULATED BASELINE): Real-time observations active from external meteorological API."
    elif freshness_status == "STALE DATA":
        notice = "STALE DATA (DEMO / SIMULATED DATASET): External weather feed exceeds freshness threshold. Showing last recorded observations."
    elif freshness_status == "DATA UNAVAILABLE":
        notice = "DATA UNAVAILABLE (DEMO / SIMULATED DATASET): External weather provider could not be reached. Telemetry feeds suspended."
    else:
        notice = "DEMO / SIMULATED DATASET: All sensor readings are synthetically modeled for academic evaluation."

    return DashboardSummaryResponse(
        generated_at=datetime.now(timezone.utc),
        is_demo_dataset=is_demo,
        dataset_notice=notice,
        data_freshness_status=freshness_status,
        last_updated=last_updated_dt,
        last_updated_human=last_updated_human,
        weather_summary=weather_summary,
        overall_city_risk_level=overall_level,
        overall_city_risk_score=avg_score,
        monitored_locations_count=len(locations),
        active_threats_count=len(active_threats),
        active_alerts_count=len([a for a in recent_alerts if a.status == "ACTIVE"]),
        max_current_rainfall_mm_h=max_rainfall,
        highest_water_level_cm=highest_wl,
        risk_distribution=distribution,
        locations=locations,
        active_threats=active_threats,
        recent_alerts=recent_alerts,
        recent_trends=trends
    )
