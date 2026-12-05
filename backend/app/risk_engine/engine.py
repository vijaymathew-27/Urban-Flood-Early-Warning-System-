"""FloodRiskEngine: converts environmental observations into a structured,
explainable flood-risk assessment.

The engine is a transparent weighted multi-factor heuristic for an academic
early-warning prototype. It does not constitute a scientifically validated
flood prediction; the result carries an explicit disclaimer and a
confidence/data-quality indicator so consumers know how much evidence the
assessment is based on.
"""

import math
from datetime import datetime, timezone
from typing import Dict, List, Optional

from app.risk_engine.classifier import RiskClassifier
from app.risk_engine.config import RiskEngineConfig, default_config
from app.risk_engine.models import (
    FACTOR_RAIN_ACCUM,
    FACTOR_RAIN_INTENSITY,
    FACTOR_RISE_RATE,
    FACTOR_VULNERABILITY,
    FACTOR_WATER_LEVEL,
    TELEMETRY_FACTORS,
    DataQuality,
    EnvironmentalObservation,
    FactorContribution,
    LocationProfile,
    RiskAssessmentResult,
    RiskLevel,
    level_rank,
)

# Human-readable names for telemetry inputs, used in "missing data" notes.
_MISSING_INPUT_NAMES = {
    FACTOR_RAIN_INTENSITY: "current rainfall intensity",
    FACTOR_RAIN_ACCUM: "3-hour accumulated rainfall",
    FACTOR_WATER_LEVEL: "current water level",
    FACTOR_RISE_RATE: "water-level rise rate",
}


