"""Modular Flood Risk and Automatic Threat Detection Engine.

Pure-Python, dependency-light package (no DB or web framework) so the logic
can be tested and reused independently. Thresholds live in risk_config.yaml.

Exposes:
    FloodRiskEngine      - observations -> structured RiskAssessmentResult
    RiskClassifier       - score -> LOW/MODERATE/HIGH/CRITICAL
    ThreatDetector       - rule-based imminent-threat detection
    AlertDecisionService - threat -> alert copy and escalation decision
"""

from app.risk_engine.alerts import AlertDecisionService
from app.risk_engine.classifier import RiskClassifier
from app.risk_engine.config import (
    DEFAULT_CONFIG_PATH,
    RiskEngineConfig,
    default_config,
    load_risk_config,
)
from app.risk_engine.engine import FloodRiskEngine
from app.risk_engine.models import (
    FACTOR_RAIN_ACCUM,
    FACTOR_RAIN_INTENSITY,
    FACTOR_RISE_RATE,
    FACTOR_VULNERABILITY,
    FACTOR_WATER_LEVEL,
    TELEMETRY_FACTORS,
    AlertDecision,
    DataQuality,
    EnvironmentalObservation,
    FactorContribution,
    InvalidObservationError,
    LocationProfile,
    RiskAssessmentResult,
    RiskLevel,
    ThreatDetectionResult,
    level_rank,
)
from app.risk_engine.threat_detector import ThreatDetector

__all__ = [
    "AlertDecision",
    "AlertDecisionService",
    "DataQuality",
    "DEFAULT_CONFIG_PATH",
    "EnvironmentalObservation",
    "FactorContribution",
    "FloodRiskEngine",
    "InvalidObservationError",
    "LocationProfile",
    "RiskAssessmentResult",
    "RiskClassifier",
    "RiskEngineConfig",
    "RiskLevel",
    "ThreatDetectionResult",
    "ThreatDetector",
    "default_config",
    "level_rank",
    "load_risk_config",
    "FACTOR_RAIN_ACCUM",
    "FACTOR_RAIN_INTENSITY",
    "FACTOR_RISE_RATE",
    "FACTOR_VULNERABILITY",
    "FACTOR_WATER_LEVEL",
    "TELEMETRY_FACTORS",
]
