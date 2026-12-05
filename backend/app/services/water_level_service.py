from typing import List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.water_level import WaterLevelReading
from app.models.location import Location
from app.schemas.water_level import WaterLevelReadingCreate, WaterLevelReadingResponse


def get_water_level_readings(
    db: Session,
    location_id: Optional[int] = None,
    limit: int = 50
) -> List[WaterLevelReadingResponse]:
    query = db.query(WaterLevelReading).join(Location)
    if location_id:
        query = query.filter(WaterLevelReading.location_id == location_id)

    readings = query.order_by(WaterLevelReading.timestamp.desc()).limit(limit).all()
    results = []
    for r in readings:
        resp = WaterLevelReadingResponse(
            id=r.id,
            location_id=r.location_id,
            sensor_id=r.sensor_id,
            timestamp=r.timestamp,
            water_level_cm=r.water_level_cm,
            rate_of_rise_cm_h=r.rate_of_rise_cm_h,
            battery_pct=r.battery_pct,
            sensor_status=r.sensor_status,
            is_simulated=r.is_simulated,
            data_source=r.data_source,
            created_at=r.created_at,
            location_name=r.location.name if r.location else None,
            warning_water_level_cm=r.location.warning_water_level_cm if r.location else None,
            danger_water_level_cm=r.location.danger_water_level_cm if r.location else None,
        )
        results.append(resp)
    return results


def record_water_level_reading(db: Session, reading_in: WaterLevelReadingCreate) -> WaterLevelReading:
    ts = reading_in.timestamp or datetime.now(timezone.utc)
    reading = WaterLevelReading(
        location_id=reading_in.location_id,
        sensor_id=reading_in.sensor_id,
        timestamp=ts,
        water_level_cm=reading_in.water_level_cm,
        rate_of_rise_cm_h=reading_in.rate_of_rise_cm_h,
        battery_pct=reading_in.battery_pct,
        sensor_status=reading_in.sensor_status,
        is_simulated=reading_in.is_simulated,
        data_source=reading_in.data_source
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading
