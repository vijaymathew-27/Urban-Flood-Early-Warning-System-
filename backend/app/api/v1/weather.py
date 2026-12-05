from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.weather import WeatherReadingCreate, WeatherReadingResponse
from app.services import weather_service, location_service
from app.config import settings

router = APIRouter(prefix="/weather", tags=["Live Weather"])


@router.get("", response_model=List[WeatherReadingResponse])
def get_weather_readings(
    location_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """Retrieve recent meteorological observations across monitored locations."""
    return weather_service.get_latest_weather(db, location_id=location_id)


@router.get("/live")
async def get_live_weather_coordinates(
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    location_id: Optional[int] = None,
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Retrieve live weather and forecast information for coordinates via WeatherAPI."""
    from app.api.weather_endpoint import get_weather
    return await get_weather(lat=lat, lon=lon, location_id=location_id, db=db)


@router.get("/status")
def get_weather_status(
    location_id: Optional[int] = None,
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Retrieve current operational status of meteorological telemetry.

    Clearly distinguishes LIVE DATA, DEMO DATA, STALE DATA, and DATA UNAVAILABLE.
    Provides Last Updated timestamp without ever exposing API keys.
    """
    return weather_service.get_weather_status(db, location_id=location_id)


@router.post("", response_model=WeatherReadingResponse, status_code=status.HTTP_201_CREATED)
def record_weather_reading(
    reading_in: WeatherReadingCreate,
    db: Session = Depends(get_db)
):
    """Ingest a weather reading manually or via external telemetry collector."""
    loc = location_service.get_location_by_id(db, reading_in.location_id)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    return weather_service.record_weather_reading(db, reading_in)


@router.post("/sync/{location_id}", response_model=WeatherReadingResponse)
async def sync_live_weather(
    location_id: int,
    db: Session = Depends(get_db)
):
    """Trigger real-time weather pull from configured weather API for a specific location.

    Does not fabricate weather values when the external API fails.
    """
    loc = location_service.get_location_by_id(db, location_id)
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")

    reading = await weather_service.sync_external_weather_for_location(db, loc)
    if not reading:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="External weather service failed to respond or returned an error. No synthetic data was fabricated."
        )
    return reading


@router.post("/sync", status_code=status.HTTP_200_OK)
async def sync_all_locations_weather(
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Trigger real-time weather pull across all monitored urban locations."""
    result = await weather_service.weather_service.sync_all_configured_locations(db)
    return {
        "success": result["synced_count"] > 0,
        "summary": result,
    }
