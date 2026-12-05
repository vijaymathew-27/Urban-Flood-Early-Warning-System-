from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, timezone

from app.config import settings
from app.core.database import init_db, check_db_connection
from app.core.logging_config import logger
from app.api.v1.router import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown events."""
    logger.info(f"Starting {settings.PROJECT_NAME} in [{settings.ENVIRONMENT}] environment...")
    init_db()
    from app.services.scheduler import start_scheduler, stop_scheduler
    start_scheduler(interval_seconds=15)
    logger.info("Startup complete. System is ready for live telemetry.")
    yield
    stop_scheduler()
    logger.info("Shutting down Urban Flood Early Warning System...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Operational disaster-management backend for urban flood risk estimation, early warning detection, and automated threat alerting.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"^https?:\/\/([a-zA-Z0-9-]+\.)*vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
                "details": str(exc) if settings.DEBUG else None
            },
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
    )


# Top-level direct /health endpoint (Requirement 7)
@app.get("/health", tags=["Health"])
def top_level_health():
    """Reports whether backend and database are available."""
    db_ok = check_db_connection()
    status_code = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
    payload = {
        "status": "healthy" if db_ok else "degraded",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "backend": "UP",
        "database": "UP" if db_ok else "DOWN",
        "demo_mode": settings.DEMO_MODE,
        "notice": "DEMO / SIMULATED DATASET ENABLED" if settings.DEMO_MODE else "PRODUCTION SENSORS"
    }
    if not db_ok:
        return JSONResponse(status_code=status_code, content=payload)
    return payload


@app.get("/", tags=["Root"])
def root():
    return {
        "project": settings.PROJECT_NAME,
        "version": "1.0.0",
        "api_docs": "/docs",
        "health_check": "/health",
        "api_v1_base": settings.API_V1_STR
    }


from app.api.weather_endpoint import router as weather_direct_router

# Mount direct WeatherAPI route (GET /api/weather)
app.include_router(weather_direct_router)

# Mount API V1 routes
app.include_router(api_router, prefix=settings.API_V1_STR)
