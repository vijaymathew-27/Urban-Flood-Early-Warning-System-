"""Configuration for the Flood Risk and Threat Detection Engine.

Thresholds, weights and message templates are loaded from risk_config.yaml so
they can be tuned without touching code. If the file is missing, malformed, or
PyYAML is unavailable, built-in defaults identical to the original hardcoded
values are used.
"""

import logging
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict

logger = logging.getLogger(__name__)

DEFAULT_CONFIG_PATH = Path(__file__).resolve().parents[2] / "risk_config.yaml"

DISCLAIMER = (
    "Heuristic risk estimate from an academic early-warning prototype. "
    "Not a scientifically validated flood prediction."
)


@dataclass(frozen=True)
class FactorConfig:
    weight: float
    reference: float  # observed value (or ratio) that maps to a factor score of 100
    contributing_min: float = 50.0  # normalized score above which the factor is listed as contributing


@dataclass(frozen=True)
class ClassificationConfig:
    moderate_min: float = 35.0
    high_min: float = 60.0
    critical_min: float = 80.0


@dataclass(frozen=True)
class DataQualityConfig:
    complete_confidence: float = 0.85
    partial_confidence: float = 0.65
    minimal_confidence: float = 0.40
    insufficient_confidence: float = 0.10
    ml_escalation_min_confidence: float = 0.85
    ml_agreement_bonus: float = 0.05
    max_confidence: float = 0.95


@dataclass(frozen=True)
class ThreatConfig:
    rapid_surge_cm_h: float = 15.0
    rapid_surge_warning_fraction: float = 0.7
    cloudburst_rainfall_mm_h: float = 30.0
    cloudburst_min_vulnerability: float = 7.0
    compound_risk_min: float = 80.0
    deescalation_warning_fraction: float = 0.9
    min_alert_severity: str = "HIGH"


@dataclass(frozen=True)
class RiskEngineConfig:
    factors: Dict[str, FactorConfig]
    classification: ClassificationConfig
    data_quality: DataQualityConfig
    threat: ThreatConfig
    actions: Dict[str, str]
    explanations: Dict[str, str]
    contributing_factor_labels: Dict[str, str]
    disclaimer: str = DISCLAIMER


def _default_factor_configs() -> Dict[str, FactorConfig]:
    return {
        "rainfall_intensity": FactorConfig(weight=0.25, reference=50.0),
        "rainfall_accumulation": FactorConfig(weight=0.20, reference=100.0),
        "water_level": FactorConfig(weight=0.30, reference=1.0),  # reference = ratio of danger mark
        "rise_rate": FactorConfig(weight=0.15, reference=30.0),
        "vulnerability": FactorConfig(weight=0.10, reference=10.0, contributing_min=70.0),
    }


def default_config() -> RiskEngineConfig:
    return RiskEngineConfig(
        factors=_default_factor_configs(),
        classification=ClassificationConfig(),
        data_quality=DataQualityConfig(),
        threat=ThreatConfig(),
        actions={
            "LOW": "No immediate action required. Continue routine monitoring.",
            "MODERATE": "Advise operators to monitor the location and verify that drainage systems are operating normally.",
            "HIGH": "Monitor the location closely and prepare precautionary measures.",
            "CRITICAL": (
                "IMMEDIATE RESPONSE: restrict access to the location, redirect traffic, "
                "activate stormwater pumps, and notify emergency services."
            ),
        },
        explanations={
            "LOW": "Current environmental conditions are within normal limits and no significant flood threat indicators were observed.",
            "MODERATE": "Rainfall or water levels are elevated but remain below danger thresholds; conditions indicate a developing flood risk that warrants attention.",
            "HIGH": "Current environmental conditions indicate an elevated flood threat.",
            "CRITICAL": "Multiple danger indicators have been breached simultaneously, indicating an immediate and severe flood threat.",
        },
        contributing_factor_labels={
            "rainfall_intensity": "Heavy rainfall ({observed:.1f} mm/h)",
            "rainfall_accumulation": "High accumulated rainfall ({observed:.1f} mm over the last 3h)",
            "water_level": "Water level at {percent:.0f}% of the danger mark",
            "rise_rate": "Water level rising rapidly (+{observed:.1f} cm/h)",
            "vulnerability": "Highly flood-vulnerable location (vulnerability index {observed:.1f}/10)",
            "ml_escalation": "ML model escalated risk to {level} with {confidence_pct:.0f}% confidence",
        },
        disclaimer=DISCLAIMER,
    )


