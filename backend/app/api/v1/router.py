from fastapi import APIRouter
from app.api.v1.health import router as health_router
from app.api.v1.locations import router as locations_router
from app.api.v1.weather import router as weather_router
from app.api.v1.rainfall import router as rainfall_router
from app.api.v1.water_levels import router as water_levels_router
from app.api.v1.risk import router as risk_router
from app.api.v1.threats import router as threats_router
from app.api.v1.alerts import router as alerts_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.simulation import router as simulation_router
from app.api.v1.risk_alerts import router as risk_alerts_router
from app.api.v1.risk_history import router as risk_history_router
from app.api.v1.intelligence import router as intelligence_router

api_router = APIRouter()

# Register modular sub-routers
api_router.include_router(health_router)
api_router.include_router(dashboard_router)
api_router.include_router(locations_router)
api_router.include_router(weather_router)
api_router.include_router(rainfall_router)
api_router.include_router(water_levels_router)
api_router.include_router(risk_router)
api_router.include_router(threats_router)
api_router.include_router(alerts_router)
api_router.include_router(simulation_router)
api_router.include_router(risk_alerts_router)
api_router.include_router(risk_history_router)
api_router.include_router(intelligence_router)
