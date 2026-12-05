"""AlertDecisionService: turns threat detections into alert-copy decisions.

Decides whether an alert should be issued for a given severity, and produces
the headline, message and recommended action. The service holds no state;
escalation tracking is supplied by the caller.
"""

from typing import Optional

from app.risk_engine.config import RiskEngineConfig, default_config
from app.risk_engine.models import AlertDecision, LocationProfile, RiskLevel, ThreatDetectionResult, level_rank


class AlertDecisionService:
    def __init__(self, config: RiskEngineConfig = None):
        self.config = config or default_config()

    def decide(
        self,
        severity: str,
        threat_type: str,
        trigger_reason: str,
        location: LocationProfile,
        previous_severity: Optional[str] = None,
    ) -> AlertDecision:
        severity_level = RiskLevel(str(severity).upper())
        min_alert = RiskLevel(self.config.threat.min_alert_severity)

        if previous_severity:
            try:
                previous = RiskLevel(str(previous_severity).upper())
            except ValueError:
                previous = None
            escalation = "ONGOING"
            if previous is not None and level_rank(severity_level) > level_rank(previous):
                escalation = "ESCALATED"
        else:
            escalation = "NEW"

        return AlertDecision(
            should_alert=level_rank(severity_level) >= level_rank(min_alert),
            severity=severity_level,
            headline=f"AUTOMATIC THREAT WARNING: {location.name} [{severity_level.value}]",
            message=trigger_reason,
            recommended_action=self.config.actions[severity_level.value],
            escalation=escalation,
        )

    def decide_for_detection(
        self,
        detection: ThreatDetectionResult,
        location: LocationProfile,
        previous_severity: Optional[str] = None,
    ) -> AlertDecision:
        return self.decide(
            severity=detection.severity.value,
            threat_type=detection.threat_type or "",
            trigger_reason=detection.trigger_reason,
            location=location,
            previous_severity=previous_severity,
        )
