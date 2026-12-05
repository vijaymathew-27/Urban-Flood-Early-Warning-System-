"""Core data structures for the Flood Risk and Automatic Threat Detection Engine.

This package is intentionally free of database and web-framework dependencies
so the engine can be unit-tested and reused in isolation.
"""

import math
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional


class InvalidObservationError(ValueError):
    """Raised when an observation or location profile contains invalid values."""


class RiskLevel(str, Enum):
    LOW = "LOW"
    MODERATE = "MODERATE"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


_LEVEL_ORDER = [RiskLevel.LOW, RiskLevel.MODERATE, RiskLevel.HIGH, RiskLevel.CRITICAL]


def level_rank(level: "RiskLevel") -> int:
    return _LEVEL_ORDER.index(RiskLevel(level))


class DataQuality(str, Enum):
    COMPLETE = "COMPLETE"
    PARTIAL = "PARTIAL"
    MINIMAL = "MINIMAL"
    INSUFFICIENT = "INSUFFICIENT"


# Canonical factor identifiers used across config, engine and breakdowns.
FACTOR_RAIN_INTENSITY = "rainfall_intensity"
FACTOR_RAIN_ACCUM = "rainfall_accumulation"
FACTOR_WATER_LEVEL = "water_level"
FACTOR_RISE_RATE = "rise_rate"
FACTOR_VULNERABILITY = "vulnerability"

TELEMETRY_FACTORS = (
    FACTOR_RAIN_INTENSITY,
    FACTOR_RAIN_ACCUM,
    FACTOR_WATER_LEVEL,
    FACTOR_RISE_RATE,
)


@dataclass
class LocationProfile:
    """Static properties of a monitored location used by the engine."""

    location_id: Optional[int] = None
    name: str = "Unknown location"
    vulnerability_index: Optional[float] = 5.0
    warning_water_level_cm: Optional[float] = 60.0
    danger_water_level_cm: float = 100.0
    drainage_capacity_score: Optional[float] = 5.0

    def validate(self) -> None:
        if not isinstance(self.danger_water_level_cm, (int, float)) or self.danger_water_level_cm <= 0:
            raise InvalidObservationError("danger_water_level_cm must be a positive number")
        if self.warning_water_level_cm is not None and self.warning_water_level_cm <= 0:
            raise InvalidObservationError("warning_water_level_cm must be a positive number")
        for name, value in (
            ("vulnerability_index", self.vulnerability_index),
            ("drainage_capacity_score", self.drainage_capacity_score),
        ):
            if value is None:
                continue
            if not math.isfinite(value) or not (1.0 <= value <= 10.0):
                raise InvalidObservationError(f"{name} must be within the 1-10 range, got {value!r}")


@dataclass
class EnvironmentalObservation:
    """Environmental readings for one location at one point in time.

    Any field may be None when the corresponding sensor did not report;
    the engine handles missing data explicitly instead of assuming zero.
    """

    rainfall_rate_mm_h: Optional[float] = None
    cumulative_3h_mm: Optional[float] = None
    water_level_cm: Optional[float] = None
    rate_of_rise_cm_h: Optional[float] = None
    weather_condition: Optional[str] = None
    timestamp: Optional[datetime] = None

    def validate(self) -> None:
        for name in ("rainfall_rate_mm_h", "cumulative_3h_mm", "water_level_cm", "rate_of_rise_cm_h"):
            value = getattr(self, name)
            if value is None:
                continue
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                raise InvalidObservationError(f"{name} must be a finite number, got {value!r}")
        if self.rainfall_rate_mm_h is not None and self.rainfall_rate_mm_h < 0:
            raise InvalidObservationError("rainfall_rate_mm_h cannot be negative")
        if self.cumulative_3h_mm is not None and self.cumulative_3h_mm < 0:
            raise InvalidObservationError("cumulative_3h_mm cannot be negative")
        if self.water_level_cm is not None and self.water_level_cm < 0:
            raise InvalidObservationError("water_level_cm cannot be negative")


@dataclass
class FactorContribution:
    """Normalized (0-100) contribution of a single factor to the risk score."""

    name: str
    observed: Optional[float] = None
    value: float = 0.0
    base_weight: float = 0.0
    effective_weight: float = 0.0
    contribution: float = 0.0
    label: Optional[str] = None
    note: Optional[str] = None


@dataclass
class RiskAssessmentResult:
    """Structured output of FloodRiskEngine.assess()."""

    location: str
    location_id: Optional[int]
    timestamp: datetime
    risk_score: float
    risk_level: RiskLevel
    contributing_factors: List[str]
    explanation: str
    recommended_action: str
    confidence: float
    data_quality: DataQuality
    factors: Dict[str, FactorContribution] = field(default_factory=dict)
    ml_inference: Optional[Dict[str, Any]] = None
    disclaimer: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "location": self.location,
            "location_id": self.location_id,
            "timestamp": self.timestamp.isoformat(),
            "risk_score": self.risk_score,
            "risk_level": self.risk_level.value,
            "contributing_factors": list(self.contributing_factors),
            "explanation": self.explanation,
            "recommended_action": self.recommended_action,
            "confidence": round(self.confidence, 3),
            "data_quality": self.data_quality.value,
            "factors": {
                name: {
                    "observed": f.observed,
                    "value": round(f.value, 1),
                    "base_weight": round(f.base_weight, 4),
                    "effective_weight": round(f.effective_weight, 4),
                    "contribution": round(f.contribution, 1),
                    "note": f.note,
                }
                for name, f in self.factors.items()
            },
            "ml_inference": self.ml_inference,
            "disclaimer": self.disclaimer,
        }


@dataclass
class ThreatDetectionResult:
    """Outcome of ThreatDetector.evaluate()."""

    triggered: bool
    threat_type: Optional[str] = None
    severity: RiskLevel = RiskLevel.LOW
    trigger_reason: str = ""
    recommended_action: str = ""
    deescalate: bool = False
    deescalation_reason: str = ""
    conditions: Dict[str, bool] = field(default_factory=dict)


@dataclass
class AlertDecision:
    """Outcome of AlertDecisionService.decide()."""

    should_alert: bool
    severity: RiskLevel
    headline: str
    message: str
    recommended_action: str
    escalation: str = "NEW"  # NEW | ONGOING | ESCALATED