class FloodRiskEngine:
    def __init__(
        self,
        config: RiskEngineConfig = None,
        classifier: RiskClassifier = None,
        ml_predictor=None,
    ):
        self.config = config or default_config()
        self.classifier = classifier or RiskClassifier(self.config)
        # Optional callable: features dict -> {"predicted_level": str, "confidence": float, ...}
        self.ml_predictor = ml_predictor

    def assess(
        self,
        observation: EnvironmentalObservation,
        location: Optional[LocationProfile] = None,
    ) -> RiskAssessmentResult:
        location = location or LocationProfile()
        location.validate()
        observation.validate()

        timestamp = observation.timestamp or datetime.now(timezone.utc)
        factors = self._compute_factors(observation, location)
        quality = self._data_quality(factors)

        score = self._composite_score(factors)
        level = self.classifier.classify(score)

        ml_result = None
        if quality is not DataQuality.INSUFFICIENT and self.ml_predictor is not None:
            ml_result = self._run_ml(observation, location)

        escalated = False
        if ml_result:
            ml_level_raw = ml_result.get("predicted_level")
            try:
                ml_level = RiskLevel(str(ml_level_raw).upper())
            except ValueError:
                ml_level = None
            ml_conf = float(ml_result.get("confidence", 0.0))
            if (
                ml_level is not None
                and level_rank(ml_level) > level_rank(level)
                and ml_conf >= self.config.data_quality.ml_escalation_min_confidence
            ):
                level = ml_level
                escalated = True

        contributing = self._contributing_factors(factors)
        if escalated and ml_result:
            contributing.append(
                self.config.contributing_factor_labels["ml_escalation"].format(
                    level=level.value,
                    confidence_pct=ml_result.get("confidence_pct", ml_result.get("confidence", 0.0) * 100.0),
                )
            )

        missing = [
            _MISSING_INPUT_NAMES[name]
            for name in TELEMETRY_FACTORS
            if factors[name].observed is None
        ]
        explanation = self._compose_explanation(level, contributing, missing, quality, observation.weather_condition)
        confidence = self._confidence(quality, ml_result, level, escalated)

        return RiskAssessmentResult(
            location=location.name,
            location_id=location.location_id,
            timestamp=timestamp,
            risk_score=score,
            risk_level=level,
            contributing_factors=contributing,
            explanation=explanation,
            recommended_action=self.classifier.recommended_action(level),
            confidence=confidence,
            data_quality=quality,
            factors=factors,
            ml_inference=ml_result,
            disclaimer=self.config.disclaimer,
        )

    # ------------------------------------------------------------------
    # Factor computation

    def _compute_factors(
        self, observation: EnvironmentalObservation, location: LocationProfile
    ) -> Dict[str, FactorContribution]:
        factors: Dict[str, FactorContribution] = {}

        def normalized(name: str, observed: Optional[float], reference: float) -> float:
            return min(100.0, max(0.0, (observed / reference) * 100.0))

        cfg = self.config.factors

        rate = observation.rainfall_rate_mm_h
        factors[FACTOR_RAIN_INTENSITY] = FactorContribution(
            name=FACTOR_RAIN_INTENSITY,
            observed=rate,
            value=0.0 if rate is None else normalized(FACTOR_RAIN_INTENSITY, max(0.0, rate), cfg[FACTOR_RAIN_INTENSITY].reference),
        )

        accum = observation.cumulative_3h_mm
        factors[FACTOR_RAIN_ACCUM] = FactorContribution(
            name=FACTOR_RAIN_ACCUM,
            observed=accum,
            value=0.0 if accum is None else normalized(FACTOR_RAIN_ACCUM, max(0.0, accum), cfg[FACTOR_RAIN_ACCUM].reference),
        )

        level_cm = observation.water_level_cm
        factors[FACTOR_WATER_LEVEL] = FactorContribution(
            name=FACTOR_WATER_LEVEL,
            observed=level_cm,
            value=(
                0.0
                if level_cm is None
                else normalized(FACTOR_WATER_LEVEL, level_cm / location.danger_water_level_cm, cfg[FACTOR_WATER_LEVEL].reference)
            ),
        )

        rise = observation.rate_of_rise_cm_h
        rise_value = 0.0
        rise_note = None
        if rise is not None:
            if rise < 0:
                rise_note = "Water level falling or stable; contributes no additional risk."
            else:
                rise_value = normalized(FACTOR_RISE_RATE, rise, cfg[FACTOR_RISE_RATE].reference)
        factors[FACTOR_RISE_RATE] = FactorContribution(
            name=FACTOR_RISE_RATE,
            observed=rise,
            value=rise_value,
            note=rise_note,
        )

        vuln = location.vulnerability_index
        vuln_note = None
        if vuln is None:
            vuln = 5.0
            vuln_note = "Vulnerability index unavailable; defaulted to 5.0."
        factors[FACTOR_VULNERABILITY] = FactorContribution(
            name=FACTOR_VULNERABILITY,
            observed=vuln,
            value=normalized(FACTOR_VULNERABILITY, vuln, cfg[FACTOR_VULNERABILITY].reference),
            note=vuln_note,
        )

        for f in factors.values():
            f.base_weight = cfg[f.name].weight

        self._apply_weights(factors)
        return factors

    def _apply_weights(self, factors: Dict[str, FactorContribution]) -> None:
        """Assign effective weights.

        Missing telemetry factors have their weight redistributed across the
        telemetry factors that did report, so a location can still be assessed
        from partial data. When fewer than two telemetry inputs reported, the
        redistribution would over-trust a single sensor, so raw configured
        weights are kept (a conservative choice).
        """
        available = [f for f in (factors[name] for name in TELEMETRY_FACTORS) if f.observed is not None]
        for f in factors.values():
            f.effective_weight = f.base_weight

        if 2 <= len(available) < len(TELEMETRY_FACTORS):
            pool = sum(f.base_weight for f in factors.values() if f.name in TELEMETRY_FACTORS)
            reported_weight = sum(f.base_weight for f in available)
            scale = pool / reported_weight
            for f in available:
                f.effective_weight = f.base_weight * scale

        for f in factors.values():
            f.contribution = f.value * f.effective_weight

    def _composite_score(self, factors: Dict[str, FactorContribution]) -> float:
        raw = sum(f.contribution for f in factors.values())
        return round(min(100.0, max(0.0, raw)), 1)

    # ------------------------------------------------------------------
    # Quality, ML, explanation

    def _data_quality(self, factors: Dict[str, FactorContribution]) -> DataQuality:
        missing = sum(1 for name in TELEMETRY_FACTORS if factors[name].observed is None)
        if missing == 0:
            return DataQuality.COMPLETE
        if missing == 1:
            return DataQuality.PARTIAL
        if missing == 2:
            return DataQuality.MINIMAL
        return DataQuality.INSUFFICIENT

    def _run_ml(self, observation: EnvironmentalObservation, location: LocationProfile) -> Optional[Dict]:
        if not all(
            math.isfinite(v)
            for v in (
                observation.rainfall_rate_mm_h if observation.rainfall_rate_mm_h is not None else 0.0,
                observation.cumulative_3h_mm if observation.cumulative_3h_mm is not None else 0.0,
                observation.water_level_cm if observation.water_level_cm is not None else 0.0,
                observation.rate_of_rise_cm_h if observation.rate_of_rise_cm_h is not None else 0.0,
            )
        ):
            return None
        features = {
            "rainfall_rate_mm_h": round(float(observation.rainfall_rate_mm_h or 0.0), 2),
            "cumulative_3h_mm": round(float(observation.cumulative_3h_mm or 0.0), 2),
            "water_level_cm": round(float(observation.water_level_cm or 0.0), 2),
            "water_level_ratio": round(float(observation.water_level_cm or 0.0) / location.danger_water_level_cm, 4),
            "rate_of_rise_cm_h": round(float(observation.rate_of_rise_cm_h or 0.0), 2),
            "vulnerability_index": round(float(location.vulnerability_index if location.vulnerability_index is not None else 5.0), 2),
            "drainage_capacity_score": round(float(location.drainage_capacity_score or 5.0), 2),
            "surge_intensity_interaction": round(
                float(observation.rainfall_rate_mm_h or 0.0) * max(0.0, float(observation.rate_of_rise_cm_h or 0.0)) / 100.0,
                4,
            ),
        }
        try:
            result = self.ml_predictor(features)
            return result if isinstance(result, dict) else None
        except Exception:
            return None

    def _contributing_factors(self, factors: Dict[str, FactorContribution]) -> List[str]:
        labels = []
        for name in (FACTOR_RAIN_INTENSITY, FACTOR_RAIN_ACCUM, FACTOR_WATER_LEVEL, FACTOR_RISE_RATE, FACTOR_VULNERABILITY):
            f = factors[name]
            if f.observed is None:
                continue
            threshold = self.config.factors[name].contributing_min
            if f.value >= threshold:
                labels.append(
                    self.config.contributing_factor_labels[name].format(observed=f.observed, percent=f.value)
                )
        return labels

    def _confidence(
        self,
        quality: DataQuality,
        ml_result: Optional[Dict],
        final_level: RiskLevel,
        escalated: bool,
    ) -> float:
        dq = self.config.data_quality
        base = {
            DataQuality.COMPLETE: dq.complete_confidence,
            DataQuality.PARTIAL: dq.partial_confidence,
            DataQuality.MINIMAL: dq.minimal_confidence,
            DataQuality.INSUFFICIENT: dq.insufficient_confidence,
        }[quality]
        if ml_result and escalated:
            return min(dq.max_confidence, max(base, float(ml_result.get("confidence", 0.0))))
        if ml_result and str(ml_result.get("predicted_level", "")).upper() == final_level.value:
            return min(dq.max_confidence, base + dq.ml_agreement_bonus)
        return base

    def _compose_explanation(
        self,
        level: RiskLevel,
        contributing: List[str],
        missing: List[str],
        quality: DataQuality,
        weather_condition: Optional[str],
    ) -> str:
        parts = [self.classifier.explanation_template(level)]
        if quality is DataQuality.INSUFFICIENT:
            parts.append(
                "Sensor telemetry is insufficient for a reliable assessment; "
                "this result reflects very limited evidence and low confidence."
            )
        elif contributing:
            parts.append("Primary drivers: " + "; ".join(contributing) + ".")
        if missing:
            parts.append("Unavailable inputs: " + ", ".join(missing) + ".")
        if weather_condition:
            parts.append(f"Weather condition reported: {weather_condition}.")
        return " ".join(parts)
