from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text
from datetime import datetime, timezone
from app.core.database import get_db
from app.config import settings

router = APIRouter(tags=["Health & System Status"])


@router.get("/health")
def get_system_health(db: Session = Depends(get_db)):
    """Health check endpoint. Reports availability of backend server and database."""
    db_available = False
    db_error = None
    try:
        # Perform simple query to verify database connection
        db.execute(text("SELECT 1"))
        db_available = True
    except Exception as e:
        db_error = str(e)

    health_status = "healthy" if db_available else "degraded"
    status_code = status.HTTP_200_OK if db_available else status.HTTP_503_SERVICE_UNAVAILABLE

    response_payload = {
        "status": health_status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "project": settings.PROJECT_NAME,
        "environment": settings.ENVIRONMENT,
        "components": {
            "backend_server": {
                "status": "UP",
                "version": "1.0.0"
            },
            "database": {
                "status": "UP" if db_available else "DOWN",
                "type": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
                "error": db_error
            },
            "data_source_mode": {
                "demo_mode": settings.DEMO_MODE,
                "label": "DEMO / SIMULATED DATASET" if settings.DEMO_MODE else "PRODUCTION SENSORS"
            }
        }
    }

    if not db_available:
        raise HTTPException(status_code=status_code, detail=response_payload)

    return response_payload