def _config_from_mapping(data: Dict[str, Any]) -> RiskEngineConfig:
    defaults = default_config()

    factors_raw = data.get("risk_factors") or {}
    factors: Dict[str, FactorConfig] = {}
    for key, fallback in defaults.factors.items():
        section = factors_raw.get(key) or {}
        factors[key] = FactorConfig(
            weight=float(section.get("weight", fallback.weight)),
            reference=float(section.get("reference", fallback.reference)),
            contributing_min=float(section.get("contributing_min", fallback.contributing_min)),
        )

    cls_raw = data.get("classification") or {}
    classification = ClassificationConfig(
        moderate_min=float(cls_raw.get("moderate_min", defaults.classification.moderate_min)),
        high_min=float(cls_raw.get("high_min", defaults.classification.high_min)),
        critical_min=float(cls_raw.get("critical_min", defaults.classification.critical_min)),
    )

    dq_raw = data.get("data_quality") or {}
    d = defaults.data_quality
    data_quality = DataQualityConfig(
        complete_confidence=float(dq_raw.get("complete_confidence", d.complete_confidence)),
        partial_confidence=float(dq_raw.get("partial_confidence", d.partial_confidence)),
        minimal_confidence=float(dq_raw.get("minimal_confidence", d.minimal_confidence)),
        insufficient_confidence=float(dq_raw.get("insufficient_confidence", d.insufficient_confidence)),
        ml_escalation_min_confidence=float(dq_raw.get("ml_escalation_min_confidence", d.ml_escalation_min_confidence)),
        ml_agreement_bonus=float(dq_raw.get("ml_agreement_bonus", d.ml_agreement_bonus)),
        max_confidence=float(dq_raw.get("max_confidence", d.max_confidence)),
    )

    t_raw = data.get("threat_detection") or {}
    t = defaults.threat
    threat = ThreatConfig(
        rapid_surge_cm_h=float(t_raw.get("rapid_surge_cm_h", t.rapid_surge_cm_h)),
        rapid_surge_warning_fraction=float(t_raw.get("rapid_surge_warning_fraction", t.rapid_surge_warning_fraction)),
        cloudburst_rainfall_mm_h=float(t_raw.get("cloudburst_rainfall_mm_h", t.cloudburst_rainfall_mm_h)),
        cloudburst_min_vulnerability=float(t_raw.get("cloudburst_min_vulnerability", t.cloudburst_min_vulnerability)),
        compound_risk_min=float(t_raw.get("compound_risk_min", t.compound_risk_min)),
        deescalation_warning_fraction=float(t_raw.get("deescalation_warning_fraction", t.deescalation_warning_fraction)),
        min_alert_severity=str(t_raw.get("min_alert_severity", t.min_alert_severity)),
    )

    return RiskEngineConfig(
        factors=factors,
        classification=classification,
        data_quality=data_quality,
        threat=threat,
        actions={**defaults.actions, **(data.get("recommended_actions") or {})},
        explanations={**defaults.explanations, **(data.get("explanations") or {})},
        contributing_factor_labels={**defaults.contributing_factor_labels, **(data.get("contributing_factor_labels") or {})},
        disclaimer=str(data.get("disclaimer", defaults.disclaimer)),
    )


def load_risk_config(path: Any = None) -> RiskEngineConfig:
    """Load engine configuration from YAML, falling back to defaults."""
    if path is not None:
        config_path = Path(path)
    else:
        config_path = Path(os.environ.get("RISK_CONFIG_PATH", str(DEFAULT_CONFIG_PATH)))

    if not config_path.exists():
        logger.warning("Risk config file not found at %s; using built-in defaults.", config_path)
        return default_config()

    try:
        import yaml

        with open(config_path, "r", encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
        return _config_from_mapping(data if isinstance(data, dict) else {})
    except Exception as exc:
        logger.warning("Could not parse risk config at %s (%s); using built-in defaults.", config_path, exc)
        return default_config()
