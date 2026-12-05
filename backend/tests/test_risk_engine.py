"""Unit tests for the modular Flood Risk and Automatic Threat Detection Engine.

The engine package (app.risk_engine) is pure Python with no database or web
framework dependencies, so these tests run fully in isolation. Thresholds are
loaded from backend/risk_config.yaml via load_risk_config().
"""

import math
from datetime import datetime, timezone

import pytest

from app.risk_engine import (
    AlertDecisionService,
    DataQuality,
    EnvironmentalObservation,
    FloodRiskEngine,
    InvalidObservationError,
    LocationProfile,
    RiskClassifier,
    RiskLevel,
    ThreatDetector,
    load_risk_config,
)

# Reference scenario numbers below follow the documented formula:
#   factor = min(100, observed / reference * 100)
#   score  = sum(weight * factor)  (weights: .25 rain, .20 accum,
#                                   .30 water, .15 rise, .10 vulnerability)


@pytest.fixture(scope="module")
def config():
    return load_risk_config()


@pytest.fixture(scope="module")
def engine(config):
    return FloodRiskEngine(config=config)


@pytest.fixture(scope="module")
def detector(config):
    return ThreatDetector(config=config)


@pytest.fixture(scope="module")
def alert_service(config):
    return AlertDecisionService(config=config)


@pytest.fixture
def location():
    return LocationProfile(
        name="Central Underpass",
        location_id=1,
        vulnerability_index=5.0,
        warning_water_level_cm=60.0,
        danger_water_level_cm=100.0,
    )


# ---------------------------------------------------------------------------
# Risk-level scenarios
# ---------------------------------------------------------------------------


def test_low_risk_scenario(engine, location):
    # 0.25*4 + 0.20*5 + 0.30*20 + 0.15*3.3 + 0.10*50 = 13.5 -> LOW
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=2.0,
            cumulative_3h_mm=5.0,
            water_level_cm=20.0,
            rate_of_rise_cm_h=1.0,
        ),
        location,
    )
    assert result.risk_score == 13.5
    assert result.risk_level is RiskLevel.LOW
    assert result.data_quality is DataQuality.COMPLETE
    assert result.confidence >= 0.8
    assert result.contributing_factors == []
    assert result.recommended_action
    assert "prototype" in result.disclaimer.lower()


def test_moderate_risk_scenario(engine, location):
    # 0.25*40 + 0.20*30 + 0.30*50 + 0.15*20 + 0.10*50 = 39.0 -> MODERATE
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=20.0,
            cumulative_3h_mm=30.0,
            water_level_cm=50.0,
            rate_of_rise_cm_h=6.0,
        ),
        location,
    )
    assert result.risk_score == 39.0
    assert result.risk_level is RiskLevel.MODERATE
    assert result.data_quality is DataQuality.COMPLETE


def test_high_risk_scenario(engine, location):
    # 0.25*70 + 0.20*50 + 0.30*70 + 0.15*50 + 0.10*50 = 61.0 -> HIGH
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=35.0,
            cumulative_3h_mm=50.0,
            water_level_cm=70.0,
            rate_of_rise_cm_h=15.0,
        ),
        location,
    )
    assert result.risk_score == 61.0
    assert result.risk_level is RiskLevel.HIGH
    assert "Heavy rainfall (35.0 mm/h)" in result.contributing_factors
    assert "Water level rising rapidly (+15.0 cm/h)" in result.contributing_factors
    assert result.explanation.startswith(
        "Current environmental conditions indicate an elevated flood threat."
    )
    assert result.recommended_action == "Monitor the location closely and prepare precautionary measures."


def test_critical_risk_scenario(engine, location):
    # Capped factors: 0.25*100 + 0.20*85 + 0.30*100 + 0.15*100 + 0.10*50 = 92.0
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=65.0,
            cumulative_3h_mm=85.0,
            water_level_cm=125.0,
            rate_of_rise_cm_h=32.0,
        ),
        location,
    )
    assert result.risk_score == 92.0
    assert result.risk_level is RiskLevel.CRITICAL
    assert "Water level at 100% of the danger mark" in result.contributing_factors
    assert "IMMEDIATE RESPONSE" in result.recommended_action


# ---------------------------------------------------------------------------
# Missing data
# ---------------------------------------------------------------------------


def test_missing_data_minimal_quality(engine, location):
    # Rainfall sensors silent; water telemetry still reported.
    # Renormalized telemetry weights: water .60, rise .30, vulnerability .10
    # 0.60*80 + 0.30*30 + 0.10*50 = 62.0 -> HIGH, but flagged as minimal data.
    result = engine.assess(
        EnvironmentalObservation(water_level_cm=80.0, rate_of_rise_cm_h=9.0),
        location,
    )
    assert result.risk_score == 62.0
    assert result.risk_level is RiskLevel.HIGH
    assert result.data_quality is DataQuality.MINIMAL
    assert result.confidence == 0.40
    assert "Unavailable inputs: current rainfall intensity, 3-hour accumulated rainfall." in result.explanation


