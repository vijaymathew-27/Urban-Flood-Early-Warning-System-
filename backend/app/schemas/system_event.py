from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class SystemEventResponse(BaseModel):
    id: int
    event_type: str
    severity: str
    source_module: str
    message: str
    details_json: Optional[str] = None
    timestamp: datetime

    class Config:
        from_attributes = True
