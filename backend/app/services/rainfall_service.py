from typing import List, Optional
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.rainfall import RainfallReading
from app.models.location import Location
from app.schemas.rainfall import RainfallReadingCreate, RainfallReadingResponse


def get_rainfall_readings(
    db: Session,
    location_id: Optional[int] = None,
    limit: int = 50
) -> List[RainfallReadingResponse]:
    query = db.query(RainfallReading).join(Location)
    if location_id:
        query = query.filter(RainfallReading.location_id == location_id)

    readings = query.order_by(RainfallReading.timestamp.desc()).limit(limit).all()
    results = []
    for r in readings:
        resp = RainfallReadingResponse(
            id=r.id,
            location_id=r.location_id,
            sensor_id=r.sensor_id,
            timestamp=r.timestamp,
            rainfall_rate_mm_h=r.rainfall_rate_mm_h,
            cumulative_1h_mm=r.cumulative_1h_mm,
            cumulative_3h_mm=r.cumulative_3h_mm,
            cumulative_24h_mm=r.cumulative_24h_mm,
            sensor_status=r.sensor_status,
            is_simulated=r.is_simulated,
            data_source=r.data_source,
            created_at=r.created_at,
            location_name=r.location.name if r.location else None
        )
        results.append(resp)
    return results


def record_rainfall_reading(db: Session, reading_in: RainfallReadingCreate) -> RainfallReading:
    ts = reading_in.timestamp or datetime.now(timezone.utc)
    reading = RainfallReading(
        location_id=reading_in.location_id,
        sensor_id=reading_in.sensor_id,
        timestamp=ts,
        rainfall_rate_mm_h=reading_in.rainfall_rate_mm_h,
        cumulative_1h_mm=reading_in.cumulative_1h_mm,
        cumulative_3h_mm=reading_in.cumulative_3h_mm,
        cumulative_24h_mm=reading_in.cumulative_24h_mm,
        sensor_status=reading_in.sensor_status,
        is_simulated=reading_in.is_simulated,
        data_source=reading_in.data_source
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)
    return reading