def test_missing_data_partial_quality(engine, location):
    # One missing input (rise rate); weights renormalized across the rest.
    # scale = 0.90 / (0.25+0.20+0.30) = 1.2
    # 1.2*(0.25*40 + 0.20*30 + 0.30*80) + 0.10*50 = 53.0 -> MODERATE, partial data.
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=20.0,
            cumulative_3h_mm=30.0,
            water_level_cm=80.0,
        ),
        location,
    )
    assert result.risk_score == 53.0
    assert result.risk_level is RiskLevel.MODERATE
    assert result.data_quality is DataQuality.PARTIAL
    assert result.confidence == 0.65
    assert "Unavailable inputs: water-level rise rate." in result.explanation


def test_missing_data_insufficient_quality(engine, location):
    # Only static vulnerability available; almost no evidence.
    # 0.25*100 (rain alone) + 0.10*50 = 30.0, but confidence is minimal.
    result = engine.assess(
        EnvironmentalObservation(rainfall_rate_mm_h=60.0),
        location,
    )
    assert result.risk_score == 30.0
    assert result.risk_level is RiskLevel.LOW
    assert result.data_quality is DataQuality.INSUFFICIENT
    assert result.confidence <= 0.15
    assert "insufficient" in result.explanation.lower()


def test_no_telemetry_at_all(engine, location):
    result = engine.assess(EnvironmentalObservation(), location)
    assert result.risk_level is RiskLevel.LOW
    assert result.data_quality is DataQuality.INSUFFICIENT
    assert result.confidence <= 0.15


# ---------------------------------------------------------------------------
# Invalid data
# ---------------------------------------------------------------------------


def test_invalid_data_rejected(engine, location):
    bad_observations = [
        EnvironmentalObservation(rainfall_rate_mm_h=-1.0),
        EnvironmentalObservation(water_level_cm=-5.0),
        EnvironmentalObservation(cumulative_3h_mm=-0.1),
        EnvironmentalObservation(rainfall_rate_mm_h=float("nan")),
        EnvironmentalObservation(water_level_cm=float("inf")),
        EnvironmentalObservation(rainfall_rate_mm_h="heavy"),  # non-numeric
    ]
    for obs in bad_observations:
        with pytest.raises(InvalidObservationError):
            engine.assess(obs, location)


def test_invalid_location_profile_rejected(engine):
    with pytest.raises(InvalidObservationError):
        engine.assess(
            EnvironmentalObservation(rainfall_rate_mm_h=5.0),
            LocationProfile(danger_water_level_cm=0.0),
        )
    with pytest.raises(InvalidObservationError):
        engine.assess(
            EnvironmentalObservation(rainfall_rate_mm_h=5.0),
            LocationProfile(vulnerability_index=11.0),
        )


def test_negative_rise_rate_contributes_nothing(engine, location):
    # Falling water level must not add risk.
    falling = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=2.0,
            cumulative_3h_mm=5.0,
            water_level_cm=20.0,
            rate_of_rise_cm_h=-12.0,
        ),
        location,
    )
    assert falling.factors["rise_rate"].value == 0.0
    assert falling.factors["rise_rate"].observed == -12.0
    assert falling.risk_level is RiskLevel.LOW


# ---------------------------------------------------------------------------
# Automatic threat detection
# ---------------------------------------------------------------------------


def test_rapidly_increasing_water_level_triggers_surge_threat(detector, location):
    # +20 cm/h at 85 cm (>= 70% of the 60 cm warning mark) -> HIGH surge threat.
    detection = detector.evaluate(
        EnvironmentalObservation(water_level_cm=85.0, rate_of_rise_cm_h=20.0),
        location,
    )
    assert detection.triggered is True
    assert detection.threat_type == ThreatDetector.RAPID_SURGE_DETECTED
    assert detection.severity is RiskLevel.HIGH
    assert "Rapid water surge" in detection.trigger_reason


def test_danger_mark_breach_triggers_critical_threat(detector, location):
    detection = detector.evaluate(
        EnvironmentalObservation(water_level_cm=110.0, rate_of_rise_cm_h=2.0),
        location,
    )
    assert detection.triggered is True
    assert detection.threat_type == ThreatDetector.WATER_LEVEL_EXCEEDED
    assert detection.severity is RiskLevel.CRITICAL


