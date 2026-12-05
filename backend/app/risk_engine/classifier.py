"""RiskClassifier: maps a composite risk score to a discrete risk level."""

from app.risk_engine.config import RiskEngineConfig, default_config
from app.risk_engine.models import RiskLevel


class RiskClassifier:
    def __init__(self, config: RiskEngineConfig = None):
        self.config = config or default_config()

    def classify(self, risk_score: float) -> RiskLevel:
        c = self.config.classification
        if risk_score >= c.critical_min:
            return RiskLevel.CRITICAL
        if risk_score >= c.high_min:
            return RiskLevel.HIGH
        if risk_score >= c.moderate_min:
            return RiskLevel.MODERATE
        return RiskLevel.LOW

    def recommended_action(self, level: RiskLevel) -> str:
        return self.config.actions[level.value]

    def explanation_template(self, level: RiskLevel) -> str:
        return self.config.explanations[level.value]
