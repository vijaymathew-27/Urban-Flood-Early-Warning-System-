from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.simulation_service import (
    get_available_scenarios,
    inject_scenario,
    reset_to_dry_baseline,
    estimate_area_impact,
)

router = APIRouter(prefix="/simulation", tags=["Viva Demonstration Simulation"])


class ScenarioTriggerRequest(BaseModel):
    scenario: str = Field(..., description="ID of the scenario to trigger: 'monsoon_cloudburst', 'moderate_storm', 'receding_water', 'reset_baseline'")
    location_id: Optional[int] = Field(None, description="Optional target location ID to pinpoint crisis")


class AreaImpactRequest(BaseModel):
    location_id: int = Field(..., gt=0)
    rainfall_rate_mm_h: float = Field(40.0, ge=0.0, le=500.0)
    cumulative_3h_mm: float = Field(50.0, ge=0.0, le=1500.0)
    water_level_cm: float = Field(100.0, ge=0.0, le=2000.0)
    rate_of_rise_cm_h: float = Field(20.0, ge=-500.0, le=500.0)
    affected_area_km2: float = Field(1.0, gt=0.0, le=500.0)


class ScenarioInfo(BaseModel):
    id: str
    name: str
    severity: str
    description: str
    target_location: str
    expected_result: str


@router.get("/scenarios", response_model=List[ScenarioInfo])
def list_scenarios():
    """Returns available Viva demonstration crisis simulation presets."""
    return get_available_scenarios()


@router.post("/impact-estimate", status_code=status.HTTP_200_OK)
def simulate_area_impact(payload: AreaImpactRequest, db: Session = Depends(get_db)):
    """Estimate relative impact at a monitored location without changing telemetry."""
    try:
        return {
            "success": True,
            "data": estimate_area_impact(
                db=db,
                location_id=payload.location_id,
                rainfall_rate_mm_h=payload.rainfall_rate_mm_h,
                cumulative_3h_mm=payload.cumulative_3h_mm,
                water_level_cm=payload.water_level_cm,
                rate_of_rise_cm_h=payload.rate_of_rise_cm_h,
                affected_area_km2=payload.affected_area_km2,
            ),
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


@router.post("/scenario", status_code=status.HTTP_200_OK)
def trigger_scenario(payload: ScenarioTriggerRequest, db: Session = Depends(get_db)):
    """
    Injects a live demonstration scenario into the telemetry & risk engine.
    Allows examiners and evaluators to observe immediate risk escalation,
    threat alarms, and auto-recovery without waiting.
    """
    try:
        result = inject_scenario(
            db=db,
            scenario_id=payload.scenario,
            location_id=payload.location_id
        )
        return {
            "success": True,
            "data": result
        }
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Simulation injection failed: {str(e)}"
        )


@router.post("/reset", status_code=status.HTTP_200_OK)
def reset_simulation(db: Session = Depends(get_db)):
    """Resets all 6 urban stations to safe, dry baseline conditions and clears active alarms."""
    try:
        result = reset_to_dry_baseline(db)
        return {
            "success": True,
            "data": result
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Simulation reset failed: {str(e)}"
        )
