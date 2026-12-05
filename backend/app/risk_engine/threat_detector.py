"""ThreatDetector: transparent rule-based detection of imminent flood threats.

Rules are evaluated in priority order; the first matching rule determines the
threat type and severity. Thresholds come from RiskEngineConfig so they can be
tuned in risk_config.yaml without code changes.
"""

from typing import Optional

from app.risk_engine.config import RiskEngineConfig, default_config
from app.risk_engine.models import (
    EnvironmentalObservation,
    LocationProfile,
    RiskLevel,
    ThreatDetectionResult,
)


class ThreatDetector:
    WATER_LEVEL_EXCEEDED = "WATER_LEVEL_EXCEEDED"
    RAPID_SURGE_DETECTED = "RAPID_SURGE_DETECTED"
    CLOUDBURST_VULNERABILITY = "CLOUDBURST_VULNERABILITY"
    COMPOUND_RISK_SPIKE = "COMPOUND_RISK_SPIKE"

    def __init__(self, config: RiskEngineConfig = None):
        self.config = config or default_config()

    def evaluate(
        self,
        observation: EnvironmentalObservation,
        location: LocationProfile,
        risk_score: Optional[float] = None,
    ) -> ThreatDetectionResult:
        """Evaluate threat rules for one location.

        Missing readings simply cannot trigger their rule (a rule requires the
        input it protects); they never invalidate the other rules.
        """
        cfg = self.config.threat
        t = self.config.actions
        wl = observation.water_level_cm
        rise = observation.rate_of_rise_cm_h
        rain = observation.rainfall_rate_mm_h
        vuln = location.vulnerability_index

        danger_breached = wl is not None and wl >= location.danger_water_level_cm
        warning_level = (location.warning_water_level_cm or 0.0) * cfg.rapid_surge_warning_fraction
        rapid_surge = (
            rise is not None
            and rise >= cfg.rapid_surge_cm_h
            and wl is not None
            and wl >= warning_level
        )
        cloudburst = (
            rain is not None
            and rain >= cfg.cloudburst_rainfall_mm_h
            and vuln is not None
            and vuln >= cfg.cloudburst_min_vulnerability
        )
        compound = risk_score is not None and risk_score >= cfg.compound_risk_min

        conditions = {
            self.WATER_LEVEL_EXCEEDED: danger_breached,
            self.RAPID_SURGE_DETECTED: rapid_surge,
            self.CLOUDBURST_VULNERABILITY: cloudburst,
            self.COMPOUND_RISK_SPIKE: compound,
        }

        if danger_breached:
            return self._result(
                True,
                self.WATER_LEVEL_EXCEEDED,
                RiskLevel.CRITICAL,
                f"Water level reached {wl:.1f} cm, strictly breaching the danger mark "
                f"({location.danger_water_level_cm:.1f} cm).",
                t["CRITICAL"],
                conditions,
            )
        if rapid_surge:
            return self._result(
                True,
                self.RAPID_SURGE_DETECTED,
                RiskLevel.HIGH,
                f"Rapid water surge detected (+{rise:.1f} cm/h). Current level: {wl:.1f} cm.",
                t["HIGH"],
                conditions,
            )
        if cloudburst:
            return self._result(
                True,
                self.CLOUDBURST_VULNERABILITY,
                RiskLevel.HIGH,
                f"Torrential rainfall ({rain:.1f} mm/h) detected over a high-vulnerability "
                f"zone ({vuln:.1f}/10).",
                t["HIGH"],
                conditions,
            )
        if compound:
            return self._result(
                True,
                self.COMPOUND_RISK_SPIKE,
                RiskLevel.CRITICAL,
                f"Composite multi-factor flood risk score reached {risk_score:.1f}/100.",
                t["CRITICAL"],
                conditions,
            )

        # De-escalation: receded comfortably below the warning mark with a
        # non-rising water level. The caller decides what to resolve.
        deescalate = (
            wl is not None
            and rise is not None
            and wl < (location.warning_water_level_cm or 0.0) * cfg.deescalation_warning_fraction
            and rise <= 0.0
        )
        reason = ""
        if deescalate:
            reason = (
                f"Water level receded to {wl:.1f} cm ({rise:+.1f} cm/h), below the recovery "
                f"margin ({(location.warning_water_level_cm or 0.0) * cfg.deescalation_warning_fraction:.1f} cm)."
            )
        return ThreatDetectionResult(
            triggered=False,
            deescalate=deescalate,
            deescalation_reason=reason,
            conditions=conditions,
        )

    @staticmethod
    def _result(
        triggered: bool,
        threat_type: str,
        severity: RiskLevel,
        reason: str,
        action: str,
        conditions: dict,
    ) -> ThreatDetectionResult:
        return ThreatDetectionResult(
            triggered=triggered,
            threat_type=threat_type,
            severity=severity,
            trigger_reason=reason,
            recommended_action=action,
            conditions=conditions,
        )
