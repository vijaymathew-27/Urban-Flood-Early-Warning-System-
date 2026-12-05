from typing import List, Optional
from sqlalchemy.orm import Session
from app.models.location import Location
from app.models.water_level import WaterLevelReading
from app.models.rainfall import RainfallReading
from app.models.weather import WeatherReading
from app.models.risk import FloodRiskAssessment
from app.models.threat import ThreatEvent
from app.schemas.location import LocationCreate, LocationUpdate, LocationResponse
from app.services.weather import weather_service


def get_all_locations_with_status(db: Session) -> List[LocationResponse]:
    locations = db.query(Location).all()
    results = []
    for loc in locations:
        latest_wl = (
            db.query(WaterLevelReading)
            .filter(WaterLevelReading.location_id == loc.id)
            .order_by(WaterLevelReading.timestamp.desc())
            .first()
        )
        latest_rf = (
            db.query(RainfallReading)
            .filter(RainfallReading.location_id == loc.id)
            .order_by(RainfallReading.timestamp.desc())
            .first()
        )
        latest_weather = (
            db.query(WeatherReading)
            .filter(WeatherReading.location_id == loc.id)
            .order_by(WeatherReading.timestamp.desc())
            .first()
        )
        latest_risk = (
            db.query(FloodRiskAssessment)
            .filter(FloodRiskAssessment.location_id == loc.id)
            .order_by(FloodRiskAssessment.timestamp.desc())
            .first()
        )
        active_threat = (
            db.query(ThreatEvent)
            .filter(ThreatEvent.location_id == loc.id, ThreatEvent.is_active == True)
            .first()
        )

        # Calculate effective rainfall combining sensor and external weather
        effective_rain = latest_rf.rainfall_rate_mm_h if latest_rf else None
        if latest_weather and (latest_weather.rain_rate_mm_h or latest_weather.precipitation_mm):
            w_rain = latest_weather.rain_rate_mm_h if latest_weather.rain_rate_mm_h > 0 else latest_weather.precipitation_mm
            if effective_rain is not None:
                effective_rain = max(effective_rain, w_rain)
            else:
                effective_rain = w_rain

        freshness_val = (
            weather_service.determine_freshness(latest_weather).value
            if latest_weather
            else "DATA UNAVAILABLE"
        )

        resp = LocationResponse(
            id=loc.id,
            name=loc.name,
            zone_code=loc.zone_code,
            latitude=loc.latitude,
            longitude=loc.longitude,
            elevation_m=loc.elevation_m,
            drainage_capacity_score=loc.drainage_capacity_score,
            vulnerability_index=loc.vulnerability_index,
            warning_water_level_cm=loc.warning_water_level_cm,
            danger_water_level_cm=loc.danger_water_level_cm,
            description=loc.description,
            created_at=loc.created_at,
            updated_at=loc.updated_at,
            current_water_level_cm=latest_wl.water_level_cm if latest_wl else None,
            current_rainfall_rate_mm_h=effective_rain,
            current_temperature_c=latest_weather.temperature_c if latest_weather else None,
            current_weather_condition=latest_weather.weather_condition if latest_weather else None,
            weather_status=freshness_val,
            weather_last_updated=latest_weather.timestamp if latest_weather else None,
            current_risk_level=latest_risk.risk_level if latest_risk else "LOW",
            current_risk_score=latest_risk.risk_score if latest_risk else 0.0,
            has_active_threat=bool(active_threat)
        )
        results.append(resp)
    return results


def get_location_by_id(db: Session, location_id: int) -> Optional[Location]:
    return db.query(Location).filter(Location.id == location_id).first()


def create_location(db: Session, loc_in: LocationCreate) -> Location:
    loc = Location(**loc_in.model_dump())
    db.add(loc)
    db.commit()
    db.refresh(loc)
    return loc


def update_location(db: Session, location_id: int, loc_update: LocationUpdate) -> Optional[Location]:
    loc = get_location_by_id(db, location_id)
    if not loc:
        return None
    for field, val in loc_update.model_dump(exclude_unset=True).items():
        setattr(loc, field, val)
    db.commit()
    db.refresh(loc)
    return loc


def delete_location(db: Session, location_id: int) -> bool:
    loc = get_location_by_id(db, location_id)
    if not loc:
        return False
    db.delete(loc)
    db.commit()
    return True
