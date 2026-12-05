from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.location import LocationCreate, LocationUpdate, LocationResponse
from app.services import location_service

router = APIRouter(prefix="/locations", tags=["Locations"])


@router.get("", response_model=List[LocationResponse])
def list_locations(db: Session = Depends(get_db)):
    """List all monitored urban locations with real-time risk, water level, and threat indicators."""
    return location_service.get_all_locations_with_status(db)


@router.post("", response_model=LocationResponse, status_code=status.HTTP_201_CREATED)
def create_location(loc_in: LocationCreate, db: Session = Depends(get_db)):
    """Register a new urban flood monitoring site."""
    loc = location_service.create_location(db, loc_in)
    return loc


@router.get("/{location_id}", response_model=LocationResponse)
def get_location(location_id: int, db: Session = Depends(get_db)):
    """Get location details by ID."""
    loc = location_service.get_location_by_id(db, location_id)
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")
    return loc


@router.put("/{location_id}", response_model=LocationResponse)
def update_location(location_id: int, loc_update: LocationUpdate, db: Session = Depends(get_db)):
    """Update location profile or threshold marks."""
    loc = location_service.update_location(db, location_id, loc_update)
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")
    return loc


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_location(location_id: int, db: Session = Depends(get_db)):
    """Delete a monitoring location."""
    success = location_service.delete_location(db, location_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")
    return None