def test_rapidly_increasing_rainfall_triggers_cloudburst_threat(detector, location):
    vulnerable = LocationProfile(
        name="Low-lying slum",
        vulnerability_index=8.0,
        warning_water_level_cm=60.0,
        danger_water_level_cm=100.0,
    )
    detection = detector.evaluate(
        EnvironmentalObservation(rainfall_rate_mm_h=45.0),
        vulnerable,
    )
    assert detection.triggered is True
    assert detection.threat_type == ThreatDetector.CLOUDBURST_VULNERABILITY
    assert detection.severity is RiskLevel.HIGH


def test_cloudburst_ignored_in_low_vulnerability_zone(detector, location):
    # Same intense rain over a robust zone (vulnerability 5/10) -> no threat.
    detection = detector.evaluate(
        EnvironmentalObservation(rainfall_rate_mm_h=45.0),
        location,
    )
    assert detection.triggered is False
    assert detection.deescalate is False


def test_compound_risk_spike_threat(detector, location):
    detection = detector.evaluate(
        EnvironmentalObservation(water_level_cm=30.0, rate_of_rise_cm_h=0.0),
        location,
        risk_score=88.0,
    )
    assert detection.triggered is True
    assert detection.threat_type == ThreatDetector.COMPOUND_RISK_SPIKE
    assert detection.severity is RiskLevel.CRITICAL


def test_threat_deescalation(detector, location):
    # Water receded below 90% of the warning mark and no longer rising.
    detection = detector.evaluate(
        EnvironmentalObservation(water_level_cm=40.0, rate_of_rise_cm_h=-2.0),
        location,
    )
    assert detection.triggered is False
    assert detection.deescalate is True
    assert "receded" in detection.deescalation_reason


def test_threat_detector_handles_missing_readings(detector, location):
    detection = detector.evaluate(EnvironmentalObservation(), location)
    assert detection.triggered is False
    assert detection.deescalate is False


# ---------------------------------------------------------------------------
# RiskClassifier boundaries
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "score,expected",
    [
        (0.0, RiskLevel.LOW),
        (34.9, RiskLevel.LOW),
        (35.0, RiskLevel.MODERATE),
        (59.9, RiskLevel.MODERATE),
        (60.0, RiskLevel.HIGH),
        (79.9, RiskLevel.HIGH),
        (80.0, RiskLevel.CRITICAL),
        (100.0, RiskLevel.CRITICAL),
    ],
)
def test_classifier_boundaries(config, score, expected):
    assert RiskClassifier(config).classify(score) is expected


# ---------------------------------------------------------------------------
# Structured result contract
# ---------------------------------------------------------------------------


def test_structured_result_contains_all_required_fields(engine, location):
    ts = datetime(2026, 10, 6, 12, 0, tzinfo=timezone.utc)
    result = engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=35.0,
            cumulative_3h_mm=50.0,
            water_level_cm=70.0,
            rate_of_rise_cm_h=15.0,
            weather_condition="Heavy rain",
            timestamp=ts,
        ),
        location,
    )
    assert result.location == "Central Underpass"
    assert result.location_id == 1
    assert result.timestamp == ts
    assert isinstance(result.risk_score, float)
    assert isinstance(result.risk_level, RiskLevel)
    assert isinstance(result.contributing_factors, list) and result.contributing_factors
    assert result.explanation
    assert result.recommended_action
    assert 0.0 <= result.confidence <= 1.0
    assert isinstance(result.data_quality, DataQuality)
    assert "Heavy rain" in result.explanation

    payload = result.to_dict()
    for key in (
        "location",
        "timestamp",
        "risk_score",
        "risk_level",
        "contributing_factors",
        "explanation",
        "recommended_action",
        "confidence",
        "data_quality",
        "disclaimer",
    ):
        assert key in payload


def test_engine_uses_provided_observation_timestamp(engine, location):
    result = engine.assess(
        EnvironmentalObservation(water_level_cm=10.0, timestamp=datetime(2026, 1, 1, tzinfo=timezone.utc)),
        location,
    )
    assert result.timestamp == datetime(2026, 1, 1, tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# ML integration (stubbed; no sklearn dependency in these tests)
# ---------------------------------------------------------------------------


def test_ml_escalation_with_confident_stub(engine, location):
    def stub_predictor(features):
        return {
            "predicted_level": "CRITICAL",
            "confidence": 0.9,
            "confidence_pct": 90.0,
            "model_type": "StubClassifier",
        }

    ml_engine = FloodRiskEngine(config=engine.config, ml_predictor=stub_predictor)
    result = ml_engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=20.0,
            cumulative_3h_mm=30.0,
            water_level_cm=50.0,
            rate_of_rise_cm_h=6.0,
        ),
        location,
    )
    # Rule-based score is 40 (MODERATE); confident ML escalation -> CRITICAL.
    assert result.risk_level is RiskLevel.CRITICAL
    assert any("ML model escalated" in c for c in result.contributing_factors)
    assert result.ml_inference["model_type"] == "StubClassifier"


