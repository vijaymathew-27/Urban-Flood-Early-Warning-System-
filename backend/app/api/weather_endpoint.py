from fastapi import APIRouter, Query, HTTPException, Depends, status
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.services import weather_service, location_service
from app.core.logging_config import logger

router = APIRouter(tags=["WeatherAPI"])


@router.get("/api/weather")
async def get_weather(
    lat: Optional[float] = Query(None, description="Latitude between -90 and 90"),
    lon: Optional[float] = Query(None, description="Longitude between -180 and 180"),
    location_id: Optional[int] = Query(None, description="Optional monitored location ID"),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Retrieve live weather and forecast information for coordinates via WeatherAPI.

    Accepts latitude and longitude query parameters: GET /api/weather?lat=...&lon=...
    Returns only the data required by the frontend:
    - location: name, region, country, lat, lon, localtime
    - current: temperature, humidity, rainfall, windSpeed, condition, icon
    - forecast: list of forecast items (date, maxTemp, minTemp, rainfall, condition, chanceOfRain)
    
    Adheres strictly to security requirements:
    - WEATHER_API_KEY remains on backend and is never exposed.
    - If WeatherAPI fails or key is missing: returns 'Weather data is temporarily unavailable.'
    - When USE_MOCK_DATA=true: returns realistic sample weather data with status 'DEMO DATA'.
    """
    loc_name = None
    if (lat is None or lon is None) and location_id is not None:
        loc = location_service.get_location_by_id(db, location_id)
        if loc:
            lat = loc.latitude
            lon = loc.longitude
            loc_name = loc.name

    if lat is None or lon is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Latitude and longitude are required query parameters (e.g. ?lat=28.61&lon=77.20)."
        )

    # Coordinate boundary validation
    if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid coordinates. Latitude must be between -90 and 90, and longitude between -180 and 180."
        )

    try:
        data = await weather_service.get_weather_for_coordinates(lat, lon, location_name=loc_name)
        # Stage 5: Calculate Estimated Flood Risk using transparent rule-based riskEngine
        from app.services.risk_engine import riskEngine
        data["estimated_flood_risk"] = riskEngine.calculate_from_weather_dict(data)
        return data
    except ValueError as val_err:
        logger.warning(f"Invalid coordinates requested: {val_err}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid coordinates. Latitude must be between -90 and 90, and longitude between -180 and 180."
        )
    except Exception as exc:
        # Crucial security requirement:
        # "Weather data is temporarily unavailable."
        # Do not expose API errors, internal vendor messages, or secrets.
        logger.error(f"WeatherAPI operation failed securely: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Weather data is temporarily unavailable."
        )


@router.get("/api/risk/estimate")
def get_estimated_flood_risk(
    rainfall: float = Query(0.0, description="Current rainfall rate in mm or mm/h"),
    forecast: float = Query(0.0, description="Forecast precipitation in mm"),
    humidity: float = Query(50.0, description="Relative humidity percentage (0-100)"),
    condition: str = Query("Clear", description="Weather condition description")
) -> Dict[str, Any]:
    """Stage 5: Rule-based Estimated Flood Risk calculation via riskEngine."""
    from app.services.risk_engine import riskEngine
    return riskEngine.calculate_estimated_flood_risk(rainfall, forecast, humidity, condition)


@router.post("/api/risk/estimate")
def post_estimated_flood_risk(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Stage 5: Rule-based Estimated Flood Risk calculation via riskEngine (POST JSON)."""
    from app.services.risk_engine import riskEngine
    curr_rf = float(payload.get("current_rainfall") or payload.get("rainfall") or 0.0)
    fc_rf = float(payload.get("forecast_rainfall") or payload.get("forecast") or 0.0)
    hum = float(payload.get("humidity") or 50.0)
    cond = str(payload.get("weather_condition") or payload.get("condition") or "Clear")
    return riskEngine.calculate_estimated_flood_risk(curr_rf, fc_rf, hum, cond)