def test_ml_low_confidence_stub_does_not_escalate(engine, location):
    def stub_predictor(features):
        return {"predicted_level": "CRITICAL", "confidence": 0.5, "confidence_pct": 50.0}

    ml_engine = FloodRiskEngine(config=engine.config, ml_predictor=stub_predictor)
    result = ml_engine.assess(
        EnvironmentalObservation(
            rainfall_rate_mm_h=20.0,
            cumulative_3h_mm=30.0,
            water_level_cm=50.0,
            rate_of_rise_cm_h=6.0,
        ),
        location,
    )
    assert result.risk_level is RiskLevel.MODERATE


def test_ml_predictor_failure_is_swallowed(engine, location):
    def broken_predictor(features):
        raise RuntimeError("model exploded")

    ml_engine = FloodRiskEngine(config=engine.config, ml_predictor=broken_predictor)
    result = ml_engine.assess(
        EnvironmentalObservation(water_level_cm=50.0, rate_of_rise_cm_h=6.0),
        location,
    )
    # Rule-based score 41.0 -> MODERATE; the ML exception must not leak.
    assert result.ml_inference is None
    assert result.risk_level is RiskLevel.MODERATE


def test_ml_skipped_when_data_insufficient(engine, location):
    calls = []

    def stub_predictor(features):
        calls.append(features)
        return {"predicted_level": "CRITICAL", "confidence": 0.99}

    ml_engine = FloodRiskEngine(config=engine.config, ml_predictor=stub_predictor)
    result = ml_engine.assess(EnvironmentalObservation(water_level_cm=50.0), location)
    assert calls == []  # INSUFFICIENT quality blocks inference
    assert result.risk_level is RiskLevel.LOW


# ---------------------------------------------------------------------------
# Alert decisions
# ---------------------------------------------------------------------------


def test_alert_decision_for_high_threat(alert_service, location):
    decision = alert_service.decide(
        severity="HIGH",
        threat_type=ThreatDetector.RAPID_SURGE_DETECTED,
        trigger_reason="Rapid water surge detected (+20.0 cm/h). Current level: 85.0 cm.",
        location=location,
    )
    assert decision.should_alert is True
    assert decision.severity is RiskLevel.HIGH
    assert decision.headline == "AUTOMATIC THREAT WARNING: Central Underpass [HIGH]"
    assert decision.recommended_action == "Monitor the location closely and prepare precautionary measures."
    assert decision.escalation == "NEW"


def test_alert_decision_escalation_states(alert_service, location):
    ongoing = alert_service.decide("HIGH", "X", "reason", location, previous_severity="HIGH")
    assert ongoing.escalation == "ONGOING"

    escalated = alert_service.decide("CRITICAL", "X", "reason", location, previous_severity="HIGH")
    assert escalated.escalation == "ESCALATED"
    assert "IMMEDIATE RESPONSE" in escalated.recommended_action


def test_alert_suppressed_below_minimum_severity(alert_service, location):
    decision = alert_service.decide("MODERATE", "X", "reason", location)
    assert decision.should_alert is False


# ---------------------------------------------------------------------------
# Configuration loading
# ---------------------------------------------------------------------------


def test_config_loaded_from_yaml(config):
    weights = {name: f.weight for name, f in config.factors.items()}
    assert abs(sum(weights.values()) - 1.0) < 1e-9
    assert config.classification.moderate_min == 35.0
    assert config.classification.high_min == 60.0
    assert config.classification.critical_min == 80.0
    assert config.threat.rapid_surge_cm_h == 15.0
    assert config.threat.cloudburst_rainfall_mm_h == 30.0
    assert "prototype" in config.disclaimer.lower()


def test_config_falls_back_to_defaults_for_missing_file(tmp_path):
    cfg = load_risk_config(tmp_path / "does_not_exist.yaml")
    assert cfg.classification.critical_min == 80.0
    assert cfg.factors["water_level"].weight == 0.30


def test_config_partial_override(tmp_path):
    custom = tmp_path / "custom.yaml"
    custom.write_text(
        "classification:\n  high_min: 50.0\n",
        encoding="utf-8",
    )
    cfg = load_risk_config(custom)
    assert cfg.classification.high_min == 50.0
    assert cfg.classification.critical_min == 80.0  # untouched keys keep defaults
